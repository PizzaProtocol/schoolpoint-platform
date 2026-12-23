package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.domain.service.TopicTargetResolver;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

/**
 * Юнит-тесты {@link AggregateCalculationService}.
 * <p>
 * Покрывает все 7 кейсов ТЗ:
 * <ol>
 *   <li>Предмет с 2 темами без override — planned = default * 2, actual = число уроков.</li>
 *   <li>Предмет с override на одной теме — planned = override + default.</li>
 *   <li>Пустой предмет без тем — planned = 0, actual = 0.</li>
 *   <li>Разные значения defaultLessonsPerTopic через конструктор — planned пересчитывается,
 *       явный override темы остаётся неизменным.</li>
 *   <li>Батч-загрузка: оба репозитория вызываются ровно один раз для нескольких предметов
 *       (без N+1), аргументы проверяются через ArgumentCaptor.</li>
 *   <li>Фильтрация удалённых тем делегирована репозиторному методу
 *       findByProgramGradeSubjectIdInAndIsDeletedFalse, дополнительной in-memory фильтрации нет.</li>
 *   <li>Несколько тем с разными override и default — сумма корректна
 *       (10 + 3 + 5 = 18), отсутствующая в count-карте тема даёт 0 уроков.</li>
 * </ol>
 * Дополнительно проверяются пустой список subjectIds (early-exit без запросов к репозиториям).
 * <p>
 * Все тесты — строгие Mockito unit-тесты без Spring-контекста и обращений к БД.
 */
@ExtendWith(MockitoExtension.class)
class AggregateCalculationServiceTest {

    @Mock
    private EducationTopicRepository topicRepository;

    @Mock
    private EducationLessonRepository lessonRepository;

    private AggregateCalculationService service;

    private static final Long SUBJECT_ID = 1L;

    @BeforeEach
    void setUp() {
        service = createService(TopicTargetResolver.DEFAULT_TARGET_LESSONS);
    }

    private AggregateCalculationService createService(int defaultLessonsPerTopic) {
        return new AggregateCalculationService(
                topicRepository,
                lessonRepository,
                defaultLessonsPerTopic
        );
    }

    /**
     * Создаёт мок-тему с заданными параметрами.
     * Связывает тему с моком ProgramGradeSubject, у которого getId() возвращает subjectId.
     */
    private Topic createTopic(Long topicId, Integer targetLessonsCount, Long subjectId) {
        Topic topic = mock(Topic.class);
        when(topic.getId()).thenReturn(topicId);
        when(topic.getTargetLessonsCount()).thenReturn(targetLessonsCount);

        ProgramGradeSubject subject = mock(ProgramGradeSubject.class);
        when(subject.getId()).thenReturn(subjectId);
        when(topic.getProgramGradeSubject()).thenReturn(subject);

        return topic;
    }

    /**
     * Проверяет, что оба batch-метода репозиториев вызваны ровно один раз,
     * и подтверждает переданные идентификаторы через ArgumentCaptor.
     */
    private void verifyBatchRepositoryCalls(List<Long> expectedSubjectIds, List<Long> expectedTopicIds) {
        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<Long>> subjectIdsCaptor = ArgumentCaptor.forClass(List.class);
        verify(topicRepository, times(1))
                .findByProgramGradeSubjectIdInAndIsDeletedFalse(subjectIdsCaptor.capture());
        assertThat(subjectIdsCaptor.getValue())
                .containsExactlyInAnyOrderElementsOf(expectedSubjectIds);

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<Long>> topicIdsCaptor = ArgumentCaptor.forClass(List.class);
        verify(lessonRepository, times(1))
                .countByTopicIdsGrouped(topicIdsCaptor.capture());
        assertThat(topicIdsCaptor.getValue())
                .containsExactlyInAnyOrderElementsOf(expectedTopicIds);
    }

    // ========================================================================
    // Кейс 1: Предмет с 2 темами, targetLessonsCount = null, default = 5
    //         planned = 10, actual = 2
    // ========================================================================

    @Nested
    @DisplayName("Кейс 1: предмет с 2 темами без override (default = 5)")
    class TwoTopicsDefault {

        @Test
        @DisplayName("planned = 2 * default = 10, actual = 1 + 1 = 2, оба batch-вызова по 1 разу")
        void calculate_shouldSumDefaultForAllTopics_whenNoOverride() {
            Topic topic1 = createTopic(101L, null, SUBJECT_ID);
            Topic topic2 = createTopic(102L, null, SUBJECT_ID);

            when(topicRepository.findByProgramGradeSubjectIdInAndIsDeletedFalse(List.of(SUBJECT_ID)))
                    .thenReturn(List.of(topic1, topic2));
            when(lessonRepository.countByTopicIdsGrouped(List.of(101L, 102L)))
                    .thenReturn(List.of(
                            new Object[]{101L, 1L},
                            new Object[]{102L, 1L}
                    ));

            Map<Long, AggregateCalculationService.SubjectAggregate> result =
                    service.calculate(List.of(SUBJECT_ID));

            assertThat(result).hasSize(1);
            assertThat(result.get(SUBJECT_ID).planned()).isEqualTo(10); // 5 + 5
            assertThat(result.get(SUBJECT_ID).actual()).isEqualTo(2);   // 1 + 1

            verifyBatchRepositoryCalls(List.of(SUBJECT_ID), List.of(101L, 102L));
        }
    }

    // ========================================================================
    // Кейс 2: Предмет с override на одной теме
    //         planned = 10 + 5 = 15
    // ========================================================================

    @Nested
    @DisplayName("Кейс 2: предмет с override на одной теме")
    class TopicWithOverride {

        @Test
        @DisplayName("planned = override 10 + default 5 = 15, actual = 0")
        void calculate_shouldUseOverrideAndDefault_whenMixedTopics() {
            Topic topicOverride = createTopic(101L, 10, SUBJECT_ID);
            Topic topicDefault = createTopic(102L, null, SUBJECT_ID);

            when(topicRepository.findByProgramGradeSubjectIdInAndIsDeletedFalse(List.of(SUBJECT_ID)))
                    .thenReturn(List.of(topicOverride, topicDefault));
            when(lessonRepository.countByTopicIdsGrouped(List.of(101L, 102L)))
                    .thenReturn(List.of());

            Map<Long, AggregateCalculationService.SubjectAggregate> result =
                    service.calculate(List.of(SUBJECT_ID));

            assertThat(result).hasSize(1);
            assertThat(result.get(SUBJECT_ID).planned()).isEqualTo(15); // 10 + 5
            assertThat(result.get(SUBJECT_ID).actual()).isEqualTo(0);

            verifyBatchRepositoryCalls(List.of(SUBJECT_ID), List.of(101L, 102L));
        }
    }

    // ========================================================================
    // Кейс 3: Пустой предмет (нет тем)
    //         planned = 0, actual = 0
    // ========================================================================

    @Nested
    @DisplayName("Кейс 3: пустой предмет без тем")
    class EmptySubject {

        @Test
        @DisplayName("planned = 0, actual = 0, lessonRepository не вызывается")
        void calculate_shouldReturnZeros_whenNoTopics() {
            when(topicRepository.findByProgramGradeSubjectIdInAndIsDeletedFalse(List.of(SUBJECT_ID)))
                    .thenReturn(List.of());

            Map<Long, AggregateCalculationService.SubjectAggregate> result =
                    service.calculate(List.of(SUBJECT_ID));

            assertThat(result).hasSize(1);
            assertThat(result.get(SUBJECT_ID).planned()).isEqualTo(0);
            assertThat(result.get(SUBJECT_ID).actual()).isEqualTo(0);

            @SuppressWarnings("unchecked")
            ArgumentCaptor<List<Long>> subjectIdsCaptor = ArgumentCaptor.forClass(List.class);
            verify(topicRepository, times(1))
                    .findByProgramGradeSubjectIdInAndIsDeletedFalse(subjectIdsCaptor.capture());
            assertThat(subjectIdsCaptor.getValue()).containsExactly(SUBJECT_ID);

            verifyNoInteractions(lessonRepository);
            verify(lessonRepository, never()).countByTopicIdsGrouped(anyList());
        }
    }

    // ========================================================================
    // Доп. кейс: Пустой список subjectIds на входе
    //            пустая карта, репозитории не вызываются
    // ========================================================================

    @Nested
    @DisplayName("Доп.: пустой список subjectIds на входе")
    class EmptySubjectIds {

        @Test
        @DisplayName("возвращается пустая Map, оба репозитория не вызываются")
        void calculate_shouldReturnEmptyMap_whenSubjectIdsEmpty() {
            Map<Long, AggregateCalculationService.SubjectAggregate> result =
                    service.calculate(List.of());

            assertThat(result).isEmpty();
            verifyNoInteractions(topicRepository, lessonRepository);
        }
    }

    // ========================================================================
    // Кейс 4: Смена defaultLessonsPerTopic через конструктор
    //         пересчёт planned для тем без override
    // ========================================================================

    @Nested
    @DisplayName("Кейс 4: смена defaultLessonsPerTopic через конструктор")
    class DefaultLessonsPerTopicChange {

        @ParameterizedTest(name = "defaultLessonsPerTopic={0} -> planned={1}")
        @CsvSource({
                "5, 10",
                "7, 14",
                "10, 20",
                "1, 2"
        })
        @DisplayName("planned для 2 тем без override пересчитывается по новому default")
        void shouldRecalculatePlannedWhenDefaultLessonsPerTopicChanged(
                int defaultLessons,
                int expectedPlanned
        ) {
            Topic topic1 = createTopic(101L, null, SUBJECT_ID);
            Topic topic2 = createTopic(102L, null, SUBJECT_ID);

            when(topicRepository.findByProgramGradeSubjectIdInAndIsDeletedFalse(List.of(SUBJECT_ID)))
                    .thenReturn(List.of(topic1, topic2));
            when(lessonRepository.countByTopicIdsGrouped(List.of(101L, 102L)))
                    .thenReturn(List.of());

            AggregateCalculationService serviceWithDefault = createService(defaultLessons);
            Map<Long, AggregateCalculationService.SubjectAggregate> result =
                    serviceWithDefault.calculate(List.of(SUBJECT_ID));

            assertThat(result).hasSize(1);
            assertThat(result.get(SUBJECT_ID).planned()).isEqualTo(expectedPlanned);
            assertThat(result.get(SUBJECT_ID).actual()).isZero();

            verifyBatchRepositoryCalls(List.of(SUBJECT_ID), List.of(101L, 102L));
        }

        @ParameterizedTest(name = "defaultLessonsPerTopic={0} -> planned = default + override 3 = {1}")
        @CsvSource({
                "5, 8",
                "7, 10",
                "10, 13"
        })
        @DisplayName("тема с явным override не меняет вклад при смене default")
        void shouldKeepOverrideUnchanged_whenDefaultLessonsPerTopicChanges(
                int defaultLessons,
                int expectedPlanned
        ) {
            Topic defaultTopic = createTopic(101L, null, SUBJECT_ID);
            Topic overrideTopic = createTopic(102L, 3, SUBJECT_ID);

            when(topicRepository.findByProgramGradeSubjectIdInAndIsDeletedFalse(List.of(SUBJECT_ID)))
                    .thenReturn(List.of(defaultTopic, overrideTopic));
            when(lessonRepository.countByTopicIdsGrouped(List.of(101L, 102L)))
                    .thenReturn(List.of());

            AggregateCalculationService serviceWithDefault = createService(defaultLessons);
            Map<Long, AggregateCalculationService.SubjectAggregate> result =
                    serviceWithDefault.calculate(List.of(SUBJECT_ID));

            assertThat(result).hasSize(1);
            assertThat(result.get(SUBJECT_ID).planned()).isEqualTo(expectedPlanned);
            assertThat(result.get(SUBJECT_ID).actual()).isZero();

            verifyBatchRepositoryCalls(List.of(SUBJECT_ID), List.of(101L, 102L));
        }
    }

    // ========================================================================
    // Кейс 5: Батч-загрузка репозиториев
    //         topicRepository и lessonRepository вызываются times(1)
    // ========================================================================

    @Nested
    @DisplayName("Кейс 5: батч-загрузка для нескольких предметов (без N+1)")
    class BatchLoading {

        @Test
        @DisplayName("оба batch-метода вызываются по 1 разу с ArgumentCaptor на все ID")
        void repositoriesShouldBeCalledOnce_whenMultipleSubjects() {
            Long subject2Id = 2L;
            Topic topic1 = createTopic(101L, null, SUBJECT_ID);
            Topic topic2 = createTopic(102L, 10, subject2Id);

            when(topicRepository.findByProgramGradeSubjectIdInAndIsDeletedFalse(List.of(SUBJECT_ID, subject2Id)))
                    .thenReturn(List.of(topic1, topic2));
            when(lessonRepository.countByTopicIdsGrouped(List.of(101L, 102L)))
                    .thenReturn(List.of(
                            new Object[]{101L, 3L},
                            new Object[]{102L, 2L}
                    ));

            Map<Long, AggregateCalculationService.SubjectAggregate> result =
                    service.calculate(List.of(SUBJECT_ID, subject2Id));

            assertThat(result).hasSize(2);
            assertThat(result.get(SUBJECT_ID).planned()).isEqualTo(5);
            assertThat(result.get(SUBJECT_ID).actual()).isEqualTo(3);
            assertThat(result.get(subject2Id).planned()).isEqualTo(10);
            assertThat(result.get(subject2Id).actual()).isEqualTo(2);

            verifyBatchRepositoryCalls(
                    List.of(SUBJECT_ID, subject2Id),
                    List.of(101L, 102L)
            );
        }
    }

    // ========================================================================
    // Кейс 6: Исключение удалённых тем делегировано репозиторию
    //         вызывается именно findByProgramGradeSubjectIdInAndIsDeletedFalse
    // ========================================================================

    @Nested
    @DisplayName("Кейс 6: фильтрация удалённых тем делегирована репозиторию")
    class DeletedTopicsFiltering {

        @Test
        @DisplayName("используется запрос ...AndIsDeletedFalse, дополнительной фильтрации в сервисе нет")
        void calculate_shouldDelegateDeletedFilteringToRepositoryQuery() {
            Topic activeTopic = createTopic(101L, null, SUBJECT_ID);

            when(topicRepository.findByProgramGradeSubjectIdInAndIsDeletedFalse(List.of(SUBJECT_ID)))
                    .thenReturn(List.of(activeTopic));
            when(lessonRepository.countByTopicIdsGrouped(List.of(101L)))
                    .thenReturn(List.<Object[]>of(new Object[]{101L, 1L}));

            Map<Long, AggregateCalculationService.SubjectAggregate> result =
                    service.calculate(List.of(SUBJECT_ID));

            assertThat(result).hasSize(1);
            assertThat(result.get(SUBJECT_ID).planned()).isEqualTo(5);
            assertThat(result.get(SUBJECT_ID).actual()).isEqualTo(1);

            verifyBatchRepositoryCalls(List.of(SUBJECT_ID), List.of(101L));
            verifyNoMoreInteractions(topicRepository);
            // Сервис не фильтрует удалённые темы повторно на уже загруженных сущностях:
            // фильтр is_deleted=false зашит в имя/условие репозиторного запроса.
            verify(activeTopic, never()).isDeleted();
        }
    }

    // ========================================================================
    // Кейс 7: Несколько тем с разными override и default
    //         planned = 10 + 3 + 5 = 18, actual = 4 + 3 + 0 = 7
    // ========================================================================

    @Nested
    @DisplayName("Кейс 7: несколько тем с разными override и default")
    class MultipleOverrides {

        @Test
        @DisplayName("planned = 10 + 3 + 5 = 18, actual = 4 + 3 + 0 = 7, отсутствие темы в count-карте = 0")
        void shouldSumDifferentOverridesAndDefaultForMultipleTopics() {
            Topic topicOverride10 = createTopic(201L, 10, SUBJECT_ID);
            Topic topicOverride3 = createTopic(202L, 3, SUBJECT_ID);
            Topic topicDefault = createTopic(203L, null, SUBJECT_ID);

            when(topicRepository.findByProgramGradeSubjectIdInAndIsDeletedFalse(List.of(SUBJECT_ID)))
                    .thenReturn(List.of(topicOverride10, topicOverride3, topicDefault));
            // Тема 203L намеренно отсутствует в ответе countByTopicIdsGrouped:
            // сервис должен трактовать отсутствие ключа как 0 уроков.
            when(lessonRepository.countByTopicIdsGrouped(List.of(201L, 202L, 203L)))
                    .thenReturn(List.of(
                            new Object[]{201L, 4L},
                            new Object[]{202L, 3L}
                    ));

            Map<Long, AggregateCalculationService.SubjectAggregate> result =
                    service.calculate(List.of(SUBJECT_ID));

            assertThat(result).hasSize(1);
            assertThat(result.get(SUBJECT_ID).planned()).isEqualTo(18); // 10 + 3 + 5
            assertThat(result.get(SUBJECT_ID).actual()).isEqualTo(7);   // 4 + 3 + 0

            verifyBatchRepositoryCalls(
                    List.of(SUBJECT_ID),
                    List.of(201L, 202L, 203L)
            );
        }
    }

    // ========================================================================
    // Кейс 8: ARCHIVED-уроки не участвуют в actual
    //         Тема с одними ARCHIVED отсутствует в countByTopicIdsGrouped
    // ========================================================================

    @Nested
    @DisplayName("Кейс 8: архивные уроки не учитываются в actual")
    class ArchivedLessonsExcluded {

        @Test
        @DisplayName("тема только с ARCHIVED отсутствует в count-карте → actual = 0 по этой теме")
        void archivedOnlyTopicContributesZeroToActual() {
            Topic activeTopic = createTopic(101L, null, SUBJECT_ID);
            Topic archivedOnlyTopic = createTopic(102L, null, SUBJECT_ID);

            when(topicRepository.findByProgramGradeSubjectIdInAndIsDeletedFalse(List.of(SUBJECT_ID)))
                    .thenReturn(List.of(activeTopic, archivedOnlyTopic));
            // countByTopicIdsGrouped считает только DRAFT + PUBLISHED:
            // для 102L (только ARCHIVED) строки нет.
            when(lessonRepository.countByTopicIdsGrouped(List.of(101L, 102L)))
                    .thenReturn(List.<Object[]>of(new Object[]{101L, 2L}));

            Map<Long, AggregateCalculationService.SubjectAggregate> result =
                    service.calculate(List.of(SUBJECT_ID));

            assertThat(result.get(SUBJECT_ID).actual()).isEqualTo(2);
            assertThat(result.get(SUBJECT_ID).planned()).isEqualTo(10); // 5 + 5
            verifyBatchRepositoryCalls(List.of(SUBJECT_ID), List.of(101L, 102L));
        }
    }
}

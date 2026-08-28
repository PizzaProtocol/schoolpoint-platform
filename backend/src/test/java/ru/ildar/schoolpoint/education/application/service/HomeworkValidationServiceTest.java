package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.authorization.security.service.PermissionResolver;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.dto.HomeworkItemCreateRequest;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.Homework;
import ru.ildar.schoolpoint.education.domain.model.HomeworkStatus;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;
import ru.ildar.schoolpoint.assessment.domain.QuizEntity;
import ru.ildar.schoolpoint.assessment.domain.QuizRepository;

import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.assertThatNoException;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class HomeworkValidationServiceTest {

    @Mock
    private EducationActivityRepository activityRepository;
    @Mock
    private HomeworkPersistenceService homeworkPersistenceService;
    @Mock
    private QuizRepository quizRepository;
    @Mock
    private PermissionResolver permissionResolver;

    private HomeworkValidationService validationService;

    private static final Long HOMEWORK_ID = 1L;
    private static final Long LESSON_ID = 10L;
    private static final Long TOPIC_ID = 100L;
    private static final Long PGS_ID = 1000L;
    private static final Long EXERCISE_ID = 200L;
    private static final Long OTHER_EXERCISE_ID = 201L;
    private static final UUID TEST_ID = UUID.randomUUID();
    private static final Long USER_ID = 1L;

    @BeforeEach
    void setUp() {
        validationService = new HomeworkValidationService(
                activityRepository, homeworkPersistenceService, quizRepository, permissionResolver);
    }

    private ProgramGradeSubject pgs(Long id) {
        ProgramGradeSubject pgs = mock(ProgramGradeSubject.class);
        lenient().when(pgs.getId()).thenReturn(id);
        return pgs;
    }

    private Topic topicWithPgs(ProgramGradeSubject pgs) {
        Topic topic = mock(Topic.class);
        lenient().when(topic.getProgramGradeSubject()).thenReturn(pgs);
        return topic;
    }

    private Lesson lessonWithTopic(Topic topic) {
        Lesson lesson = mock(Lesson.class);
        lenient().when(lesson.getTopic()).thenReturn(topic);
        lenient().when(lesson.getId()).thenReturn(LESSON_ID);
        return lesson;
    }

    private Homework homeworkWithLesson(Lesson lesson, HomeworkStatus status) {
        Homework homework = mock(Homework.class);
        lenient().when(homework.getId()).thenReturn(HOMEWORK_ID);
        lenient().when(homework.getLesson()).thenReturn(lesson);
        lenient().when(homework.getStatus()).thenReturn(status);
        lenient().when(homework.isDraft()).thenReturn(status == HomeworkStatus.DRAFT);
        lenient().when(homework.isArchived()).thenReturn(status == HomeworkStatus.ARCHIVED);
        return homework;
    }

    private Activity exerciseWithLesson(Lesson lesson) {
        Activity exercise = mock(Activity.class);
        lenient().when(exercise.getLesson()).thenReturn(lesson);
        return exercise;
    }

    private QuizEntity quiz(boolean isDeleted) {
        QuizEntity quiz = new QuizEntity(1L);
        if (isDeleted) {
            quiz.markDeleted(1L);
        }
        return quiz;
    }

    private HomeworkItemCreateRequest exerciseRequest(Long exerciseId) {
        return new HomeworkItemCreateRequest("EXERCISE", exerciseId, null);
    }

    private HomeworkItemCreateRequest testRequest(UUID testId) {
        return new HomeworkItemCreateRequest("TEST", null, testId);
    }

    // ═══════════════════════════════════════════════════════════════════
    // validateCreate
    // ═══════════════════════════════════════════════════════════════════

    @Nested
    class ValidateCreate {

        @Test
        void activeHomeworkExists_throwsBusinessException() {
            Lesson lesson = mock(Lesson.class);
            lenient().when(lesson.getId()).thenReturn(LESSON_ID);
            when(homeworkPersistenceService.existsActiveByLessonId(LESSON_ID)).thenReturn(true);

            assertThatThrownBy(() -> validationService.validateCreate(lesson))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("Active homework already exists");
        }

        @Test
        void noActiveHomework_doesNotThrow() {
            Lesson lesson = mock(Lesson.class);
            lenient().when(lesson.getId()).thenReturn(LESSON_ID);
            when(homeworkPersistenceService.existsActiveByLessonId(LESSON_ID)).thenReturn(false);

            assertThatNoException().isThrownBy(() -> validationService.validateCreate(lesson));
        }
    }

    // ═══════════════════════════════════════════════════════════════════
    // validateAddExercise
    // ═══════════════════════════════════════════════════════════════════

    @Nested
    class ValidateAddExercise {

        private Homework homework;
        private Lesson homeworkLesson;
        private ProgramGradeSubject homeworkPgs;

        @BeforeEach
        void setUp() {
            homeworkPgs = pgs(PGS_ID);
            Topic topic = topicWithPgs(homeworkPgs);
            homeworkLesson = lessonWithTopic(topic);
            homework = homeworkWithLesson(homeworkLesson, HomeworkStatus.DRAFT);
        }

        @Test
        void missingExerciseId_throwsBusinessException() {
            HomeworkItemCreateRequest request = new HomeworkItemCreateRequest("EXERCISE", null, null);

            assertThatThrownBy(() -> validationService.validateAddItem(homework, request))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("exerciseId must not be null");
        }

        @Test
        void testIdSupplied_throwsBusinessException() {
            HomeworkItemCreateRequest request = new HomeworkItemCreateRequest("EXERCISE", EXERCISE_ID, TEST_ID);

            assertThatThrownBy(() -> validationService.validateAddItem(homework, request))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("testId must be null");
        }

        @Test
        void exerciseNotFound_throwsNotFoundException() {
            when(activityRepository.findByIdAndIsDeletedFalse(EXERCISE_ID)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> validationService.validateAddItem(homework, exerciseRequest(EXERCISE_ID)))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining("Exercise not found");
        }

        @Test
        void exerciseSoftDeleted_throwsNotFoundException() {
            // findByIdAndIsDeletedFalse returns empty for soft-deleted exercises
            when(activityRepository.findByIdAndIsDeletedFalse(EXERCISE_ID)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> validationService.validateAddItem(homework, exerciseRequest(EXERCISE_ID)))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining("Exercise not found");
        }

        @Test
        void duplicateExercise_throwsBusinessException() {
            Activity exercise = exerciseWithLesson(homeworkLesson);
            when(activityRepository.findByIdAndIsDeletedFalse(EXERCISE_ID)).thenReturn(Optional.of(exercise));
            when(homeworkPersistenceService.existsActiveExerciseInHomework(HOMEWORK_ID, EXERCISE_ID))
                    .thenReturn(true);

            assertThatThrownBy(() -> validationService.validateAddItem(homework, exerciseRequest(EXERCISE_ID)))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("Exercise already added");
        }

        @Test
        void differentPgs_throwsBusinessException() {
            ProgramGradeSubject exercisePgs = pgs(PGS_ID + 1);
            Topic exerciseTopic = topicWithPgs(exercisePgs);
            Lesson exerciseLesson = lessonWithTopic(exerciseTopic);
            Activity exercise = exerciseWithLesson(exerciseLesson);

            when(activityRepository.findByIdAndIsDeletedFalse(EXERCISE_ID)).thenReturn(Optional.of(exercise));
            when(homeworkPersistenceService.existsActiveExerciseInHomework(HOMEWORK_ID, EXERCISE_ID))
                    .thenReturn(false);

            assertThatThrownBy(() -> validationService.validateAddItem(homework, exerciseRequest(EXERCISE_ID)))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("different curriculum structure");
        }

        @Test
        void samePgs_doesNotThrow() {
            Activity exercise = exerciseWithLesson(homeworkLesson);
            when(activityRepository.findByIdAndIsDeletedFalse(EXERCISE_ID)).thenReturn(Optional.of(exercise));
            when(homeworkPersistenceService.existsActiveExerciseInHomework(HOMEWORK_ID, EXERCISE_ID))
                    .thenReturn(false);

            assertThatNoException().isThrownBy(
                    () -> validationService.validateAddItem(homework, exerciseRequest(EXERCISE_ID)));
        }
    }

    // ═══════════════════════════════════════════════════════════════════
    // validateAddTest
    // ═══════════════════════════════════════════════════════════════════

    @Nested
    class ValidateAddTest {

        private Homework homework;

        @BeforeEach
        void setUp() {
            ProgramGradeSubject pgs = pgs(PGS_ID);
            Topic topic = topicWithPgs(pgs);
            Lesson lesson = lessonWithTopic(topic);
            homework = homeworkWithLesson(lesson, HomeworkStatus.DRAFT);
        }

        @Test
        void missingTestId_throwsBusinessException() {
            HomeworkItemCreateRequest request = new HomeworkItemCreateRequest("TEST", null, null);

            assertThatThrownBy(() -> validationService.validateAddItem(homework, request))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("testId must not be null");
        }

        @Test
        void exerciseIdSupplied_throwsBusinessException() {
            HomeworkItemCreateRequest request = new HomeworkItemCreateRequest("TEST", EXERCISE_ID, TEST_ID);

            assertThatThrownBy(() -> validationService.validateAddItem(homework, request))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("exerciseId must be null");
        }

        @Test
        void quizNotFound_throwsNotFoundException() {
            when(quizRepository.findById(TEST_ID)).thenReturn(Optional.empty());

            assertThatThrownBy(() -> validationService.validateAddItem(homework, testRequest(TEST_ID)))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining("Test not found");
        }

        @Test
        void quizSoftDeleted_throwsNotFoundException() {
            when(quizRepository.findById(TEST_ID)).thenReturn(Optional.of(quiz(true)));

            assertThatThrownBy(() -> validationService.validateAddItem(homework, testRequest(TEST_ID)))
                    .isInstanceOf(NotFoundException.class)
                    .hasMessageContaining("Test not found");
        }

        @Test
        void duplicateTest_throwsBusinessException() {
            when(quizRepository.findById(TEST_ID)).thenReturn(Optional.of(quiz(false)));
            when(homeworkPersistenceService.existsActiveTestInHomework(HOMEWORK_ID, TEST_ID))
                    .thenReturn(true);

            assertThatThrownBy(() -> validationService.validateAddItem(homework, testRequest(TEST_ID)))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("Test already added");
        }

        @Test
        void missingQuizViewPermission_throwsBusinessException() {
            when(quizRepository.findById(TEST_ID)).thenReturn(Optional.of(quiz(false)));
            when(homeworkPersistenceService.existsActiveTestInHomework(HOMEWORK_ID, TEST_ID))
                    .thenReturn(false);
            when(permissionResolver.hasPermission(PermissionCode.QUIZ_VIEW)).thenReturn(false);

            assertThatThrownBy(() -> validationService.validateAddItem(homework, testRequest(TEST_ID)))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("QUIZ_VIEW permission");
        }

        @Test
        void validTestWithQuizView_doesNotThrow() {
            when(quizRepository.findById(TEST_ID)).thenReturn(Optional.of(quiz(false)));
            when(homeworkPersistenceService.existsActiveTestInHomework(HOMEWORK_ID, TEST_ID))
                    .thenReturn(false);
            when(permissionResolver.hasPermission(PermissionCode.QUIZ_VIEW)).thenReturn(true);

            assertThatNoException().isThrownBy(
                    () -> validationService.validateAddItem(homework, testRequest(TEST_ID)));
        }
    }

    // ═══════════════════════════════════════════════════════════════════
    // validateDelete
    // ═══════════════════════════════════════════════════════════════════

    @Nested
    class ValidateDelete {

        @Test
        void draftHomework_doesNotThrow() {
            ProgramGradeSubject pgs = pgs(PGS_ID);
            Topic topic = topicWithPgs(pgs);
            Lesson lesson = lessonWithTopic(topic);
            Homework homework = homeworkWithLesson(lesson, HomeworkStatus.DRAFT);

            assertThatNoException().isThrownBy(() -> validationService.validateDelete(homework));
        }

        @Test
        void archivedHomework_throwsBusinessException() {
            ProgramGradeSubject pgs = pgs(PGS_ID);
            Topic topic = topicWithPgs(pgs);
            Lesson lesson = lessonWithTopic(topic);
            Homework homework = homeworkWithLesson(lesson, HomeworkStatus.ARCHIVED);

            assertThatThrownBy(() -> validationService.validateDelete(homework))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("Only draft homework can be deleted");
        }
    }

    // ═══════════════════════════════════════════════════════════════════
    // validateArchive
    // ═══════════════════════════════════════════════════════════════════

    @Nested
    class ValidateArchive {

        @Test
        void draftHomework_doesNotThrow() {
            ProgramGradeSubject pgs = pgs(PGS_ID);
            Topic topic = topicWithPgs(pgs);
            Lesson lesson = lessonWithTopic(topic);
            Homework homework = homeworkWithLesson(lesson, HomeworkStatus.DRAFT);

            assertThatNoException().isThrownBy(() -> validationService.validateArchive(homework));
        }

        @Test
        void archivedHomework_throwsBusinessException() {
            ProgramGradeSubject pgs = pgs(PGS_ID);
            Topic topic = topicWithPgs(pgs);
            Lesson lesson = lessonWithTopic(topic);
            Homework homework = homeworkWithLesson(lesson, HomeworkStatus.ARCHIVED);

            assertThatThrownBy(() -> validationService.validateArchive(homework))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("Only draft homework can be archived");
        }
    }

    // ═══════════════════════════════════════════════════════════════════
    // parseItemType
    // ═══════════════════════════════════════════════════════════════════

    @Nested
    class ParseItemType {

        @Test
        void null_throwsBusinessException() {
            assertThatThrownBy(() -> validationService.parseItemType(null))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("Unknown item type");
        }

        @Test
        void unknownValue_throwsBusinessException() {
            assertThatThrownBy(() -> validationService.parseItemType("UNKNOWN"))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("Unknown item type");
        }

        @Test
        void lowercase_throwsBusinessException() {
            assertThatThrownBy(() -> validationService.parseItemType("exercise"))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("Unknown item type");
        }

        @Test
        void emptyString_throwsBusinessException() {
            assertThatThrownBy(() -> validationService.parseItemType(""))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("Unknown item type");
        }

        @Test
        void exercise_returnsExerciesType() {
            assertThatNoException().isThrownBy(() -> {
                var result = validationService.parseItemType("EXERCISE");
                assert result == ru.ildar.schoolpoint.education.domain.model.HomeworkItemType.EXERCISE;
            });
        }

        @Test
        void test_returnsTestType() {
            assertThatNoException().isThrownBy(() -> {
                var result = validationService.parseItemType("TEST");
                assert result == ru.ildar.schoolpoint.education.domain.model.HomeworkItemType.TEST;
            });
        }
    }
}

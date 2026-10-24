package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.education.application.dto.LessonReadinessSummaryResponse;
import ru.ildar.schoolpoint.education.domain.document.QuestionReferenceCounter;
import ru.ildar.schoolpoint.education.domain.service.LessonReadinessEvaluator;
import ru.ildar.schoolpoint.education.infrastructure.repository.LessonDocumentRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonAuthorReadinessRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonReadinessRepository;

import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Batch-агрегация {@link LessonReadinessSummaryResponse} для списков уроков.
 *
 * <p>Использует те же источники и правила, что
 * {@link LessonReadinessService#getReadiness}:
 * <ul>
 *   <li>{@code required} — {@code minExercises}, отсутствие строки = {@code 0};</li>
 *   <li>{@code actual} — количество блоков {@code QUESTION_REFERENCE} в содержимом
 *       активного черновика документа урока; отсутствие черновика = {@code 0}
 *       (счётчик измеряет содержимое редактора, а не таблицу Activity);</li>
 *   <li>{@code systemReady} — через {@link LessonReadinessEvaluator}
 *       ({@code actual >= required}), не хранится;</li>
 *   <li>{@code authorReady} — {@code LessonAuthorReadiness.confirmed},
 *       отсутствие строки = {@code false},
 *       независим от {@code systemReady}.</li>
 * </ul>
 *
 * <p>Гарантия производительности: не более 3 запросов на любой размер входного
 * набора (batch-подсчёт QUESTION_REFERENCE + требования + подтверждения).
 * Пустой вход — ноль запросов. Никаких per-lesson вызовов {@code getReadiness}
 * и никаких обращений к БД из мапперов.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class LessonReadinessSummaryService {

    private final EducationLessonReadinessRepository readinessRepository;
    private final EducationLessonAuthorReadinessRepository authorReadinessRepository;
    private final LessonDocumentRepository lessonDocumentRepository;

    /**
     * Строит сводки готовности для набора уроков batch-способом.
     *
     * @param lessonIds идентификаторы уроков из уже загруженного списка
     *                  (фильтрация soft-deleted/archived — ответственность
     *                  исходного lesson-запроса, здесь не применяется);
     * @return map {@code lessonId → summary}; уроки без строк требований /
     *         подтверждений / блоков QUESTION_REFERENCE получают lazy-defaults
     *         ({@code required=0}, {@code authorReady=false}, {@code actual=0}).
     */
    public Map<Long, LessonReadinessSummaryResponse> summariesFor(List<Long> lessonIds) {
        if (lessonIds == null || lessonIds.isEmpty()) {
            return Collections.emptyMap();
        }
        List<Long> ids = List.copyOf(new HashSet<>(lessonIds));

        Map<Long, Long> actualByLesson = new HashMap<>();
        lessonDocumentRepository.findActiveDraftsByLessonIds(ids)
                .forEach(draft -> actualByLesson.put(
                        draft.getLesson().getId(), QuestionReferenceCounter.count(draft.getContent())));

        Map<Long, Integer> requiredByLesson = new HashMap<>();
        readinessRepository.findByLessonIdInAndIsDeletedFalse(ids)
                .forEach(requirement -> requiredByLesson.put(
                        requirement.getLesson().getId(), requirement.getMinExercises()));

        Set<Long> confirmedLessons = new HashSet<>();
        authorReadinessRepository.findByLessonIdInAndIsDeletedFalse(ids)
                .forEach(author -> {
                    if (Boolean.TRUE.equals(author.getConfirmed())) {
                        confirmedLessons.add(author.getLesson().getId());
                    }
                });

        Map<Long, LessonReadinessSummaryResponse> result = new HashMap<>();
        for (Long lessonId : ids) {
            int required = requiredByLesson.getOrDefault(lessonId, 0);
            int actual = actualByLesson.getOrDefault(lessonId, 0L).intValue();
            LessonReadinessEvaluator.ExercisesProgress progress =
                    LessonReadinessEvaluator.evaluateExercises(required, actual);
            boolean systemReady = LessonReadinessEvaluator.evaluateSystemReady(progress.satisfied());
            boolean authorReady = confirmedLessons.contains(lessonId);
            result.put(lessonId, new LessonReadinessSummaryResponse(
                    systemReady, authorReady, progress.required(), progress.actual()));
        }
        return result;
    }
}

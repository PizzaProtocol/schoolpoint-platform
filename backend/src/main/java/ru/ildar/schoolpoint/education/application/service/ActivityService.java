package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.dto.ActivityCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.ActivityPatchRequest;
import ru.ildar.schoolpoint.education.application.dto.ActivityResponse;
import ru.ildar.schoolpoint.education.application.dto.ActivityUpdateRequest;
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.application.service.ExerciseCommandService;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;

/**
 * Оркестрационный Application Service над {@link Activity}.
 * <p>
 * Координирует только выполнение use case'ов и не содержит ни бизнес-
 * алгоритмов, ни технических деталей:
 * <ul>
 *   <li>{@link EditableStructureService} — разрешение рабочей структуры (ADR-014)</li>
 *   <li>{@link ActivityCommandService} — все команды (валидация, мутация, персистентность, лог)</li>
 *   <li>{@link ActivityQueryService} — построение {@link ActivityResponse}</li>
 *   <li>{@link ActivityAuditService} — аудит</li>
 * </ul>
 * <p>
 * Сервис не знает о JPA, не содержит {@code log.info(...)}, не вызывает
 * инфраструктурные helper-классы.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ActivityService {

    private static final Logger log = LoggerFactory.getLogger(ActivityService.class);
    private static final int MAX_CREATE_RETRIES = 5;
    private static final String SORT_ORDER_CONSTRAINT = "uk_activity_lesson_sort";

    private final EditableStructureService editableStructureService;
    private final ActivityCreateAttemptService activityCreateAttemptService;
    private final ActivityCommandService activityCommandService;
    private final ActivityQueryService activityQueryService;
    private final ActivityAuditService activityAuditService;
    private final ExercisePersistencePort exerciseRepository;
    private final EducationActivityRepository activityPersistenceRepository;
    private final SchoolContext schoolContext;
    private final ExerciseCommandService exerciseCommandService;

    public Page<ActivityResponse> findByLesson(Long lessonId, String search, Pageable pageable) {
        return activityQueryService.findByLesson(lessonId, search, pageable);
    }

    public ActivityResponse findById(Long lessonId, Long id) {
        return activityQueryService.findById(lessonId, id);
    }

    public Long resolveExerciseId(Long lessonId, Long id) {
        return activityQueryService.findExerciseId(lessonId, id);
    }

    /**
     * Создание Activity с retry при collision на {@code uk_activity_lesson_sort}.
     * <p>
     * Метод НЕ выполняется во внешней транзакции ({@code NOT_SUPPORTED}
     * отменяет class-level {@code @Transactional(readOnly = true)}) — retry loop
     * обязан работать без обёртывающей database transaction.
     * <p>
     * Каждая попытка выполняется в отдельной физической транзакции
     * ({@link ActivityCreateAttemptService#createAttempt} с {@code REQUIRES_NEW}):
     * при {@code DataIntegrityViolationException} attempt-транзакция полностью
     * откатывается (новый persistence context для следующей попытки),
     * sortOrder пересчитывается, и создаётся новый объект Activity.
     * <p>
     * Lesson разрешается один раз через {@link EditableStructureService} (ADR-014),
     * после чего попыткам передаётся только {@code resolvedLesson.getId()},
     * чтобы каждая попытка загружала собственную managed {@link Lesson}.
     * <p>
     * Аудит ({@link ActivityAuditService#recordCreated}) выполняется <b>после</b>
     * успешного commit последней attempt-транзакции.
     */
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public ActivityResponse create(Long lessonId, ActivityCreateRequest request, Long userId) {
        Lesson lesson = editableStructureService.resolveLesson(lessonId, userId);
        Long resolvedLessonId = lesson.getId();

        if (request.getExerciseId() != null) {
            validateExerciseForAttachment(request.getExerciseId());
        }

        boolean explicitSortOrder = request.getSortOrder() != null;
        Activity saved = null;

        for (int attempt = 1; attempt <= MAX_CREATE_RETRIES; attempt++) {
            try {
                log.debug("Creating activity attempt {}/{} lesson={}", attempt, MAX_CREATE_RETRIES, resolvedLessonId);
                saved = activityCreateAttemptService.createAttempt(resolvedLessonId, request, userId);
                log.info("Activity created successfully on attempt {}/{} lesson={} id={}",
                        attempt, MAX_CREATE_RETRIES, resolvedLessonId, saved.getId());
                break;
            } catch (DataIntegrityViolationException e) {
                if (!explicitSortOrder && isSortOrderViolation(e)) {
                    if (attempt < MAX_CREATE_RETRIES) {
                        log.warn("Sort order collision on attempt {}/{} for lesson {}, retrying",
                                attempt, MAX_CREATE_RETRIES, resolvedLessonId);
                    } else {
                        throw e;
                    }
                } else {
                    throw e;
                }
            }
        }

        if (saved == null) {
            throw new DataIntegrityViolationException(
                    "Failed to create activity after " + MAX_CREATE_RETRIES + " attempts");
        }

        if (request.getExerciseId() != null) {
            exerciseCommandService.incrementUsageCount(request.getExerciseId());
        }

        activityAuditService.recordCreated(saved, userId);
        return activityQueryService.toResponse(saved);
    }

    @Transactional
    public ActivityResponse update(Long lessonId, Long id, ActivityUpdateRequest request, Long userId) {
        Activity activity = editableStructureService.resolveActivity(lessonId, id, userId);
        Activity saved = activityCommandService.update(activity, request, userId);
        activityAuditService.recordUpdated(saved, userId);
        return activityQueryService.toResponse(saved);
    }

    @Transactional
    public ActivityResponse patch(Long lessonId, Long id, ActivityPatchRequest request, Long userId) {
        Activity activity = editableStructureService.resolveActivity(lessonId, id, userId);
        Activity saved = activityCommandService.patch(activity, request, userId);
        activityAuditService.recordUpdated(saved, userId);
        return activityQueryService.toResponse(saved);
    }

    @Transactional
    public void delete(Long lessonId, Long id, Long userId) {
        Activity activity = editableStructureService.resolveActivity(lessonId, id, userId);
        Activity deleted = activityCommandService.delete(activity, userId);
        activityAuditService.recordDeleted(deleted, userId);
    }

    @Transactional
    public void reorder(Long lessonId, ReorderRequest request, Long userId) {
        Lesson lesson = editableStructureService.resolveLesson(lessonId, userId);
        int count = activityCommandService.reorder(lesson, request, userId);
        activityAuditService.recordReordered(lesson, count, userId);
    }

    /**
     * Проверяет, связана ли {@link DataIntegrityViolationException} с нарушением
     * уникального ограничения {@code uk_activity_lesson_sort}.
     */
    private boolean isSortOrderViolation(DataIntegrityViolationException e) {
        Throwable current = e;
        while (current != null) {
            String message = current.getMessage();
            if (message != null && message.contains(SORT_ORDER_CONSTRAINT)) {
                return true;
            }
            current = current.getCause();
        }
        return false;
    }

    private void validateExerciseForAttachment(Long exerciseId) {
        Long schoolId = schoolContext.getCurrent()
                .map(SchoolContextData::id)
                .orElse(null);
        Exercise exercise = exerciseRepository.findByIdAndSchoolId(exerciseId, schoolId)
                .orElseThrow(() -> new NotFoundException("Exercise not found or inaccessible: " + exerciseId));

        if (exercise.isDeleted()) {
            throw new BusinessException("Exercise is deleted: " + exerciseId);
        }

        if (exercise.getStatus() == ExerciseStatus.ARCHIVED) {
            throw new BusinessException("Cannot attach archived exercise: " + exerciseId);
        }
    }
}

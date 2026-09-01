package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.authorization.exception.AccessDeniedException;
import ru.ildar.schoolpoint.authorization.security.service.PermissionResolver;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.education.application.dto.ExerciseCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.ExerciseResponse;
import ru.ildar.schoolpoint.education.application.dto.ExerciseUpdateRequest;
import ru.ildar.schoolpoint.education.application.mapper.ExerciseMapper;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseType;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.TopicPersistencePort;

@Service
@RequiredArgsConstructor
@Transactional
public class ExerciseCommandService {

    private static final Logger log = LoggerFactory.getLogger(ExerciseCommandService.class);

    private final ExercisePersistencePort exercisePersistencePort;
    private final TopicPersistencePort topicPersistencePort;
    private final ExerciseMapper exerciseMapper;
    private final SchoolContext schoolContext;
    private final PermissionResolver permissionResolver;

    public ExerciseResponse create(ExerciseCreateRequest request, Long userId) {
        Long schoolId = resolveSchoolId();

        if (schoolId == null && !canCreateSystemExercises()) {
            throw new AccessDeniedException("School context is required to create an exercise");
        }

        validateTopicAccess(request.getTopicId(), schoolId);

        String code = generateCode();
        ExerciseType exerciseType = ExerciseType.valueOf(request.getExerciseType());

        Exercise exercise = new Exercise(
                code,
                request.getTitle(),
                request.getDescription(),
                exerciseType,
                request.getBasePoints(),
                request.getEstimatedTimeMinutes(),
                request.getTopicId(),
                schoolId,
                userId
        );

        Exercise saved = exercisePersistencePort.save(exercise);
        log.info("Exercise created: id={}, code={}, schoolId={}", saved.getId(), saved.getCode(), schoolId);
        return exerciseMapper.toResponse(saved);
    }

    public ExerciseResponse update(Long id, ExerciseUpdateRequest request, Long userId) {
        Exercise exercise = findExerciseInContext(id);
        assertCanModify(exercise);

        validateTopicAccess(request.getTopicId(), exercise.getSchoolId());

        if (!exercise.getVersion().equals(request.getExpectedVersion())) {
            throw new BusinessException(
                    "Exercise has been modified by another user. Please refresh and try again. "
                    + "Expected version: " + request.getExpectedVersion()
                    + ", current version: " + exercise.getVersion());
        }

        ExerciseType exerciseType = ExerciseType.valueOf(request.getExerciseType());

        exercise.update(
                request.getTitle(),
                request.getDescription(),
                exerciseType,
                request.getBasePoints(),
                request.getEstimatedTimeMinutes(),
                request.getTopicId(),
                userId
        );

        Exercise saved = exercisePersistencePort.save(exercise);
        log.info("Exercise updated: id={}, title={}", saved.getId(), saved.getTitle());
        return exerciseMapper.toResponse(saved);
    }

    public ExerciseResponse publish(Long id, Long userId) {
        Exercise exercise = findExerciseInContext(id);
        assertCanModify(exercise);

        exercise.publish(userId);
        Exercise saved = exercisePersistencePort.save(exercise);
        log.info("Exercise published: id={}", saved.getId());
        return exerciseMapper.toResponse(saved);
    }

    public ExerciseResponse unpublish(Long id, Long userId) {
        Exercise exercise = findExerciseInContext(id);
        assertCanModify(exercise);

        exercise.unpublish(userId);
        Exercise saved = exercisePersistencePort.save(exercise);
        log.info("Exercise unpublished: id={}", saved.getId());
        return exerciseMapper.toResponse(saved);
    }

    public ExerciseResponse archive(Long id, Long userId) {
        Exercise exercise = findExerciseInContext(id);
        assertCanModify(exercise);

        exercise.archive(userId);
        Exercise saved = exercisePersistencePort.save(exercise);
        log.info("Exercise archived: id={}", saved.getId());
        return exerciseMapper.toResponse(saved);
    }

    public ExerciseResponse restore(Long id, Long userId) {
        Exercise exercise = findExerciseInContext(id);
        assertCanModify(exercise);

        exercise.unarchive(userId);
        Exercise saved = exercisePersistencePort.save(exercise);
        log.info("Exercise unarchived: id={}", saved.getId());
        return exerciseMapper.toResponse(saved);
    }

    public ExerciseResponse restoreDeleted(Long id, Long userId) {
        Long schoolId = resolveSchoolId();
        Exercise exercise = exercisePersistencePort.findDeletedByIdAndSchoolId(id, schoolId)
                .orElseThrow(() -> new NotFoundException("Deleted exercise not found: " + id));

        assertCanModify(exercise);

        if (!exercise.isDeleted()) {
            throw new ru.ildar.schoolpoint.common.exception.BusinessException(
                    "Only deleted exercises can be restored");
        }

        exercise.restoreDeleted(userId);
        Exercise saved = exercisePersistencePort.save(exercise);
        log.info("Exercise restored from trash: id={}, schoolId={}", saved.getId(), schoolId);
        return exerciseMapper.toResponse(saved);
    }

    public void delete(Long id, Long userId) {
        Exercise exercise = findExerciseInContext(id);
        assertCanDelete(exercise);

        if (exercise.getUsageCount() > 0) {
            throw new BusinessException(
                    "Cannot delete exercise that is used in " + exercise.getUsageCount() + " activity/activities. "
                    + "Remove it from all lessons first or archive it instead.");
        }

        exercise.markDeleted(userId);
        exercisePersistencePort.save(exercise);
        log.info("Exercise soft-deleted: id={}", id);
    }

    public void incrementUsageCount(Long exerciseId) {
        Long schoolId = resolveSchoolId();
        int updated = exercisePersistencePort.incrementUsageCount(exerciseId, schoolId);
        if (updated == 0) {
            throw new NotFoundException("Exercise not found or inaccessible: " + exerciseId);
        }
    }

    public void decrementUsageCount(Long exerciseId) {
        Long schoolId = resolveSchoolId();
        int updated = exercisePersistencePort.decrementUsageCount(exerciseId, schoolId);
        if (updated == 0) {
            throw new NotFoundException("Exercise not found or inaccessible: " + exerciseId);
        }
    }

    private Exercise findExerciseInContext(Long id) {
        Long schoolId = resolveSchoolId();
        return exercisePersistencePort.findByIdAndSchoolId(id, schoolId)
                .orElseThrow(() -> new NotFoundException("Exercise not found: " + id));
    }

    private void assertCanModify(Exercise exercise) {
        if (exercise.getSchoolId() == null && !canEditSystemExercises()) {
            throw new AccessDeniedException(
                    "System exercises are read-only. Copy this exercise to your school workspace first.");
        }
    }

    private void assertCanDelete(Exercise exercise) {
        if (exercise.getSchoolId() == null && !canDeleteSystemExercises()) {
            throw new AccessDeniedException("Insufficient permissions to delete system exercises");
        }
    }

    private void validateTopicAccess(Long topicId, Long exerciseSchoolId) {
        if (topicId == null) {
            return;
        }

        if (exerciseSchoolId == null) {
            topicPersistencePort.findSystemTopicById(topicId)
                    .orElseThrow(() -> new NotFoundException("System topic not found: " + topicId));
            return;
        }

        topicPersistencePort.findByIdAndSchoolId(topicId, exerciseSchoolId)
                .orElseThrow(() -> new NotFoundException("Topic not found or inaccessible: " + topicId));
    }

    private boolean canCreateSystemExercises() {
        return permissionResolver.hasAnyPermission(
                "EXERCISE_SYSTEM_CREATE",
                "SYSTEM_ADMIN_CREATE");
    }

    private boolean canEditSystemExercises() {
        return permissionResolver.hasAnyPermission(
                "EXERCISE_SYSTEM_EDIT",
                "SYSTEM_ADMIN_EDIT");
    }

    private boolean canDeleteSystemExercises() {
        return permissionResolver.hasAnyPermission(
                "EXERCISE_SYSTEM_DELETE",
                "SYSTEM_ADMIN_DELETE");
    }

    private Long resolveSchoolId() {
        return schoolContext.getCurrent()
                .map(SchoolContextData::id)
                .orElse(null);
    }

    private String generateCode() {
        Long nextVal = exercisePersistencePort.getNextExerciseCodeSequenceValue();
        return String.format("EXC-%06d", nextVal);
    }
}

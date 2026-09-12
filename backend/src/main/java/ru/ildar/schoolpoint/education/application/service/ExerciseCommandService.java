package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.authorization.exception.AccessDeniedException;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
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
import ru.ildar.schoolpoint.education.domain.model.TopicStatus;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.TopicPersistencePort;
import ru.ildar.schoolpoint.cmf.domain.enums.VisibilityScope;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;
import ru.ildar.schoolpoint.subjects.repository.SubjectRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ExerciseGradeRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ExerciseTopicRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ExerciseTagRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeRepository;
import ru.ildar.schoolpoint.assessment.domain.TagRepository;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.domain.model.ProgramGrade;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;

import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.HashSet;

@Service
@RequiredArgsConstructor
@Transactional
public class ExerciseCommandService {

    private static final Logger log = LoggerFactory.getLogger(ExerciseCommandService.class);

    private final ExercisePersistencePort exercisePersistencePort;
    private final TopicPersistencePort topicPersistencePort;
    private final SubjectRepository subjectRepository;
    private final ExerciseMapper exerciseMapper;
    private final SchoolContext schoolContext;
    private final PermissionResolver permissionResolver;
    private final ExerciseGradeRepository exerciseGradeRepository;
    private final ExerciseTopicRepository exerciseTopicRepository;
    private final ExerciseTagRepository exerciseTagRepository;
    private final ProgramGradeSubjectRepository programGradeSubjectRepository;
    private final ProgramGradeRepository programGradeRepository;
    private final TagRepository tagRepository;

    public ExerciseResponse create(ExerciseCreateRequest request, Long userId) {
        Long schoolId = resolveSchoolId();

        if (schoolId == null && !canCreateSystemExercises()) {
            throw new AccessDeniedException("School context is required to create an exercise");
        }

        validateTopicAccess(request.getTopicId(), schoolId);
        validateSubjectId(request.getSubjectId());
        validateTopicSubjectConsistency(request.getTopicId(), request.getSubjectId());
        validateGradeIds(request.getGradeIds());
        validateTagIds(request.getTagIds());
        validateTopicIds(request.getTopicIds(), request.getSubjectId(), schoolId);
        VisibilityScope visibilityScope = parseVisibilityScope(request.getVisibilityScope());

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

        exercise.updateLibraryFields(
                request.getSubjectId(),
                request.getPurpose(),
                request.getLanguage(),
                visibilityScope
        );

        Exercise saved = exercisePersistencePort.save(exercise);

        if (request.getGradeIds() != null && !request.getGradeIds().isEmpty()) {
            exerciseGradeRepository.saveAll(
                request.getGradeIds().stream()
                    .map(gradeId -> new ru.ildar.schoolpoint.education.domain.model.ExerciseGrade(saved.getId(), gradeId))
                    .toList()
            );
        }
        if (request.getTopicIds() != null && !request.getTopicIds().isEmpty()) {
            exerciseTopicRepository.saveAll(
                request.getTopicIds().stream()
                    .map(topicId -> new ru.ildar.schoolpoint.education.domain.model.ExerciseTopic(saved.getId(), topicId))
                    .toList()
            );
        }
        if (request.getTagIds() != null && !request.getTagIds().isEmpty()) {
            exerciseTagRepository.saveAll(
                request.getTagIds().stream()
                    .map(tagId -> new ru.ildar.schoolpoint.education.domain.model.ExerciseTag(saved.getId(), tagId))
                    .toList()
            );
        }

        log.info("Exercise created: id={}, code={}, schoolId={}", saved.getId(), saved.getCode(), schoolId);
        return exerciseMapper.toResponse(saved);
    }

    public ExerciseResponse update(Long id, ExerciseUpdateRequest request, Long programId, Long userId) {
        Exercise exercise = findExerciseInContext(id);
        assertCanModify(exercise, userId);

        validateTopicAccess(request.getTopicId(), exercise.getSchoolId());
        validateSubjectId(request.getSubjectId());
        validateTopicSubjectConsistency(request.getTopicId(), request.getSubjectId());
        validateTagIds(request.getTagIds());
        VisibilityScope visibilityScope = parseVisibilityScope(request.getVisibilityScope());

        if (!exercise.getVersion().equals(request.getExpectedVersion())) {
            throw new BusinessException(
                    "Exercise has been modified by another user. Please refresh and try again. "
                    + "Expected version: " + request.getExpectedVersion()
                    + ", current version: " + exercise.getVersion());
        }

        if (programId != null) {
            validateProgramAuthorization(programId);
            validateProgramGradeOwnership(programId, request.getProgramGradeIds());
            validateTopicProgramOwnership(programId, request.getTopicIds());
            validateTopicSubjectConsistencyForIds(request.getTopicIds(), request.getSubjectId());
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

        exercise.updateLibraryFields(
                request.getSubjectId(),
                request.getPurpose(),
                request.getLanguage(),
                visibilityScope
        );

        Exercise saved = exercisePersistencePort.save(exercise);

        if (programId != null) {
            if (request.getProgramGradeIds() != null) {
                syncContextAwareGrades(saved.getId(), programId, request.getProgramGradeIds());
            }
            if (request.getTopicIds() != null) {
                syncContextAwareTopics(saved.getId(), programId, request.getSubjectId(), request.getTopicIds());
            }
        } else {
            if (request.getGradeIds() != null) {
                synchronizeGrades(saved.getId(), request.getGradeIds());
            }
            if (request.getTopicIds() != null) {
                synchronizeTopics(saved.getId(), request.getTopicIds());
            }
        }
        if (request.getTagIds() != null) {
            synchronizeTags(saved.getId(), request.getTagIds());
        }

        log.info("Exercise updated: id={}, title={}, programId={}", saved.getId(), saved.getTitle(), programId);
        return exerciseMapper.toResponse(saved);
    }

    public ExerciseResponse publish(Long id, Long userId) {
        Exercise exercise = findExerciseInContext(id);
        assertCanModify(exercise, userId);

        exercise.publish(userId);
        Exercise saved = exercisePersistencePort.save(exercise);
        log.info("Exercise published: id={}", saved.getId());
        return exerciseMapper.toResponse(saved);
    }

    public ExerciseResponse unpublish(Long id, Long userId) {
        Exercise exercise = findExerciseInContext(id);
        assertCanModify(exercise, userId);

        exercise.unpublish(userId);
        Exercise saved = exercisePersistencePort.save(exercise);
        log.info("Exercise unpublished: id={}", saved.getId());
        return exerciseMapper.toResponse(saved);
    }

    public ExerciseResponse archive(Long id, Long userId) {
        Exercise exercise = findExerciseInContext(id);
        assertCanModify(exercise, userId);

        exercise.archive(userId);
        Exercise saved = exercisePersistencePort.save(exercise);
        log.info("Exercise archived: id={}", saved.getId());
        return exerciseMapper.toResponse(saved);
    }

    public ExerciseResponse restore(Long id, Long userId) {
        Exercise exercise = findExerciseInContext(id);
        assertCanModify(exercise, userId);

        exercise.unarchive(userId);
        Exercise saved = exercisePersistencePort.save(exercise);
        log.info("Exercise unarchived: id={}", saved.getId());
        return exerciseMapper.toResponse(saved);
    }

    public ExerciseResponse restoreDeleted(Long id, Long userId) {
        Long schoolId = resolveSchoolId();
        Exercise exercise = exercisePersistencePort.findDeletedByIdAndSchoolId(id, schoolId)
                .orElseThrow(() -> new NotFoundException("Deleted exercise not found: " + id));

        assertCanModify(exercise, userId);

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
        assertCanDelete(exercise, userId);

        long actualActivityCount = exercisePersistencePort.countActiveActivitiesByExerciseId(id);
        if (actualActivityCount > 0) {
            throw new BusinessException(
                    "Cannot delete exercise that is used in " + actualActivityCount + " activity/activities. "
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

    private void assertCanModify(Exercise exercise, Long userId) {
        if (exercise.getSchoolId() == null) {
            if (!canEditSystemExercises()) {
                throw new AccessDeniedException("System exercises are read-only");
            }
            return;
        }

        if (exercise.getStatus() == ru.ildar.schoolpoint.education.domain.model.ExerciseStatus.DRAFT) {
            if (!exercise.getCreatedBy().equals(userId)) {
                throw new AccessDeniedException("Draft exercises can only be modified by their owner");
            }
        }
    }

    private void assertCanDelete(Exercise exercise, Long userId) {
        if (exercise.getSchoolId() == null && !canDeleteSystemExercises()) {
            throw new AccessDeniedException("Insufficient permissions to delete system exercises");
        }

        if (exercise.getStatus() == ru.ildar.schoolpoint.education.domain.model.ExerciseStatus.DRAFT) {
            if (!exercise.getCreatedBy().equals(userId)) {
                throw new AccessDeniedException("Draft exercises can only be deleted by their owner");
            }
        }
    }

    private void assertCanCopy(Exercise exercise, Long userId) {
        if (exercise.getSchoolId() == null) {
            return;
        }

        if (exercise.getStatus() == ru.ildar.schoolpoint.education.domain.model.ExerciseStatus.DRAFT) {
            if (!exercise.getCreatedBy().equals(userId)) {
                throw new AccessDeniedException("Cannot copy another user's draft exercise");
            }
        } else if (exercise.getVisibilityScope() == ru.ildar.schoolpoint.cmf.domain.enums.VisibilityScope.PRIVATE) {
            if (!exercise.getCreatedBy().equals(userId)) {
                throw new AccessDeniedException("Cannot copy a private exercise you do not own");
            }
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

    private void validateTopicSubjectConsistency(Long topicId, Long subjectId) {
        if (topicId == null || subjectId == null) {
            return;
        }

        Topic topic = topicPersistencePort.findByIdAndSchoolId(topicId, null)
                .or(() -> topicPersistencePort.findByIdAndSchoolId(topicId, resolveSchoolId()))
                .orElse(null);

        if (topic == null) {
            return;
        }

        ProgramGradeSubject pgs = topic.getProgramGradeSubject();
        if (pgs != null && pgs.getSubject() != null) {
            Long topicSubjectId = pgs.getSubject().getId();
            if (!subjectId.equals(topicSubjectId)) {
                throw new BusinessException(
                        "Topic does not belong to the Exercise's subject. "
                        + "Topic subject: " + topicSubjectId + ", Exercise subject: " + subjectId);
            }
        }
    }

    private void validateGradeIds(List<Long> gradeIds) {
        if (gradeIds == null || gradeIds.isEmpty()) {
            return;
        }
        for (Long gradeId : gradeIds) {
            if (!programGradeRepository.existsById(gradeId)) {
                throw new NotFoundException("Grade not found: " + gradeId);
            }
        }
    }

    private void validateTagIds(List<UUID> tagIds) {
        if (tagIds == null || tagIds.isEmpty()) {
            return;
        }
        for (UUID tagId : tagIds) {
            if (!tagRepository.existsById(tagId)) {
                throw new NotFoundException("Tag not found: " + tagId);
            }
        }
    }

    private void validateTopicIds(List<Long> topicIds, Long subjectId, Long schoolId) {
        if (topicIds == null || topicIds.isEmpty()) {
            return;
        }
        for (Long topicId : topicIds) {
            validateTopicAccess(topicId, schoolId);
            validateTopicPublishedStatus(topicId);
            if (subjectId != null) {
                validateTopicSubjectConsistency(topicId, subjectId);
            }
        }
    }

    private void validateTopicPublishedStatus(Long topicId) {
        if (topicId == null) {
            return;
        }
        Topic topic = topicPersistencePort.findSystemTopicById(topicId)
                .or(() -> topicPersistencePort.findByIdAndSchoolId(topicId, null))
                .or(() -> topicPersistencePort.findByIdAndSchoolId(topicId, resolveSchoolId()))
                .orElse(null);
        if (topic != null && topic.getStatus() != TopicStatus.PUBLISHED) {
            throw new BusinessException(
                    "Topic " + topicId + " is not published. Only PUBLISHED topics can be attached to exercises. "
                    + "Current status: " + topic.getStatus());
        }
    }

    private void synchronizeGrades(Long exerciseId, List<Long> newGradeIds) {
        List<Long> existing = exerciseGradeRepository.findGradeIdsByExerciseId(exerciseId);
        Set<Long> newSet = new HashSet<>(newGradeIds);

        List<Long> toRemove = existing.stream()
                .filter(id -> !newSet.contains(id))
                .toList();
        if (!toRemove.isEmpty()) {
            exerciseGradeRepository.deleteByExerciseIdAndGradeIds(exerciseId, toRemove);
        }

        List<Long> toAdd = newSet.stream()
                .filter(id -> !existing.contains(id))
                .toList();
        for (Long gradeId : toAdd) {
            exerciseGradeRepository.save(new ru.ildar.schoolpoint.education.domain.model.ExerciseGrade(exerciseId, gradeId));
        }
    }

    private void synchronizeTopics(Long exerciseId, List<Long> newTopicIds) {
        List<Long> existing = exerciseTopicRepository.findTopicIdsByExerciseId(exerciseId);
        Set<Long> newSet = new HashSet<>(newTopicIds);

        List<Long> toRemove = existing.stream()
                .filter(id -> !newSet.contains(id))
                .toList();
        if (!toRemove.isEmpty()) {
            exerciseTopicRepository.deleteByExerciseIdAndTopicIds(exerciseId, toRemove);
        }

        List<Long> toAdd = newSet.stream()
                .filter(id -> !existing.contains(id))
                .toList();
        for (Long topicId : toAdd) {
            exerciseTopicRepository.save(new ru.ildar.schoolpoint.education.domain.model.ExerciseTopic(exerciseId, topicId));
        }
    }

    private void synchronizeTags(Long exerciseId, List<UUID> newTagIds) {
        List<UUID> existing = exerciseTagRepository.findTagIdsByExerciseId(exerciseId);
        Set<UUID> newSet = new HashSet<>(newTagIds);

        List<UUID> toRemove = existing.stream()
                .filter(id -> !newSet.contains(id))
                .toList();
        if (!toRemove.isEmpty()) {
            exerciseTagRepository.deleteByExerciseIdAndTagIds(exerciseId, toRemove);
        }

        List<UUID> toAdd = newSet.stream()
                .filter(id -> !existing.contains(id))
                .toList();
        for (UUID tagId : toAdd) {
            exerciseTagRepository.save(new ru.ildar.schoolpoint.education.domain.model.ExerciseTag(exerciseId, tagId));
        }
    }

    private boolean canCreateSystemExercises() {
        return permissionResolver.hasAnyPermission(
                PermissionCode.EXERCISE_SYSTEM_CREATE,
                PermissionCode.SYSTEM_ADMIN_CREATE);
    }

    private boolean canEditSystemExercises() {
        return permissionResolver.hasAnyPermission(
                PermissionCode.EXERCISE_SYSTEM_EDIT,
                PermissionCode.SYSTEM_ADMIN_EDIT);
    }

    private boolean canDeleteSystemExercises() {
        return permissionResolver.hasAnyPermission(
                PermissionCode.EXERCISE_SYSTEM_DELETE,
                PermissionCode.SYSTEM_ADMIN_DELETE);
    }

    private void validateSubjectId(Long subjectId) {
        if (subjectId == null) {
            return;
        }
        subjectRepository.findById(subjectId)
                .orElseThrow(() -> new NotFoundException("Subject not found: " + subjectId));
    }

    private VisibilityScope parseVisibilityScope(String visibilityScope) {
        if (visibilityScope == null || visibilityScope.isBlank()) {
            return VisibilityScope.PRIVATE;
        }
        return VisibilityScope.valueOf(visibilityScope.toUpperCase());
    }

    private void validateProgramAuthorization(Long programId) {
        if (!permissionResolver.hasAnyPermission(
                PermissionCode.PROGRAM_VIEW,
                PermissionCode.PROGRAM_EDIT)) {
            throw new AccessDeniedException("No access to program: " + programId);
        }
    }

    private void validateProgramGradeOwnership(Long programId, List<Long> programGradeIds) {
        if (programGradeIds == null || programGradeIds.isEmpty()) {
            return;
        }
        for (Long programGradeId : programGradeIds) {
            ProgramGrade pg = programGradeRepository.findById(programGradeId)
                    .orElseThrow(() -> new NotFoundException("ProgramGrade not found: " + programGradeId));
            if (!pg.getProgram().getId().equals(programId)) {
                throw new ru.ildar.schoolpoint.common.exception.BusinessException(
                        "ProgramGrade " + programGradeId + " does not belong to program " + programId);
            }
        }
    }

    private void validateTopicProgramOwnership(Long programId, List<Long> topicIds) {
        if (topicIds == null || topicIds.isEmpty()) {
            return;
        }
        for (Long topicId : topicIds) {
            Topic topic = topicPersistencePort.findSystemTopicById(topicId)
                    .or(() -> topicPersistencePort.findByIdAndSchoolId(topicId, null))
                    .orElse(null);
            if (topic == null) {
                throw new NotFoundException("Topic not found: " + topicId);
            }
            if (topic.getStatus() != TopicStatus.PUBLISHED) {
                throw new ru.ildar.schoolpoint.common.exception.BusinessException(
                        "Topic " + topicId + " is not published. Only PUBLISHED topics can be attached to exercises. "
                        + "Current status: " + topic.getStatus());
            }
            ProgramGradeSubject pgs = topic.getProgramGradeSubject();
            if (pgs != null && pgs.getProgramGrade() != null && pgs.getProgramGrade().getProgram() != null) {
                if (!pgs.getProgramGrade().getProgram().getId().equals(programId)) {
                    throw new ru.ildar.schoolpoint.common.exception.BusinessException(
                            "Topic " + topicId + " does not belong to program " + programId);
                }
            }
        }
    }

    private void validateTopicSubjectConsistencyForIds(List<Long> topicIds, Long subjectId) {
        if (topicIds == null || topicIds.isEmpty() || subjectId == null) {
            return;
        }
        for (Long topicId : topicIds) {
            validateTopicSubjectConsistency(topicId, subjectId);
        }
    }

    private void syncContextAwareGrades(Long exerciseId, Long programId, List<Long> programGradeIds) {
        List<Long> existing = exerciseGradeRepository.findGradeIdsByExerciseIdAndProgramId(exerciseId, programId);
        Set<Long> newSet = new HashSet<>(programGradeIds);

        List<Long> toRemove = existing.stream()
                .filter(id -> !newSet.contains(id))
                .toList();
        if (!toRemove.isEmpty()) {
            exerciseGradeRepository.deleteByExerciseIdAndGradeIds(exerciseId, toRemove);
        }

        List<Long> toAdd = newSet.stream()
                .filter(id -> !existing.contains(id))
                .toList();
        for (Long gradeId : toAdd) {
            exerciseGradeRepository.save(new ru.ildar.schoolpoint.education.domain.model.ExerciseGrade(exerciseId, gradeId));
        }

        log.debug("Exercise grades synced (context-aware): exerciseId={}, programId={}, added={}, removed={}",
                exerciseId, programId, toAdd.size(), toRemove.size());
    }

    private void syncContextAwareTopics(Long exerciseId, Long programId, Long subjectId, List<Long> topicIds) {
        List<Long> existing = exerciseTopicRepository.findTopicIdsByExerciseIdAndProgramId(exerciseId, programId);
        Set<Long> newSet = new HashSet<>(topicIds);

        List<Long> toRemove = existing.stream()
                .filter(id -> !newSet.contains(id))
                .toList();
        if (!toRemove.isEmpty()) {
            exerciseTopicRepository.deleteByExerciseIdAndTopicIds(exerciseId, toRemove);
        }

        List<Long> toAdd = newSet.stream()
                .filter(id -> !existing.contains(id))
                .toList();
        for (Long topicId : toAdd) {
            exerciseTopicRepository.save(new ru.ildar.schoolpoint.education.domain.model.ExerciseTopic(exerciseId, topicId));
        }

        log.debug("Exercise topics synced (context-aware): exerciseId={}, programId={}, subjectId={}, added={}, removed={}",
                exerciseId, programId, subjectId, toAdd.size(), toRemove.size());
    }

    public ExerciseResponse copy(Long sourceId, Long userId) {
        Long schoolId = resolveSchoolId();
        if (schoolId == null) {
            throw new AccessDeniedException("School context is required to copy an exercise");
        }

        Exercise source = exercisePersistencePort.findByIdAndSchoolId(sourceId, null)
                .or(() -> exercisePersistencePort.findByIdAndSchoolId(sourceId, schoolId))
                .orElseThrow(() -> new NotFoundException("Exercise not found: " + sourceId));

        assertCanCopy(source, userId);

        String code = generateCode();
        Exercise copy = new Exercise(
                code,
                source.getTitle() + " (копия)",
                source.getDescription(),
                source.getExerciseType(),
                source.getBasePoints(),
                source.getEstimatedTimeMinutes(),
                source.getTopicId(),
                schoolId,
                userId
        );

        copy.updateLibraryFields(
                source.getSubjectId(),
                source.getPurpose(),
                source.getLanguage(),
                source.getVisibilityScope()
        );

        Exercise saved = exercisePersistencePort.save(copy);

        List<Long> sourceGradeIds = exerciseGradeRepository.findGradeIdsByExerciseId(sourceId);
        if (!sourceGradeIds.isEmpty()) {
            exerciseGradeRepository.saveAll(
                sourceGradeIds.stream()
                    .map(gradeId -> new ru.ildar.schoolpoint.education.domain.model.ExerciseGrade(saved.getId(), gradeId))
                    .toList()
            );
        }

        List<Long> sourceTopicIds = exerciseTopicRepository.findTopicIdsByExerciseId(sourceId);
        if (!sourceTopicIds.isEmpty()) {
            exerciseTopicRepository.saveAll(
                sourceTopicIds.stream()
                    .map(topicId -> new ru.ildar.schoolpoint.education.domain.model.ExerciseTopic(saved.getId(), topicId))
                    .toList()
            );
        }

        List<UUID> sourceTagIds = exerciseTagRepository.findTagIdsByExerciseId(sourceId);
        if (!sourceTagIds.isEmpty()) {
            exerciseTagRepository.saveAll(
                sourceTagIds.stream()
                    .map(tagId -> new ru.ildar.schoolpoint.education.domain.model.ExerciseTag(saved.getId(), tagId))
                    .toList()
            );
        }

        log.info("Exercise copied: sourceId={}, newId={}, code={}", sourceId, saved.getId(), code);
        return exerciseMapper.toResponse(saved);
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

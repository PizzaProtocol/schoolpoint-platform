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
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseGrade;
import ru.ildar.schoolpoint.education.domain.model.ExerciseTag;
import ru.ildar.schoolpoint.education.domain.model.ExerciseTopic;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;
import ru.ildar.schoolpoint.cmf.domain.enums.VisibilityScope;
import ru.ildar.schoolpoint.education.infrastructure.repository.ExerciseGradeRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ExerciseTagRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ExerciseTopicRepository;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeRepository;
import ru.ildar.schoolpoint.assessment.domain.TagRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.application.port.out.TopicPersistencePort;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Transactional
public class ExerciseLibraryService {

    private static final Logger log = LoggerFactory.getLogger(ExerciseLibraryService.class);

    private final ExerciseGradeRepository exerciseGradeRepository;
    private final ExerciseTopicRepository exerciseTopicRepository;
    private final ExerciseTagRepository exerciseTagRepository;
    private final ExercisePersistencePort exercisePersistencePort;
    private final SchoolContext schoolContext;
    private final PermissionResolver permissionResolver;
    private final ProgramGradeRepository programGradeRepository;
    private final TagRepository tagRepository;
    private final TopicPersistencePort topicPersistencePort;

    public List<Long> getGradeIds(Long exerciseId) {
        findAndAuthorizeReadExercise(exerciseId);
        return exerciseGradeRepository.findGradeIdsByExerciseId(exerciseId);
    }

    public List<Long> getTopicIds(Long exerciseId) {
        findAndAuthorizeReadExercise(exerciseId);
        return exerciseTopicRepository.findTopicIdsByExerciseId(exerciseId);
    }

    public List<UUID> getTagIds(Long exerciseId) {
        findAndAuthorizeReadExercise(exerciseId);
        return exerciseTagRepository.findTagIdsByExerciseId(exerciseId);
    }

    public void setGrades(Long exerciseId, List<Long> gradeIds) {
        Exercise exercise = findAndAuthorizeExercise(exerciseId);

        for (Long gradeId : gradeIds) {
            if (!programGradeRepository.existsById(gradeId)) {
                throw new NotFoundException("Grade not found: " + gradeId);
            }
        }

        List<Long> existing = exerciseGradeRepository.findGradeIdsByExerciseId(exerciseId);
        Set<Long> newSet = new HashSet<>(gradeIds);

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
            exerciseGradeRepository.save(new ExerciseGrade(exerciseId, gradeId));
        }

        log.debug("Exercise grades updated: exerciseId={}, added={}, removed={}", exerciseId, toAdd.size(), toRemove.size());
    }

    public void setTopics(Long exerciseId, List<Long> topicIds) {
        Exercise exercise = findAndAuthorizeExercise(exerciseId);

        for (Long topicId : topicIds) {
            validateTopicAccess(topicId, exercise.getSchoolId());
            if (exercise.getSubjectId() != null) {
                validateTopicSubjectConsistency(topicId, exercise.getSubjectId());
            }
        }

        List<Long> existing = exerciseTopicRepository.findTopicIdsByExerciseId(exerciseId);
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
            exerciseTopicRepository.save(new ExerciseTopic(exerciseId, topicId));
        }

        log.debug("Exercise topics updated: exerciseId={}, added={}, removed={}", exerciseId, toAdd.size(), toRemove.size());
    }

    public void setTags(Long exerciseId, List<UUID> tagIds) {
        Exercise exercise = findAndAuthorizeExercise(exerciseId);

        for (UUID tagId : tagIds) {
            if (!tagRepository.existsById(tagId)) {
                throw new NotFoundException("Tag not found: " + tagId);
            }
        }

        List<UUID> existing = exerciseTagRepository.findTagIdsByExerciseId(exerciseId);
        Set<UUID> newSet = new HashSet<>(tagIds);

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
            exerciseTagRepository.save(new ExerciseTag(exerciseId, tagId));
        }

        log.debug("Exercise tags updated: exerciseId={}, added={}, removed={}", exerciseId, toAdd.size(), toRemove.size());
    }

    private Exercise findAndAuthorizeReadExercise(Long exerciseId) {
        Long schoolId = schoolContext.getCurrent()
                .map(SchoolContextData::id)
                .orElse(null);
        Long currentUserId = resolveCurrentUserId();

        Exercise exercise = exercisePersistencePort.findByIdAndSchoolId(exerciseId, schoolId)
                .orElseThrow(() -> new NotFoundException("Exercise not found: " + exerciseId));

        assertCanRead(exercise, currentUserId);
        return exercise;
    }

    private Exercise findAndAuthorizeExercise(Long exerciseId) {
        Long schoolId = schoolContext.getCurrent()
                .map(SchoolContextData::id)
                .orElse(null);
        Long currentUserId = resolveCurrentUserId();

        Exercise exercise = exercisePersistencePort.findByIdAndSchoolId(exerciseId, schoolId)
                .orElseThrow(() -> new NotFoundException("Exercise not found: " + exerciseId));

        assertCanRead(exercise, currentUserId);
        assertCanModify(exercise, schoolId);
        return exercise;
    }

    private void assertCanRead(Exercise exercise, Long currentUserId) {
        if (exercise.getSchoolId() == null) {
            return;
        }

        if (exercise.getStatus() == ExerciseStatus.DRAFT) {
            if (currentUserId == null || !exercise.getCreatedBy().equals(currentUserId)) {
                throw new NotFoundException("Exercise not found: " + exercise.getId());
            }
        } else if (exercise.getVisibilityScope() == VisibilityScope.PRIVATE) {
            if (currentUserId == null || !exercise.getCreatedBy().equals(currentUserId)) {
                throw new NotFoundException("Exercise not found: " + exercise.getId());
            }
        }
    }

    private void assertCanModify(Exercise exercise, Long currentSchoolId) {
        if (exercise.getSchoolId() == null) {
            if (!permissionResolver.hasAnyPermission(PermissionCode.EXERCISE_SYSTEM_EDIT, PermissionCode.SYSTEM_ADMIN_EDIT)) {
                throw new AccessDeniedException("System exercises are read-only");
            }
            return;
        }

        if (exercise.getStatus() == ExerciseStatus.DRAFT) {
            Long userId = resolveCurrentUserId();
            if (userId != null && !exercise.getCreatedBy().equals(userId)) {
                throw new AccessDeniedException("Draft exercises can only be modified by their owner");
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
        } else {
            topicPersistencePort.findByIdAndSchoolId(topicId, exerciseSchoolId)
                    .orElseThrow(() -> new NotFoundException("Topic not found or inaccessible: " + topicId));
        }
    }

    private void validateTopicSubjectConsistency(Long topicId, Long subjectId) {
        if (topicId == null || subjectId == null) {
            return;
        }
        Long schoolId = schoolContext.getCurrent()
                .map(SchoolContextData::id)
                .orElse(null);
        Topic topic = topicPersistencePort.findByIdAndSchoolId(topicId, schoolId)
                .orElse(null);
        if (topic == null) {
            return;
        }
        if (topic.getProgramGradeSubject() != null && topic.getProgramGradeSubject().getSubject() != null) {
            Long topicSubjectId = topic.getProgramGradeSubject().getSubject().getId();
            if (!subjectId.equals(topicSubjectId)) {
                throw new BusinessException(
                        "Topic does not belong to the Exercise's subject. "
                        + "Topic subject: " + topicSubjectId + ", Exercise subject: " + subjectId);
            }
        }
    }

    private Long resolveCurrentUserId() {
        try {
            org.springframework.security.core.Authentication auth =
                    org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
            if (auth != null && auth.getPrincipal() instanceof ru.ildar.schoolpoint.auth.model.CurrentUser user) {
                return user.userId();
            }
        } catch (Exception ignored) {
        }
        return null;
    }
}

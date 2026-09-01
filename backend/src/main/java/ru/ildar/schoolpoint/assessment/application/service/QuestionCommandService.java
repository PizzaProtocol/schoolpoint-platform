package ru.ildar.schoolpoint.assessment.application.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.assessment.application.dto.CreateQuestionRequest;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionResponse;
import ru.ildar.schoolpoint.assessment.application.dto.UpdateQuestionRequest;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputQuestionContent;
import ru.ildar.schoolpoint.assessment.application.mapper.QuestionMapper;
import ru.ildar.schoolpoint.assessment.application.validation.QuestionContentValidator;
import ru.ildar.schoolpoint.assessment.domain.AssessmentQuestionRepository;
import ru.ildar.schoolpoint.assessment.domain.ContentScope;
import ru.ildar.schoolpoint.assessment.domain.QuestionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionStatus;
import ru.ildar.schoolpoint.assessment.domain.QuestionType;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionEntity;
import ru.ildar.schoolpoint.assessment.domain.TagEntity;
import ru.ildar.schoolpoint.assessment.domain.TagRepository;
import ru.ildar.schoolpoint.assessment.application.service.QuestionHierarchyResolver.HierarchyResult;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.common.auth.CurrentUserProvider;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.authorization.exception.AccessDeniedException;
import ru.ildar.schoolpoint.authorization.security.service.PermissionResolver;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;

import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class QuestionCommandService {

    private final AssessmentQuestionRepository questionRepository;
    private final TagRepository tagRepository;
    private final CurrentUserProvider currentUserProvider;
    private final ExercisePersistencePort exerciseRepository;
    private final QuestionContentValidator contentValidator;
    private final QuestionMapper questionMapper;
    private static final Logger log = LoggerFactory.getLogger(QuestionCommandService.class);

    private final Audit audit;
    private final QuestionHierarchyResolver hierarchyResolver;
    private final ObjectMapper objectMapper;
    private final SchoolContext schoolContext;
    private final PermissionResolver permissionResolver;

    @Transactional
    public QuestionResponse createQuestion(CreateQuestionRequest request) {
        log.info("[TaskEditor][Command] createQuestion: questionType={} exerciseId={} content.present={}",
                request.questionType(), request.exerciseId(),
                request.content() != null);
        if (request.content() != null) {
            log.info("[TaskEditor][Command] content.content.size={} content.inputs.size={}",
                    request.content().content() != null ? request.content().content().size() : 0,
                    request.content().inputs() != null ? request.content().inputs().size() : 0);
        }
        Long currentUserId = currentUserProvider.getCurrentUserId();
        QuestionEntity question = new QuestionEntity(currentUserId);
        QuestionType questionType = request.questionType();
        log.info("[TaskEditor][Command] BEFORE contentValidator.validate");
        contentValidator.validate(questionType, request.options(), request.correctAnswer(), request.content(), true);
        log.info("[TaskEditor][Command] AFTER contentValidator.validate — OK");

        Long schoolId = resolveSchoolId();
        Exercise exercise = exerciseRepository.findByIdAndSchoolId(request.exerciseId(), schoolId)
                .orElseThrow(() -> new NotFoundException("Exercise not found or access denied: " + request.exerciseId()));
        if (exercise.isDeleted()) {
            throw new BusinessException("Cannot add questions to a deleted exercise");
        }
        if (exercise.getStatus() == ExerciseStatus.ARCHIVED) {
            throw new BusinessException("Cannot add questions to an archived exercise");
        }
        rejectSystemContentMutation(exercise);
        question.changeExercise(exercise);

        HierarchyResult hierarchy = hierarchyResolver.resolve(exercise);
        Long subjectId = hierarchy.subjectId();
        Long topicId = hierarchy.topicId();
        Long chapterId = hierarchy.chapterId();

        int points = request.points() != null ? request.points() : 10;
        QuestionVersionEntity version = question.addNewVersion(
                request.title(), request.questionText(), request.explanation(),
                questionType, request.difficultyLevel(),
                points, request.xpReward(),
                subjectId, topicId, chapterId,
                ContentScope.PRIVATE);

        contentValidator.applyContent(version, questionType, request.options(), request.correctAnswer());
        log.info("[TaskEditor][Command] BEFORE applyInputContent — content.present={}", request.content() != null);
        applyInputContent(version, questionType, request.content());
        log.info("[TaskEditor][Command] AFTER applyInputContent");
        version.replaceTags(resolveTags(nullToEmpty(request.tagIds())));

        QuestionEntity saved = questionRepository.save(question);
        QuestionVersionEntity currentVersion = saved.getCurrentVersion()
                .orElseThrow(() -> new IllegalStateException("No version after creation"));

        audit.record()
            .created(saved)
            .by(currentUserId, null, null, null)
            .commit();

        return questionMapper.toResponse(saved, currentVersion);
    }

    @Transactional
    public QuestionResponse updateQuestionVersion(UUID questionId, UUID versionId, UpdateQuestionRequest request) {
        log.info("[TaskEditor][Command] updateQuestionVersion: questionId={} versionId={} questionType={} content.present={}",
                questionId, versionId, request.questionType(), request.content() != null);
        if (request.content() != null) {
            log.info("[TaskEditor][Command] content.content.size={} content.inputs.size={}",
                    request.content().content() != null ? request.content().content().size() : 0,
                    request.content().inputs() != null ? request.content().inputs().size() : 0);
        }
        Long currentUserId = currentUserProvider.getCurrentUserId();
        QuestionEntity question = findQuestion(questionId);
        QuestionVersionEntity version = question.getVersionById(versionId);

        if (version.getStatus() != QuestionStatus.DRAFT) {
            throw new ConflictException("Only DRAFT versions can be modified", "DRAFT_REQUIRED");
        }
        if (!Objects.equals(version.getVersion(), request.expectedVersion())) {
            throw new ConflictException(
                    "Version was modified by another user. Expected version " + request.expectedVersion()
                            + " but was " + version.getVersion(),
                    "BUSINESS_CONFLICT");
        }

        QuestionType questionType = request.questionType();
        log.info("[TaskEditor][Command] BEFORE contentValidator.validate (UPDATE)");
        contentValidator.validate(questionType, request.options(), request.correctAnswer(), request.content(), true);
        log.info("[TaskEditor][Command] AFTER contentValidator.validate (UPDATE) — OK");

        Long subjectId;
        Long topicId;

        HierarchyResult hierarchy = hierarchyResolver.resolve(question);
        if (hierarchy != null) {
            subjectId = hierarchy.subjectId();
            topicId = hierarchy.topicId();
        } else {
            subjectId = null;
            topicId = null;
        }

        version.applyUpdate(
                request.title(), request.questionText(), request.explanation(),
                questionType, request.difficultyLevel(),
                request.points() != null ? request.points() : 10,
                request.xpReward(),
                subjectId, topicId,
                version.getContentScope());

        version.clearOptions();
        contentValidator.applyContent(version, questionType, request.options(), request.correctAnswer());
        log.info("[TaskEditor][Command] BEFORE applyInputContent (UPDATE) — content.present={}", request.content() != null);
        applyInputContent(version, questionType, request.content());
        log.info("[TaskEditor][Command] AFTER applyInputContent (UPDATE)");
        version.replaceTags(resolveTags(nullToEmpty(request.tagIds())));
        questionRepository.flush();

        audit.record()
            .updated(question)
            .by(currentUserId, null, null, null)
            .commit();

        return questionMapper.toResponse(question, version);
    }

    @Transactional
    public QuestionResponse changeQuestionExercise(UUID questionId, Long newExerciseId) {
        QuestionEntity question = findQuestion(questionId);
        Long schoolId = resolveSchoolId();
        Exercise exercise = exerciseRepository.findByIdAndSchoolId(newExerciseId, schoolId)
                .orElseThrow(() -> new NotFoundException("Exercise not found or access denied: " + newExerciseId));
        if (exercise.isDeleted()) {
            throw new BusinessException("Cannot move questions to a deleted exercise");
        }
        if (exercise.getStatus() == ExerciseStatus.ARCHIVED) {
            throw new BusinessException("Cannot move questions to an archived exercise");
        }
        rejectSystemContentMutation(exercise);

        question.changeExercise(exercise);

        HierarchyResult hierarchy = hierarchyResolver.resolve(exercise);
        for (QuestionVersionEntity v : question.getVersions()) {
            v.updateHierarchyFromExercise(hierarchy.subjectId(), hierarchy.topicId());
        }

        questionRepository.save(question);
        QuestionVersionEntity currentVersion = question.getCurrentVersion()
                .orElseThrow(() -> new IllegalStateException("Question has no versions"));
        return questionMapper.toResponse(question, currentVersion);
    }

    @Transactional
    public void deleteQuestion(UUID id) {
        Long currentUserId = currentUserProvider.getCurrentUserId();
        QuestionEntity question = findQuestion(id);
        question.markDeleted(currentUserId);
        questionRepository.save(question);
        audit.record()
            .deleted(question)
            .by(currentUserId, null, null, null)
            .commit();
    }

    public QuestionEntity findQuestion(UUID id) {
        return questionRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Question not found"));
    }

    public List<QuestionEntity> findAllByIdOrThrow(List<UUID> ids) {
        List<QuestionEntity> found = questionRepository.findAllById(ids);
        if (found.size() != ids.size()) {
            Set<UUID> foundIds = found.stream().map(QuestionEntity::getId).collect(Collectors.toSet());
            List<UUID> missing = ids.stream().filter(id -> !foundIds.contains(id)).toList();
            throw new NotFoundException("Questions not found: " + missing);
        }
        return found;
    }

    public Set<TagEntity> resolveTags(List<UUID> tagIds) {
        if (tagIds.isEmpty()) {
            return new HashSet<>();
        }
        List<TagEntity> found = tagRepository.findAllById(tagIds);
        if (found.size() != tagIds.size()) {
            Set<UUID> foundIds = found.stream().map(TagEntity::getId).collect(Collectors.toSet());
            List<UUID> missing = tagIds.stream().filter(id -> !foundIds.contains(id)).toList();
            throw new NotFoundException("Tags not found: " + missing);
        }
        return new HashSet<>(found);
    }

    private static List<UUID> nullToEmpty(List<UUID> list) {
        return list != null ? list : List.of();
    }

    private Long resolveSchoolId() {
        return schoolContext.getCurrent()
                .map(SchoolContextData::id)
                .orElse(null);
    }

    /**
     * System content (schoolId IS NULL) can only be mutated by SYSTEM_ADMIN.
     */
    private void rejectSystemContentMutation(Exercise exercise) {
        if (exercise.getSchoolId() != null || isSystemAdmin()) {
            return;
        }
        throw new AccessDeniedException(
                "System content cannot be modified. Copy this exercise to your school workspace first.");
    }

    private boolean isSystemAdmin() {
        return permissionResolver.hasAnyPermission(
                "SYSTEM_ADMIN_VIEW", "SYSTEM_ADMIN_CREATE", "SYSTEM_ADMIN_EDIT", "SYSTEM_ADMIN_DELETE");
    }

    private void applyInputContent(QuestionVersionEntity version, QuestionType type,
                                   InputQuestionContent content) {
        if (type == QuestionType.INPUT) {
            log.info("[TaskEditor][Command] applyInputContent: content.present={} content-null={} content-empty={} inputs-null={} inputs-empty={}",
                    content != null,
                    content != null && content.content() == null,
                    content != null && content.content() != null && content.content().isEmpty(),
                    content != null && content.inputs() == null,
                    content != null && content.inputs() != null && content.inputs().isEmpty());
            String serialized = serialize(content);
            log.info("[TaskEditor][Command] serialized content length={}", serialized.length());
            version.applyInputContent(serialized);
        } else {
            version.clearInputContent();
        }
    }

    private String serialize(InputQuestionContent content) {
        if (content == null) {
            throw new BusinessException("INPUT question must have content");
        }
        try {
            return objectMapper.writeValueAsString(content);
        } catch (JsonProcessingException e) {
            throw new BusinessException("Cannot serialize input question content", e);
        }
    }
}

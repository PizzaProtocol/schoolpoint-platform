package ru.ildar.schoolpoint.assessment.application.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.assessment.application.dto.CreateQuestionRequest;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionResponse;
import ru.ildar.schoolpoint.assessment.application.dto.UpdateQuestionRequest;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputQuestionContent;
import ru.ildar.schoolpoint.assessment.application.mapper.QuestionMapper;
import ru.ildar.schoolpoint.assessment.application.validation.FillGapsDocumentValidator;
import ru.ildar.schoolpoint.assessment.application.validation.QuestionContentValidator;
import ru.ildar.schoolpoint.assessment.domain.AnswerFeedbackMode;
import ru.ildar.schoolpoint.assessment.domain.AssessmentQuestionRepository;
import ru.ildar.schoolpoint.assessment.domain.ContentScope;
import ru.ildar.schoolpoint.assessment.domain.QuestionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionStatus;
import ru.ildar.schoolpoint.assessment.domain.QuestionType;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionEntity;
import ru.ildar.schoolpoint.assessment.domain.TagEntity;
import ru.ildar.schoolpoint.assessment.domain.TagRepository;
import ru.ildar.schoolpoint.assessment.application.service.QuestionHierarchyResolver.HierarchyResult;
import ru.ildar.schoolpoint.assessment.domain.event.QuestionDeletedEvent;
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

    private static final Logger log = LoggerFactory.getLogger(QuestionCommandService.class);

    private final AssessmentQuestionRepository questionRepository;
    private final TagRepository tagRepository;
    private final CurrentUserProvider currentUserProvider;
    private final ExercisePersistencePort exerciseRepository;
    private final QuestionContentValidator contentValidator;
    private final FillGapsDocumentValidator fillGapsDocumentValidator;
    private final QuestionMapper questionMapper;
    private final Audit audit;
    private final QuestionHierarchyResolver hierarchyResolver;
    private final ObjectMapper objectMapper;
    private final SchoolContext schoolContext;
    private final PermissionResolver permissionResolver;
    private final org.springframework.context.ApplicationEventPublisher eventPublisher;

    @Transactional
    public QuestionResponse createQuestion(CreateQuestionRequest request) {
        Long currentUserId = currentUserProvider.getCurrentUserId();
        QuestionEntity question = new QuestionEntity(currentUserId);
        QuestionType questionType = request.questionType();

        log.debug("createQuestion: questionType={} exerciseId={} content.present={}",
                questionType, request.exerciseId(), request.content() != null);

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

        // Defensive core: FILL_GAPS invariants enforced at this layer
        if (questionType == QuestionType.FILL_GAPS) {
            assertFillGapsContent(request.content(), true);
            assertOneFillGapsPerExercise(exercise.getId(), null);
        }

        contentValidator.validate(questionType, request.options(), request.correctAnswer(), request.content(), request.sentenceBuilderContent(), true);

        question.changeExercise(exercise);

        HierarchyResult hierarchy = hierarchyResolver.resolve(exercise);
        Long subjectId = hierarchy.subjectId();
        Long topicId = hierarchy.topicId();
        Long chapterId = hierarchy.chapterId();

        int points = request.points() != null ? request.points() : 10;
        AnswerFeedbackMode feedbackMode = normalizeFeedbackMode(request.questionType(), request.answerFeedbackMode());
        QuestionVersionEntity version = question.addNewVersion(
                request.title(), request.questionText(), request.explanation(),
                questionType, request.difficultyLevel(),
                points, request.xpReward(),
                subjectId, topicId, chapterId,
                ContentScope.PRIVATE, feedbackMode);

        contentValidator.applyContent(version, questionType, request.options(), request.correctAnswer());
        applyStructuredContent(version, questionType, request.content(), request.sentenceBuilderContent());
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

        QuestionType newType = request.questionType();
        QuestionType oldType = version.getQuestionType();

        log.info("[DIAGNOSTIC] updateQuestionVersion: questionId={} versionId={} oldType={} newType={} content.present={}",
                questionId, versionId, oldType, newType, request.content() != null);

        // Defensive core: FILL_GAPS invariants enforced at this layer
        if (newType == QuestionType.FILL_GAPS) {
            assertFillGapsContent(request.content(), true);

            // Type mutation: non-FILL_GAPS → FILL_GAPS requires uniqueness check
            if (oldType != QuestionType.FILL_GAPS) {
                assertOneFillGapsPerExercise(question.getExercise().getId(), questionId);
            }
        }

        contentValidator.validate(newType, request.options(), request.correctAnswer(), request.content(), request.sentenceBuilderContent(), true);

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
                newType, request.difficultyLevel(),
                request.points() != null ? request.points() : 10,
                request.xpReward(),
                subjectId, topicId,
                version.getContentScope(),
                normalizeFeedbackMode(newType, request.answerFeedbackMode()));

        log.info("[DIAGNOSTIC] After applyUpdate: version.questionType={} version.id={}",
                version.getQuestionType(), version.getId());

        version.clearOptions();
        contentValidator.applyContent(version, newType, request.options(), request.correctAnswer());
        applyStructuredContent(version, newType, request.content(), request.sentenceBuilderContent());
        version.replaceTags(resolveTags(nullToEmpty(request.tagIds())));
        questionRepository.flush();

        log.info("[DIAGNOSTIC] After flush: version.questionType={}", version.getQuestionType());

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

        // Defensive core: moving a FILL_GAPS question requires uniqueness check in target exercise
        QuestionVersionEntity currentVersion = question.getCurrentVersion()
                .orElseThrow(() -> new IllegalStateException("Question has no versions"));
        if (currentVersion.getQuestionType() == QuestionType.FILL_GAPS) {
            assertOneFillGapsPerExercise(exercise.getId(), questionId);
        }

        question.changeExercise(exercise);

        HierarchyResult hierarchy = hierarchyResolver.resolve(exercise);
        for (QuestionVersionEntity v : question.getVersions()) {
            v.updateHierarchyFromExercise(hierarchy.subjectId(), hierarchy.topicId());
        }

        questionRepository.save(question);
        QuestionVersionEntity updatedVersion = question.getCurrentVersion()
                .orElseThrow(() -> new IllegalStateException("Question has no versions"));
        return questionMapper.toResponse(question, updatedVersion);
    }

    @Transactional
    public void deleteQuestion(UUID id) {
        Long currentUserId = currentUserProvider.getCurrentUserId();
        QuestionEntity question = findQuestion(id);
        Long exerciseId = question.getExercise() != null ? question.getExercise().getId() : null;
        question.markDeleted(currentUserId);
        questionRepository.save(question);
        audit.record()
            .deleted(question)
            .by(currentUserId, null, null, null)
            .commit();
        // Publish for education module to soft-delete linked PdfExerciseDocument (lifecycle)
        try {
            eventPublisher.publishEvent(new QuestionDeletedEvent(id, exerciseId, currentUserId));
        } catch (Exception e) {
            log.warn("Failed to publish QuestionDeletedEvent for {}: {}", id, e.getMessage());
        }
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

    // ── FILL_GAPS invariant enforcement ──────────────────────────────────

    /**
     * Validates FILL_GAPS document structure via {@link FillGapsDocumentValidator}.
     * Called as part of the defensive core before generic content validation.
     *
     * @throws BusinessException if content is null or structurally invalid
     */
    private void assertFillGapsContent(InputQuestionContent content, boolean isDraft) {
        if (content == null) {
            throw new BusinessException("FILL_GAPS question must have content");
        }
        fillGapsDocumentValidator.validate(content, isDraft);
    }

    /**
     * Enforces the domain invariant: at most one FILL_GAPS question per Exercise.
     * Uses {@link AssessmentQuestionRepository#countActiveByExerciseIdAndQuestionType}
     * for efficient counting without loading full question graphs.
     *
     * @param exerciseId         the exercise to check
     * @param excludeQuestionId  question to exclude (for update), null for create
     * @throws BusinessException if another FILL_GAPS question already exists
     */
    private void assertOneFillGapsPerExercise(Long exerciseId, UUID excludeQuestionId) {
        long count;
        if (excludeQuestionId == null) {
            count = questionRepository.countActiveByExerciseIdAndQuestionType(
                    exerciseId, QuestionType.FILL_GAPS);
        } else {
            count = questionRepository.countActiveByExerciseIdAndQuestionTypeExclude(
                    exerciseId, QuestionType.FILL_GAPS, excludeQuestionId);
        }
        if (count > 0) {
            throw new BusinessException(
                    "Exercise already contains a FILL_GAPS question. "
                            + "Only one FILL_GAPS question is allowed per exercise.");
        }
    }

    // ── Internal helpers ─────────────────────────────────────────────────

    private static List<UUID> nullToEmpty(List<UUID> list) {
        return list != null ? list : List.of();
    }

    private Long resolveSchoolId() {
        return schoolContext.getCurrent()
                .map(SchoolContextData::id)
                .orElse(null);
    }

    /**
     * System content (schoolId IS NULL) can only be mutated by SYSTEM_ADMIN
     * or users with EXERCISE_SYSTEM_EDIT / QUESTION_CREATE permissions.
     */
    private void rejectSystemContentMutation(Exercise exercise) {
        if (exercise.getSchoolId() != null || isSystemAdmin() || canModifySystemContent()) {
            return;
        }
        throw new AccessDeniedException(
                "System content cannot be modified. Copy this exercise to your school workspace first.");
    }

    private boolean isSystemAdmin() {
        return permissionResolver.hasAnyPermission(
                PermissionCode.SYSTEM_ADMIN_VIEW, PermissionCode.SYSTEM_ADMIN_CREATE,
                PermissionCode.SYSTEM_ADMIN_EDIT, PermissionCode.SYSTEM_ADMIN_DELETE);
    }

    private boolean canModifySystemContent() {
        return permissionResolver.hasAnyPermission(
                PermissionCode.EXERCISE_SYSTEM_EDIT, PermissionCode.EXERCISE_SYSTEM_CREATE,
                PermissionCode.QUESTION_CREATE);
    }

    /**
     * Normalizes answerFeedbackMode: only INPUT, FILL_GAPS and SENTENCE_BUILDER support non-IMMEDIATE modes.
     * For all other question types, the mode is forced to IMMEDIATE regardless of what was sent.
     */
    private AnswerFeedbackMode normalizeFeedbackMode(QuestionType type, AnswerFeedbackMode requested) {
        if (type != QuestionType.INPUT && type != QuestionType.FILL_GAPS && type != QuestionType.SENTENCE_BUILDER) {
            return AnswerFeedbackMode.IMMEDIATE;
        }
        return requested != null ? requested : AnswerFeedbackMode.IMMEDIATE;
    }

    private void applyStructuredContent(QuestionVersionEntity version, QuestionType type,
                                        InputQuestionContent content) {
        applyStructuredContent(version, type, content, null);
    }

    private void applyStructuredContent(QuestionVersionEntity version, QuestionType type,
                                        InputQuestionContent content,
                                        ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceBuilderContent sentenceBuilderContent) {
        if (type == QuestionType.INPUT || type == QuestionType.FILL_GAPS) {
            String serialized = serializeStructuredContent(content);
            version.applyContentJson(serialized);
        } else if (type == QuestionType.SENTENCE_BUILDER) {
            String serialized = serializeSentenceBuilderContent(sentenceBuilderContent);
            version.applyContentJson(serialized);
        } else {
            version.clearContentJson();
        }
    }

    private String serializeStructuredContent(InputQuestionContent content) {
        if (content == null) {
            throw new BusinessException("Structured question content must not be null");
        }
        try {
            return objectMapper.writeValueAsString(content);
        } catch (JsonProcessingException e) {
            throw new BusinessException("Cannot serialize question content", e);
        }
    }

    private String serializeSentenceBuilderContent(ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceBuilderContent content) {
        if (content == null) {
            throw new BusinessException("SentenceBuilder content must not be null");
        }
        try {
            return objectMapper.writeValueAsString(content);
        } catch (JsonProcessingException e) {
            throw new BusinessException("Cannot serialize sentence builder content", e);
        }
    }
}

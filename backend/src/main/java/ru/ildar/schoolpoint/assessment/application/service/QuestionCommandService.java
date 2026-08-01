package ru.ildar.schoolpoint.assessment.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.assessment.application.dto.CreateQuestionRequest;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionResponse;
import ru.ildar.schoolpoint.assessment.application.dto.UpdateQuestionRequest;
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
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;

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
    private final EducationActivityRepository activityRepository;
    private final QuestionContentValidator contentValidator;
    private final QuestionMapper questionMapper;
    private final Audit audit;
    private final QuestionHierarchyResolver hierarchyResolver;

    @Transactional
    public QuestionResponse createQuestion(CreateQuestionRequest request) {
        Long currentUserId = currentUserProvider.getCurrentUserId();
        QuestionEntity question = new QuestionEntity(currentUserId);
        QuestionType questionType = request.questionType();
        contentValidator.validate(questionType, request.options(), request.correctAnswer());

        Long subjectId;
        Long topicId;
        Long chapterId;

        if (request.activityId() != null) {
            Activity activity = activityRepository.findById(request.activityId())
                    .orElseThrow(() -> new BusinessException("Activity not found"));
            HierarchyResult hierarchy = hierarchyResolver.resolve(activity);
            subjectId = hierarchy.subjectId();
            topicId = hierarchy.topicId();
            chapterId = hierarchy.chapterId();
            question.changeActivity(activity);
        } else {
            subjectId = request.subjectId();
            topicId = request.topicId();
            chapterId = request.chapterId();
        }

        int points = request.points() != null ? request.points() : 10;
        QuestionVersionEntity version = question.addNewVersion(
                request.title(), request.questionText(), request.explanation(),
                questionType, request.difficultyLevel(),
                points, request.xpReward(),
                subjectId, topicId, chapterId,
                ContentScope.PRIVATE);

        contentValidator.applyContent(version, questionType, request.options(), request.correctAnswer());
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

        QuestionType questionType = request.questionType();
        contentValidator.validate(questionType, request.options(), request.correctAnswer());

        Long subjectId;
        Long topicId;
        Long chapterId;

        HierarchyResult hierarchy = hierarchyResolver.resolve(question);
        if (hierarchy != null) {
            subjectId = hierarchy.subjectId();
            topicId = hierarchy.topicId();
            chapterId = hierarchy.chapterId();
        } else {
            subjectId = request.subjectId();
            topicId = request.topicId();
            chapterId = request.chapterId();
        }

        version.applyUpdate(
                request.title(), request.questionText(), request.explanation(),
                questionType, request.difficultyLevel(),
                request.points() != null ? request.points() : 10,
                request.xpReward(),
                subjectId, topicId, chapterId,
                version.getContentScope());

        version.clearOptions();
        questionRepository.flush();
        contentValidator.applyContent(version, questionType, request.options(), request.correctAnswer());
        version.replaceTags(resolveTags(nullToEmpty(request.tagIds())));

        audit.record()
            .updated(question)
            .by(currentUserId, null, null, null)
            .commit();

        return questionMapper.toResponse(question, version);
    }

    @Transactional
    public QuestionResponse changeQuestionActivity(UUID questionId, Long newActivityId) {
        QuestionEntity question = findQuestion(questionId);
        Activity activity = activityRepository.findById(newActivityId)
                .orElseThrow(() -> new BusinessException("Activity not found"));

        question.changeActivity(activity);

        HierarchyResult hierarchy = hierarchyResolver.resolve(activity);
        for (QuestionVersionEntity v : question.getVersions()) {
            v.updateLegacyHierarchy(hierarchy.subjectId(), hierarchy.topicId(), hierarchy.chapterId());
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
        questionRepository.delete(question);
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
}

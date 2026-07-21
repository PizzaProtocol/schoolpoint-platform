package ru.ildar.schoolpoint.assessment.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.assessment.application.dto.BulkOperationResponse;
import ru.ildar.schoolpoint.assessment.application.dto.CreateQuestionRequest;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionResponse;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionVersionResponse;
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
import ru.ildar.schoolpoint.assessment.application.dto.QuestionSearchFilter;
import ru.ildar.schoolpoint.assessment.infrastructure.persistence.QuestionSpecifications;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.common.auth.CurrentUserProvider;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class QuestionBankService {

    private final AssessmentQuestionRepository questionRepository;
    private final TagRepository tagRepository;
    private final CurrentUserProvider currentUserProvider;
    private final EducationActivityRepository activityRepository;
    private final QuestionContentValidator contentValidator;
    private final QuestionMapper questionMapper;
    private final Audit audit;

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
            question.changeActivity(activity);
            var lesson = activity.getLesson();
            var topic = lesson.getTopic();
            var gs = topic.getGradeSubject();
            subjectId = gs.getSubject().getId();
            topicId = topic.getId();
            chapterId = null;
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

    @Transactional(readOnly = true)
    public QuestionResponse getQuestion(UUID id) {
        QuestionEntity question = findQuestion(id);
        QuestionVersionEntity currentVersion = question.getCurrentVersion()
                .orElseThrow(() -> new NotFoundException("Question has no versions"));
        return questionMapper.toResponse(question, currentVersion);
    }

    @Transactional(readOnly = true)
    public QuestionResponse getQuestionVersion(UUID id, int versionNumber) {
        QuestionEntity question = findQuestion(id);
        QuestionVersionEntity version = question.getVersions().stream()
                .filter(v -> v.getVersionNumber() == versionNumber)
                .findFirst()
                .orElseThrow(() -> new NotFoundException("Version not found"));
        return questionMapper.toResponse(question, version);
    }

    @Transactional(readOnly = true)
    public QuestionResponse getQuestionVersionById(UUID questionId, UUID versionId) {
        QuestionEntity question = findQuestion(questionId);
        return questionMapper.toResponse(question, question.getVersionById(versionId));
    }

    @Transactional(readOnly = true)
    public List<QuestionVersionResponse> getVersionHistory(UUID id) {
        QuestionEntity question = findQuestion(id);
        return questionMapper.toVersionResponseList(new ArrayList<>(question.getVersions()));
    }

    @Transactional(readOnly = true)
    public Page<QuestionResponse> searchQuestions(
            Long activityId, Long lessonId,
            Long subjectId, Long topicId, Long chapterId,
            Integer difficultyMin, Integer difficultyMax,
            String type, String status, String search,
            Pageable pageable) {
        QuestionType parsedType = parseOptionalEnum(type, QuestionType.class);
        QuestionStatus parsedStatus = parseOptionalEnum(status, QuestionStatus.class);

        QuestionSearchFilter filter = new QuestionSearchFilter(
                activityId, lessonId, null,
                subjectId, topicId, chapterId,
                null, null, null, null, null,
                parsedType, parsedStatus,
                difficultyMin, difficultyMax, search);
        var spec = QuestionSpecifications.withFilter(filter);

        return questionRepository.findAll(spec, pageable)
                .map(q -> {
                    QuestionVersionEntity v = q.getCurrentVersion()
                            .orElseThrow(() -> new IllegalStateException(
                                    "Question " + q.getId() + " has no versions"));
                    return questionMapper.toResponse(q, v);
                });
    }

    @Transactional
    public QuestionResponse updateQuestionVersion(UUID questionId, UUID versionId, UpdateQuestionRequest request) {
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

        if (question.getActivity() != null) {
            var activity = question.getActivity();
            var lesson = activity.getLesson();
            var topic = lesson.getTopic();
            var gs = topic.getGradeSubject();
            subjectId = gs.getSubject().getId();
            topicId = topic.getId();
            chapterId = null;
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
            .by(currentUserProvider.getCurrentUserId(), null, null, null)
            .commit();

        return questionMapper.toResponse(question, version);
    }

    @Transactional
    public QuestionResponse createNewVersion(UUID questionId) {
        QuestionEntity question = findQuestion(questionId);
        QuestionVersionEntity newVersion = question.createDraftFromCurrent();
        return questionMapper.toResponse(question, newVersion);
    }

    @Transactional
    public QuestionResponse publishVersion(UUID questionId, UUID versionId) {
        QuestionEntity question = findQuestion(questionId);
        QuestionVersionEntity version = question.publishVersion(versionId);
        audit.record()
            .updated(question)
            .by(currentUserProvider.getCurrentUserId(), null, null, null)
            .commit();
        return questionMapper.toResponse(question, version);
    }

    @Transactional
    public QuestionResponse archiveVersion(UUID questionId, UUID versionId) {
        QuestionEntity question = findQuestion(questionId);
        QuestionVersionEntity version = question.archiveVersion(versionId);
        return questionMapper.toResponse(question, version);
    }

    @Transactional
    public QuestionResponse changeQuestionActivity(UUID questionId, Long newActivityId) {
        QuestionEntity question = findQuestion(questionId);
        Activity activity = activityRepository.findById(newActivityId)
                .orElseThrow(() -> new BusinessException("Activity not found"));

        question.changeActivity(activity);

        var lesson = activity.getLesson();
        var topic = lesson.getTopic();
        var gs = topic.getGradeSubject();
        Long newSubjectId = gs.getSubject().getId();
        Long newTopicId = topic.getId();
        for (QuestionVersionEntity v : question.getVersions()) {
            v.updateLegacyHierarchy(newSubjectId, newTopicId, null);
        }

        questionRepository.save(question);
        QuestionVersionEntity currentVersion = question.getCurrentVersion()
                .orElseThrow(() -> new IllegalStateException("Question has no versions"));
        return questionMapper.toResponse(question, currentVersion);
    }

    @Transactional
    public void deleteQuestion(UUID id) {
        QuestionEntity question = findQuestion(id);
        questionRepository.delete(question);
        audit.record()
            .deleted(question)
            .by(currentUserProvider.getCurrentUserId(), null, null, null)
            .commit();
    }

    @Transactional
    public BulkOperationResponse bulkPublish(List<UUID> ids) {
        List<QuestionEntity> questions = findAllByIdOrThrow(ids);
        for (QuestionEntity q : questions) {
            QuestionVersionEntity current = q.getCurrentVersion()
                    .orElseThrow(() -> new IllegalStateException("Question " + q.getId() + " has no versions"));
            q.publishVersion(current.getId());
        }
        return new BulkOperationResponse(ids.size(), ids.size(), 0);
    }

    @Transactional
    public BulkOperationResponse bulkArchive(List<UUID> ids) {
        List<QuestionEntity> questions = findAllByIdOrThrow(ids);
        for (QuestionEntity q : questions) {
            QuestionVersionEntity current = q.getCurrentVersion()
                    .orElseThrow(() -> new IllegalStateException("Question " + q.getId() + " has no versions"));
            q.archiveVersion(current.getId());
        }
        return new BulkOperationResponse(ids.size(), ids.size(), 0);
    }

    @Transactional
    public BulkOperationResponse bulkDelete(List<UUID> ids) {
        findAllByIdOrThrow(ids);
        questionRepository.deleteAllById(ids);
        return new BulkOperationResponse(ids.size(), ids.size(), 0);
    }

    @Transactional
    public void bulkAddTags(List<UUID> questionIds, List<UUID> tagIds) {
        Set<TagEntity> tagsToAdd = resolveTags(tagIds);
        List<QuestionEntity> questions = findAllByIdOrThrow(questionIds);
        for (QuestionEntity q : questions) {
            q.getCurrentVersion().ifPresent(v -> {
                if (v.getStatus() == QuestionStatus.DRAFT) {
                    Set<TagEntity> merged = new HashSet<>(v.getTags());
                    merged.addAll(tagsToAdd);
                    v.replaceTags(merged);
                }
            });
        }
    }

    private QuestionEntity findQuestion(UUID id) {
        return questionRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Question not found"));
    }

    private List<QuestionEntity> findAllByIdOrThrow(List<UUID> ids) {
        List<QuestionEntity> found = questionRepository.findAllById(ids);
        if (found.size() != ids.size()) {
            Set<UUID> foundIds = found.stream().map(QuestionEntity::getId).collect(Collectors.toSet());
            List<UUID> missing = ids.stream().filter(id -> !foundIds.contains(id)).toList();
            throw new NotFoundException("Questions not found: " + missing);
        }
        return found;
    }

    private Set<TagEntity> resolveTags(List<UUID> tagIds) {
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

    private static <T extends Enum<T>> T parseOptionalEnum(String value, Class<T> enumClass) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return Enum.valueOf(enumClass, value.toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new BusinessException("Invalid value for " + enumClass.getSimpleName()
                    + ": '" + value + "'. Allowed values: " + java.util.Arrays.toString(enumClass.getEnumConstants()));
        }
    }
}

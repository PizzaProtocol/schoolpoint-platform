package ru.ildar.schoolpoint.assessment.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.assessment.application.dto.BulkOperationResponse;
import ru.ildar.schoolpoint.assessment.application.dto.CreateQuestionRequest;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionResponse;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionSearchFilter;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionVersionResponse;
import ru.ildar.schoolpoint.assessment.application.dto.UpdateQuestionRequest;

import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class QuestionBankService {

    private final QuestionCommandService commandService;
    private final QuestionQueryService queryService;
    private final QuestionVersionService versionService;
    private final QuestionBulkService bulkService;

    @Transactional
    public QuestionResponse createQuestion(CreateQuestionRequest request) {
        return commandService.createQuestion(request);
    }

    @Transactional(readOnly = true)
    public QuestionResponse getQuestion(UUID id) {
        return queryService.getQuestion(id);
    }

    @Transactional(readOnly = true)
    public QuestionResponse getQuestionVersion(UUID id, int versionNumber) {
        return queryService.getQuestionVersion(id, versionNumber);
    }

    @Transactional(readOnly = true)
    public QuestionResponse getQuestionVersionById(UUID questionId, UUID versionId) {
        return queryService.getQuestionVersionById(questionId, versionId);
    }

    @Transactional(readOnly = true)
    public List<QuestionVersionResponse> getVersionHistory(UUID id) {
        return queryService.getVersionHistory(id);
    }

    @Transactional(readOnly = true)
    public Page<QuestionResponse> searchQuestions(QuestionSearchFilter filter, Pageable pageable) {
        return queryService.searchQuestions(filter, pageable);
    }

    @Transactional(readOnly = true)
    public Page<QuestionResponse> findByExerciseId(Long exerciseId, Pageable pageable) {
        return queryService.findByExerciseId(exerciseId, pageable);
    }

    @Transactional(readOnly = true)
    public List<QuestionResponse> findAllByExerciseId(Long exerciseId) {
        return queryService.findAllByExerciseId(exerciseId);
    }

    @Transactional
    public QuestionResponse updateQuestionVersion(UUID questionId, UUID versionId, UpdateQuestionRequest request) {
        return commandService.updateQuestionVersion(questionId, versionId, request);
    }

    @Transactional
    public QuestionResponse createNewVersion(UUID questionId) {
        return versionService.createNewVersion(questionId);
    }

    @Transactional
    public QuestionResponse publishVersion(UUID questionId, UUID versionId) {
        return versionService.publishVersion(questionId, versionId);
    }

    @Transactional
    public QuestionResponse archiveVersion(UUID questionId, UUID versionId) {
        return versionService.archiveVersion(questionId, versionId);
    }

    @Transactional
    public QuestionResponse changeQuestionExercise(UUID questionId, Long newExerciseId) {
        return commandService.changeQuestionExercise(questionId, newExerciseId);
    }

    @Transactional
    public void deleteQuestion(UUID id) {
        commandService.deleteQuestion(id);
    }

    @Transactional
    public BulkOperationResponse bulkPublish(List<UUID> ids) {
        return bulkService.bulkPublish(ids);
    }

    @Transactional
    public BulkOperationResponse bulkArchive(List<UUID> ids) {
        return bulkService.bulkArchive(ids);
    }

    @Transactional
    public BulkOperationResponse bulkDelete(List<UUID> ids) {
        return bulkService.bulkDelete(ids);
    }

    @Transactional
    public void bulkAddTags(List<UUID> questionIds, List<UUID> tagIds) {
        bulkService.bulkAddTags(questionIds, tagIds);
    }
}

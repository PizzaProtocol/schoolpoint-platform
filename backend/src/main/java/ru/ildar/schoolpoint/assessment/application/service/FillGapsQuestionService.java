package ru.ildar.schoolpoint.assessment.application.service;

import java.util.List;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.assessment.application.dto.CreateQuestionRequest;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionResponse;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionVersionResponse;
import ru.ildar.schoolpoint.assessment.application.dto.StudentInputQuestionResponse;
import ru.ildar.schoolpoint.assessment.application.dto.SubmitInputAnswerRequest;
import ru.ildar.schoolpoint.assessment.application.dto.InputAnswerResult;
import ru.ildar.schoolpoint.assessment.application.dto.UpdateQuestionRequest;
import ru.ildar.schoolpoint.assessment.application.validation.FillGapsDocumentValidator;
import ru.ildar.schoolpoint.assessment.domain.AssessmentQuestionRepository;
import ru.ildar.schoolpoint.assessment.domain.QuestionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionType;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionRepository;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;

/**
 * Orchestration layer for FILL_GAPS question operations.
 *
 * <p>Delegates to existing Question services and persistence infrastructure.
 * Does NOT duplicate Question persistence or lifecycle logic.
 *
 * <p>Responsibilities:
 * <ul>
 *   <li>FILL_GAPS type checking</li>
 *   <li>Fill Gaps structural validation via {@link FillGapsDocumentValidator}</li>
 *   <li>One FILL_GAPS question per Exercise enforcement</li>
 *   <li>Object-level authorization is handled by {@link InputQuestionAnswerService}
 *       via {@link QuestionAuthorizationService} — this class does not duplicate it.</li>
 * </ul>
 */
@Slf4j
@Service
public class FillGapsQuestionService {

    private final QuestionBankService questionBankService;
    private final FillGapsDocumentValidator documentValidator;
    private final AssessmentQuestionRepository questionRepository;
    private final QuestionVersionRepository questionVersionRepository;
    private final InputQuestionAnswerService inputQuestionAnswerService;

    public FillGapsQuestionService(
            QuestionBankService questionBankService,
            FillGapsDocumentValidator documentValidator,
            AssessmentQuestionRepository questionRepository,
            QuestionVersionRepository questionVersionRepository,
            InputQuestionAnswerService inputQuestionAnswerService) {
        this.questionBankService = questionBankService;
        this.documentValidator = documentValidator;
        this.questionRepository = questionRepository;
        this.questionVersionRepository = questionVersionRepository;
        this.inputQuestionAnswerService = inputQuestionAnswerService;
    }

    /**
     * Create a new FILL_GAPS question within an Exercise.
     *
     * @param request must have questionType=FILL_GAPS, content with document structure, and exerciseId
     * @return the created question response
     */
    @Transactional
    public QuestionResponse createFillGapsQuestion(CreateQuestionRequest request) {
        if (request.questionType() != QuestionType.FILL_GAPS) {
            throw new BusinessException(
                    "Expected FILL_GAPS question type, got: " + request.questionType());
        }
        if (request.content() == null) {
            throw new BusinessException("FILL_GAPS question must have content");
        }

        // Validate Fill Gaps document structure
        documentValidator.validate(request.content(), true);

        // Enforce one FILL_GAPS per Exercise
        assertOneFillGapsPerExercise(request.exerciseId(), null);

        log.info("Creating FILL_GAPS question for exercise {}", request.exerciseId());
        return questionBankService.createQuestion(request);
    }

    /**
     * Update the document of an existing FILL_GAPS question version.
     *
     * @param questionId  the question to update
     * @param versionId   the draft version to update
     * @param request     the update request with new content
     * @return the updated question response
     */
    @Transactional
    public QuestionResponse updateFillGapsDocument(
            UUID questionId, UUID versionId, UpdateQuestionRequest request) {
        if (request.questionType() != QuestionType.FILL_GAPS) {
            throw new BusinessException(
                    "Expected FILL_GAPS question type, got: " + request.questionType());
        }
        if (request.content() == null) {
            throw new BusinessException("FILL_GAPS question must have content");
        }

        // Validate the document
        documentValidator.validate(request.content(), true);

        // Verify question is FILL_GAPS type
        QuestionEntity question = questionRepository.findById(questionId)
                .orElseThrow(() -> new NotFoundException("Question not found: " + questionId));
        verifyFillGapsType(question);

        log.info("Updating FILL_GAPS document for question {} version {}", questionId, versionId);
        return questionBankService.updateQuestionVersion(questionId, versionId, request);
    }

    /**
     * Get the full author view of a FILL_GAPS question (with correct answers).
     *
     * @param questionId the question to retrieve
     * @return the question version response with full content
     */
    @Transactional(readOnly = true)
    public QuestionVersionResponse getAuthorDocument(UUID questionId) {
        QuestionEntity question = questionRepository.findById(questionId)
                .orElseThrow(() -> new NotFoundException("Question not found: " + questionId));
        verifyFillGapsType(question);

        QuestionVersionEntity currentVersion = question.getCurrentVersion()
                .orElseThrow(() -> new NotFoundException("Question has no current version"));

        QuestionResponse response = questionBankService.getQuestion(questionId);
        return response.versions().stream()
                .filter(v -> v.id().equals(currentVersion.getId()))
                .findFirst()
                .orElseThrow(() -> new NotFoundException("Current version not found in response"));
    }

    /**
     * Get the student-safe view of a FILL_GAPS question (without correct answers).
     *
     * <p>Authorization is performed by {@link InputQuestionAnswerService#getStudentQuestion(UUID)}
     * via {@link QuestionAuthorizationService#assertCanView(java.util.UUID)}.
     *
     * @param questionId the question to retrieve for student
     * @return the student response with content but no correct answers
     */
    @Transactional(readOnly = true)
    public StudentInputQuestionResponse getStudentDocument(UUID questionId) {
        return inputQuestionAnswerService.getStudentQuestion(questionId);
    }

    /**
     * Submit answers to a FILL_GAPS question.
     *
     * <p>Authorization is performed by {@link InputQuestionAnswerService#submitAnswer(SubmitInputAnswerRequest)}
     * via {@link QuestionAuthorizationService#assertCanSubmit(java.util.UUID)}.
     *
     * @param questionVersionId the published version to answer
     * @param request           the student's answers
     * @return the evaluation result
     */
    @Transactional
    public InputAnswerResult submitAnswers(
            UUID questionVersionId, SubmitInputAnswerRequest request) {
        // Verify the version is FILL_GAPS type via the version repository
        QuestionVersionEntity version = questionVersionRepository.findByIdWithQuestion(questionVersionId)
                .orElseThrow(() -> new NotFoundException("Question version not found: " + questionVersionId));
        verifyFillGapsType(version.getQuestion());

        // Delegate to existing answer infrastructure (handles auth, validation, scoring)
        return inputQuestionAnswerService.submitAnswer(request);
    }

    // ── Internal helpers ─────────────────────────────────────────────────

    private void verifyFillGapsType(QuestionEntity question) {
        QuestionVersionEntity currentVersion = question.getCurrentVersion()
                .orElseThrow(() -> new NotFoundException("Question has no current version"));
        if (currentVersion.getQuestionType() != QuestionType.FILL_GAPS) {
            throw new BusinessException(
                    "Expected FILL_GAPS question, got: " + currentVersion.getQuestionType());
        }
    }

    private void assertOneFillGapsPerExercise(Long exerciseId, UUID excludeQuestionId) {
        List<QuestionEntity> existing = questionRepository.findByExerciseIdAndIsDeletedFalse(exerciseId);
        long fillGapsCount = existing.stream()
                .filter(q -> {
                    QuestionVersionEntity cv = q.getCurrentVersion().orElse(null);
                    return cv != null && cv.getQuestionType() == QuestionType.FILL_GAPS;
                })
                .filter(q -> excludeQuestionId == null || !q.getId().equals(excludeQuestionId))
                .count();
        if (fillGapsCount > 0) {
            throw new BusinessException(
                    "Exercise already contains a FILL_GAPS question. "
                            + "Only one FILL_GAPS question is allowed per exercise.");
        }
    }
}

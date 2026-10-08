package ru.ildar.schoolpoint.question.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.assessment.domain.QuestionType;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.question.dto.CreateOptionRequest;
import ru.ildar.schoolpoint.question.dto.CreateQuestionRequest;
import ru.ildar.schoolpoint.question.dto.QuestionAdminResponse;
import ru.ildar.schoolpoint.question.dto.UpdateQuestionRequest;
import ru.ildar.schoolpoint.question.entity.QuestionEntity;
import ru.ildar.schoolpoint.question.repository.QuestionRepository;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;
import ru.ildar.schoolpoint.subjects.repository.SubjectRepository;

import java.util.List;

@Service
@RequiredArgsConstructor
public class AdminQuestionService {

    private final QuestionRepository questionRepository;
    private final SubjectRepository subjectRepository;
    private final Audit audit;

    @Transactional
    public QuestionAdminResponse create(CreateQuestionRequest request) {
        SubjectEntity subject = subjectRepository.findById(request.subjectId())
                .orElseThrow(() -> new BusinessException("Subject not found"));

        validateContent(request.questionType(), request.options(), request.correctAnswer());

        QuestionEntity question = new QuestionEntity();
        question.setQuestion(request.question());
        question.setQuestionType(request.questionType().name());
        question.setPoints(request.points());
        question.setFlowType(request.flowType());
        question.setActive(request.active());
        question.setSubject(subject);
        question.setDifficulty(request.difficulty());
        question.setCorrectAnswer(resolveCorrectAnswer(request.questionType(), request.options(), request.correctAnswer()));

        QuestionEntity saved = questionRepository.save(question);
        audit.record()
            .custom(AuditEventType.QUESTION_CREATED, "QUESTION", String.valueOf(saved.getId()), saved.getQuestion(),
                    ContentDetails.created("QUESTION", String.valueOf(saved.getId()), saved.getQuestion()))
            .commit();
        return toAdminResponse(saved);
    }

    @Transactional
    public QuestionAdminResponse update(Long id, UpdateQuestionRequest request) {
        QuestionEntity question = questionRepository.findById(id)
                .orElseThrow(() -> new BusinessException("Question not found"));

        SubjectEntity subject = subjectRepository.findById(request.subjectId())
                .orElseThrow(() -> new BusinessException("Subject not found"));

        validateContent(request.questionType(), request.options(), request.correctAnswer());

        question.setQuestion(request.question());
        question.setQuestionType(request.questionType().name());
        question.setPoints(request.points());
        question.setFlowType(request.flowType());
        question.setActive(request.active());
        question.setSubject(subject);
        question.setDifficulty(request.difficulty());
        question.setCorrectAnswer(resolveCorrectAnswer(request.questionType(), request.options(), request.correctAnswer()));

        QuestionEntity saved = questionRepository.save(question);
        audit.record()
            .custom(AuditEventType.QUESTION_UPDATED, "QUESTION", String.valueOf(saved.getId()), saved.getQuestion(),
                    ContentDetails.updated("QUESTION", String.valueOf(saved.getId()), saved.getQuestion()))
            .commit();
        return toAdminResponse(saved);
    }

    @Transactional
    public void deactivate(Long id) {
        QuestionEntity question = questionRepository.findById(id)
                .orElseThrow(() -> new BusinessException("Question not found"));
        question.setActive(false);
        questionRepository.save(question);
        audit.record()
            .custom(AuditEventType.QUESTION_UPDATED, "QUESTION", String.valueOf(id), question.getQuestion(),
                    ContentDetails.updated("QUESTION", String.valueOf(id), question.getQuestion()))
            .commit();
    }

    @Transactional(readOnly = true)
    public QuestionAdminResponse getById(Long id) {
        QuestionEntity question = questionRepository.findById(id)
                .orElseThrow(() -> new BusinessException("Question not found"));
        return toAdminResponse(question);
    }

    @Transactional(readOnly = true)
    public Page<QuestionAdminResponse> getAll(Pageable pageable) {
        return questionRepository.findAll(pageable)
                .map(this::toAdminResponse);
    }

    private QuestionAdminResponse toAdminResponse(QuestionEntity question) {
        return new QuestionAdminResponse(
                question.getId(),
                question.getSubject().getId(),
                question.getSubject().getName(),
                question.getQuestion(),
                question.getQuestionType(),
                question.getCorrectAnswer(),
                question.getPoints(),
                question.isActive(),
                question.getDifficulty(),
                question.getFlowType()
        );
    }

    private static void validateContent(QuestionType type, List<CreateOptionRequest> options, String correctAnswer) {
        switch (type) {
            case SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE -> {
                if (correctAnswer != null) {
                    throw new BusinessException(
                            type + " question must not have correctAnswer. Use options instead.");
                }
                if (options == null || options.isEmpty()) {
                    throw new BusinessException(
                            type + " question must have at least 1 option");
                }
            }
            case SHORT_TEXT, NUMBER -> {
                if (options != null && !options.isEmpty()) {
                    throw new BusinessException(
                            type + " question must not have options. Use correctAnswer instead.");
                }
                if (correctAnswer == null || correctAnswer.isBlank()) {
                    throw new BusinessException(
                            type + " question must have a correctAnswer");
                }
                return;
            }
            case MATCHING, ORDERING ->
                throw new BusinessException(type + " questions are not supported yet");
            case EXPRESSION, FILL_IN_BLANKS -> {
                if (options != null && !options.isEmpty()) {
                    throw new BusinessException(
                            type + " question must not have options. Use correctAnswer instead.");
                }
                if (correctAnswer == null || correctAnswer.isBlank()) {
                    throw new BusinessException(
                            type + " question must have a correctAnswer");
                }
                return;
            }
            case INPUT, FILL_GAPS, SENTENCE_BUILDER, INTERACTIVE_PDF, INTERACTIVE_IMAGE ->
                throw new BusinessException(
                        type + " questions are not supported via legacy /api/admin/questions. "
                                + "Use /api/v1/questions (assessment) with structured content (contentJson).");
        }

        long correctCount = options.stream().filter(CreateOptionRequest::correct).count();

        switch (type) {
            case SINGLE_CHOICE -> {
                if (options.size() < 2) {
                    throw new BusinessException(
                            "SINGLE_CHOICE question must have at least 2 options, but got " + options.size());
                }
                if (correctCount != 1) {
                    throw new BusinessException(
                            "SINGLE_CHOICE question must have exactly 1 correct answer, but got " + correctCount);
                }
            }
            case MULTIPLE_CHOICE -> {
                if (options.size() < 2) {
                    throw new BusinessException(
                            "MULTIPLE_CHOICE question must have at least 2 options, but got " + options.size());
                }
                if (correctCount < 1) {
                    throw new BusinessException(
                            "MULTIPLE_CHOICE question must have at least 1 correct answer, but got " + correctCount);
                }
            }
            case TRUE_FALSE -> {
                if (options.size() != 2) {
                    throw new BusinessException(
                            "TRUE_FALSE question must have exactly 2 options, but got " + options.size());
                }
                if (correctCount != 1) {
                    throw new BusinessException(
                            "TRUE_FALSE question must have exactly 1 correct answer, but got " + correctCount);
                }
            }
            default -> { }
        }
    }

    private static String resolveCorrectAnswer(
            QuestionType type, List<CreateOptionRequest> options, String correctAnswer) {
        return switch (type) {
            case SHORT_TEXT, NUMBER -> correctAnswer != null ? correctAnswer : "";
            case SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE -> {
                if (options == null || options.isEmpty()) yield "";
                yield options.stream()
                        .filter(CreateOptionRequest::correct)
                        .map(CreateOptionRequest::text)
                        .findFirst()
                        .orElse("");
            }
            case MATCHING, ORDERING -> "";
            case EXPRESSION, FILL_IN_BLANKS -> correctAnswer != null ? correctAnswer : "";
            case INPUT, FILL_GAPS, INTERACTIVE_PDF, INTERACTIVE_IMAGE, SENTENCE_BUILDER -> "";
        };
    }
}

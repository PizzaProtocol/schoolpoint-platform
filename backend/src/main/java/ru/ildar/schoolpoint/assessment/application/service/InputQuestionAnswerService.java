package ru.ildar.schoolpoint.assessment.application.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.assessment.application.dto.InputAnswerResult;
import ru.ildar.schoolpoint.assessment.application.dto.StudentInputDefinition;
import ru.ildar.schoolpoint.assessment.application.dto.StudentInputQuestionResponse;
import ru.ildar.schoolpoint.assessment.application.dto.SubmitInputAnswerRequest;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputDefinition;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputQuestionContent;
import ru.ildar.schoolpoint.assessment.application.validation.input.InputAnswerValidator;
import ru.ildar.schoolpoint.assessment.domain.AssessmentQuestionRepository;
import ru.ildar.schoolpoint.assessment.domain.InputType;
import ru.ildar.schoolpoint.assessment.domain.QuestionAttemptEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionAttemptRepository;
import ru.ildar.schoolpoint.assessment.domain.QuestionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionStatus;
import ru.ildar.schoolpoint.assessment.domain.QuestionType;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionRepository;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;

/**
 * Student-поток INPUT-вопросов: выдача вопроса и проверка ответа.
 *
 * <p>Правила:
 * <ul>
 *   <li>Отвечать можно только на PUBLISHED версию; студент отвечает на ту версию,
 *       которая ему выдана (questionVersionId).</li>
 *   <li>Ключи запроса должны точно совпадать с id полей вопроса (лишний/пропущенный → 400).</li>
 *   <li>Каждое поле проверяется независимо своим {@link InputAnswerValidator}.</li>
 *   <li>Баллы: {@code round(points * correctInputs / totalInputs)}.</li>
 *   <li>Попытка сохраняется с полным снапшотом evaluation contract (контент + правильные
 *       ответы + параметры проверки), поэтому публикация новой версии не меняет
 *       результат старых попыток.</li>
 * </ul>
 */
@Slf4j
@Service
public class InputQuestionAnswerService {

    private final AssessmentQuestionRepository questionRepository;
    private final QuestionVersionRepository questionVersionRepository;
    private final QuestionAttemptRepository attemptRepository;
    private final ObjectMapper objectMapper;
    private final Map<InputType, InputAnswerValidator> validatorsByType;

    public InputQuestionAnswerService(AssessmentQuestionRepository questionRepository,
                                      QuestionVersionRepository questionVersionRepository,
                                      QuestionAttemptRepository attemptRepository,
                                      ObjectMapper objectMapper,
                                      List<InputAnswerValidator> answerValidators) {
        this.questionRepository = questionRepository;
        this.questionVersionRepository = questionVersionRepository;
        this.attemptRepository = attemptRepository;
        this.objectMapper = objectMapper;
        this.validatorsByType = answerValidators.stream()
                .collect(Collectors.toUnmodifiableMap(
                        InputAnswerValidator::supportedType, Function.identity()));
    }

    @Transactional(readOnly = true)
    public StudentInputQuestionResponse getStudentQuestion(UUID questionId) {
        QuestionEntity question = questionRepository.findById(questionId)
                .orElseThrow(() -> new NotFoundException("Question not found"));
        if (question.isDeleted()) {
            throw new NotFoundException("Question not found");
        }

        QuestionVersionEntity published = question.getPublishedVersion()
                .orElseThrow(() -> new NotFoundException("Question has no published version"));
        if (published.getQuestionType() != QuestionType.INPUT) {
            throw new BusinessException("Only INPUT questions can be viewed through this endpoint");
        }

        InputQuestionContent content = parseContent(published);
        return new StudentInputQuestionResponse(
                published.getId(),
                published.getQuestionText(),
                content.content(),
                content.inputs().stream()
                        .map(d -> new StudentInputDefinition(d.id(), d.inputType()))
                        .toList(),
                published.getPoints()
        );
    }

    @Transactional
    public InputAnswerResult submitAnswer(Long studentId, SubmitInputAnswerRequest request) {
        QuestionVersionEntity version = questionVersionRepository.findById(request.questionVersionId())
                .orElseThrow(() -> new NotFoundException("Question version not found"));

        if (version.getStatus() != QuestionStatus.PUBLISHED) {
            throw new ConflictException(
                    "Only PUBLISHED question versions can be answered, but status is " + version.getStatus(),
                    "VERSION_NOT_PUBLISHED");
        }
        if (version.getQuestionType() != QuestionType.INPUT) {
            throw new BusinessException("Only INPUT questions can be answered through this endpoint");
        }

        InputQuestionContent content = parseContent(version);

        Map<String, Boolean> inputResults = checkAnswers(content, request.answers());

        int totalInputs = content.inputs().size();
        int correctCount = (int) inputResults.values().stream().filter(Boolean::booleanValue).count();
        boolean allCorrect = correctCount == totalInputs;
        int earnedPoints = score(version.getPoints(), correctCount, totalInputs);

        QuestionAttemptEntity attempt = new QuestionAttemptEntity(
                studentId,
                version.getId(),
                writeJson(request.answers()),
                version.getContentJson(),
                allCorrect,
                earnedPoints
        );
        attemptRepository.save(attempt);

        log.info("Student {} answered INPUT question version {}: {}/{} correct, {} points",
                studentId, version.getId(), correctCount, totalInputs, earnedPoints);

        return new InputAnswerResult(
                version.getId(),
                inputResults,
                allCorrect,
                earnedPoints,
                version.getPoints()
        );
    }

    private Map<String, Boolean> checkAnswers(InputQuestionContent content, Map<String, String> answers) {
        Set<String> expectedIds = content.inputs().stream()
                .map(InputDefinition::id)
                .collect(Collectors.toSet());
        Set<String> submittedIds = answers.keySet();

        if (!expectedIds.equals(submittedIds)) {
            throw new BusinessException(
                    "Submitted input ids must exactly match question input ids. "
                            + "Expected: " + expectedIds + ", submitted: " + submittedIds);
        }

        Map<String, Boolean> results = new LinkedHashMap<>();
        for (InputDefinition definition : content.inputs()) {
            InputAnswerValidator validator = validatorsByType.get(definition.inputType());
            if (validator == null) {
                throw new IllegalStateException(
                        "No validator registered for input type " + definition.inputType());
            }
            results.put(definition.id(), validator.isCorrect(definition, answers.get(definition.id())));
        }
        return results;
    }

    private InputQuestionContent parseContent(QuestionVersionEntity version) {
        if (version.getContentJson() == null || version.getContentJson().isBlank()) {
            throw new IllegalStateException("INPUT question version has no content_json: " + version.getId());
        }
        try {
            return objectMapper.readValue(version.getContentJson(), InputQuestionContent.class);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(
                    "Cannot parse content_json of question version " + version.getId(), e);
        }
    }

    private String writeJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot serialize answer payload", e);
        }
    }

    /**
     * Начисление баллов: {@code round(points * correctInputs / totalInputs)}.
     */
    static int score(int points, int correctCount, int totalInputs) {
        if (points <= 0 || totalInputs <= 0) {
            return 0;
        }
        return (int) Math.round((double) points * correctCount / totalInputs);
    }
}
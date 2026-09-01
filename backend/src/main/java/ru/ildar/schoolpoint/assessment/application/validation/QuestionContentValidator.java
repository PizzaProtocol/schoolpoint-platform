package ru.ildar.schoolpoint.assessment.application.validation;

import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.assessment.application.dto.CreateOptionRequest;
import ru.ildar.schoolpoint.assessment.application.dto.UpdateOptionRequest;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputQuestionContent;
import ru.ildar.schoolpoint.assessment.domain.QuestionOptionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionType;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionEntity;
import ru.ildar.schoolpoint.common.exception.BusinessException;

import java.util.List;

/**
 * Validates question content consistency based on question type.
 *
 * <p>Business rules:
 * <ul>
 *   <li>SINGLE_CHOICE — options required, ≥2, exactly 1 correct, correctAnswer forbidden</li>
 *   <li>MULTIPLE_CHOICE — options required, ≥2, at least 1 correct, correctAnswer forbidden</li>
 *   <li>TRUE_FALSE — options required, exactly 2, exactly 1 correct, correctAnswer forbidden</li>
 *   <li>SHORT_TEXT — correctAnswer required, options forbidden</li>
 *   <li>NUMBER — correctAnswer required, options forbidden</li>
 *   <li>INPUT — content required, options and correctAnswer forbidden; структура контента
 *       проверяется единственным источником правил — {@link InputContentValidator}</li>
 *   <li>MATCHING/ORDERING — not supported</li>
 * </ul>
 */
@Component
@RequiredArgsConstructor
public class QuestionContentValidator {

    private static final Logger log = LoggerFactory.getLogger(QuestionContentValidator.class);

    private final InputContentValidator inputContentValidator;

    public void validate(QuestionType type, List<?> options, String correctAnswer,
                         InputQuestionContent content) {
        validate(type, options, correctAnswer, content, false);
    }

    public void validate(QuestionType type, List<?> options, String correctAnswer,
                         InputQuestionContent content, boolean isDraft) {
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
            case INPUT -> {
                log.info("[TaskEditor][Validator] INPUT validation: options.size={} correctAnswer.present={} content.present={} isDraft={}",
                        options != null ? options.size() : 0,
                        correctAnswer != null,
                        content != null,
                        isDraft);
                if (options != null && !options.isEmpty()) {
                    throw new BusinessException(
                            "INPUT question must not have options. Use content instead.");
                }
                if (correctAnswer != null) {
                    throw new BusinessException(
                            "INPUT question must not have correctAnswer. Use content instead.");
                }
                inputContentValidator.validate(content, isDraft);
                log.info("[TaskEditor][Validator] INPUT validation PASSED");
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
        }

        if (options == null) {
            throw new BusinessException(type + " question must have options");
        }

        long correctCount = options.stream()
                .filter(opt -> {
                    if (opt instanceof CreateOptionRequest create) return create.correct();
                    if (opt instanceof UpdateOptionRequest update) return update.correct();
                    if (opt instanceof QuestionOptionEntity entity) return entity.isCorrect();
                    return false;
                })
                .count();

        switch (type) {
            case SINGLE_CHOICE -> {
                if (options.size() < 2) {
                    throw new BusinessException(
                            type + " question must have at least 2 options, but got " + options.size());
                }
                if (correctCount != 1) {
                    throw new BusinessException(
                            type + " question must have exactly 1 correct answer, but got " + correctCount);
                }
            }
            case MULTIPLE_CHOICE -> {
                if (options.size() < 2) {
                    throw new BusinessException(
                            type + " question must have at least 2 options, but got " + options.size());
                }
                if (correctCount < 1) {
                    throw new BusinessException(
                            type + " question must have at least 1 correct answer, but got " + correctCount);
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

    public void applyContent(QuestionVersionEntity version, QuestionType type,
                              List<?> options, String correctAnswer) {
        switch (type) {
            case SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE -> {
                for (Object opt : options) {
                    if (opt instanceof CreateOptionRequest create) {
                        version.addOption(create.text(), create.correct(), create.orderNumber());
                    } else if (opt instanceof UpdateOptionRequest update) {
                        version.addOption(update.text(), update.correct(), update.orderNumber());
                    }
                }
            }
            case SHORT_TEXT, NUMBER -> {
                version.addOption(correctAnswer, true, 1);
            }
            case INPUT -> {
                // контент INPUT хранится в content_json, options не создаются
            }
            default -> { }
        }
    }
}

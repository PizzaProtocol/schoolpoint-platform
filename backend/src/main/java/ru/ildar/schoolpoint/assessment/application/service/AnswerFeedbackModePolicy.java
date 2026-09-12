package ru.ildar.schoolpoint.assessment.application.service;

import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.assessment.application.dto.InputAnswerResult;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputDefinition;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputQuestionContent;
import ru.ildar.schoolpoint.assessment.domain.AnswerFeedbackMode;
import ru.ildar.schoolpoint.assessment.domain.EvaluationMode;
import ru.ildar.schoolpoint.assessment.domain.InputEvaluationStatus;
import ru.ildar.schoolpoint.assessment.domain.QuestionEvaluationStatus;

/**
 * Applies feedback visibility policy to the evaluation result.
 *
 * <p>Сервер всегда выполняет проверку и сохраняет реальный результат в {@code QuestionAttemptEntity}.
 * Эта политика определяет, какую часть результата разрешено вернуть ученику в HTTP-ответе.
 *
 * <p>Правила:
 * <ul>
 *   <li>{@code IMMEDIATE} — ученик видит результат сразу (pass-through).</li>
 *   <li>{@code CREATOR_ONLY} — ученик не видит результат; все статусы маскируются в HIDDEN.</li>
 *   <li>{@code AFTER_COMPLETION} — результат скрыт до завершения задания (так же как CREATOR_ONLY
 *       до появления механизма completion).</li>
 * </ul>
 *
 * <p>Важно: {@code NOT_EVALUATED} (от {@code NO_EVALUATION}) никогда не маскируется в HIDDEN.
 * Это разные понятия: HIDDEN = оценка есть, но скрыта; NOT_EVALUATED = оценка не проводилась.
 */
@Component
public class AnswerFeedbackModePolicy {

    /**
     * Applies feedback masking to the real evaluation result.
     *
     * @param realResult the real evaluation result (always computed and saved)
     * @param mode       the feedback mode configured on the question version
     * @return masked result safe for student response
     */
    public InputAnswerResult applyPolicy(InputAnswerResult realResult, AnswerFeedbackMode mode) {
        if (mode == AnswerFeedbackMode.IMMEDIATE) {
            return realResult;
        }

        // CREATOR_ONLY and AFTER_COMPLETION: mask all feedback
        Map<String, InputEvaluationStatus> maskedStatuses = maskStatuses(
                realResult.inputStatuses(), mode);

        QuestionEvaluationStatus maskedStatus = maskEvaluationStatus(
                realResult.evaluationStatus(), mode);

        return new InputAnswerResult(
                realResult.questionVersionId(),
                maskedStatus,
                maskedStatuses,
                null, // correct hidden
                null, // earnedPoints hidden
                realResult.maxPoints()
        );
    }

    /**
     * Masks per-input statuses according to the feedback mode.
     *
     * <p>NOT_EVALUATED stays NOT_EVALUATED (evaluation didn't happen).
     * CORRECT/INCORRECT → HIDDEN for CREATOR_ONLY/AFTER_COMPLETION.
     */
    private Map<String, InputEvaluationStatus> maskStatuses(
            Map<String, InputEvaluationStatus> raw,
            AnswerFeedbackMode mode) {
        return raw.entrySet().stream()
                .collect(Collectors.toMap(
                        Map.Entry::getKey,
                        e -> {
                            InputEvaluationStatus status = e.getValue();
                            if (status == InputEvaluationStatus.NOT_EVALUATED) {
                                return InputEvaluationStatus.NOT_EVALUATED;
                            }
                            if (mode == AnswerFeedbackMode.IMMEDIATE) {
                                return status;
                            }
                            // CREATOR_ONLY / AFTER_COMPLETION → HIDDEN
                            return InputEvaluationStatus.HIDDEN;
                        }));
    }

    /**
     * Masks aggregate evaluation status.
     * For CREATOR_ONLY/AFTER_COMPLETION, returns PENDING (result exists but is not revealed).
     */
    private QuestionEvaluationStatus maskEvaluationStatus(
            QuestionEvaluationStatus real,
            AnswerFeedbackMode mode) {
        if (mode == AnswerFeedbackMode.IMMEDIATE) {
            return real;
        }
        if (real == QuestionEvaluationStatus.NOT_EVALUATED) {
            return QuestionEvaluationStatus.NOT_EVALUATED;
        }
        // For CREATOR_ONLY/AFTER_COMPLETION: hide the result
        return QuestionEvaluationStatus.PENDING;
    }
}

package ru.ildar.schoolpoint.assessment.application.service;

import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.assessment.application.dto.InputAnswerResult;
import ru.ildar.schoolpoint.assessment.domain.AnswerFeedbackMode;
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
 *   <li>{@code IMMEDIATE} — вердикт виден сразу (pass-through).</li>
 *   <li>{@code AFTER_COMPLETION} — вердикт скрыт до подтверждённого завершения всей
 *       назначенной работы; после завершения раскрывается вместе с авторской
 *       обратной связью.</li>
 *   <li>{@code CREATOR_ONLY} — ученик не видит результат никогда; все статусы
 *       маскируются в HIDDEN.</li>
 * </ul>
 *
 * <p>Авторская обратная связь (объяснение) раскрывается ученику только после
 * подтверждённого завершения работы и только когда режим не {@code CREATOR_ONLY}.
 * Это серверный источник истины: клиент не может раскрыть уровень 2, изменив
 * локальное состояние.
 *
 * <p>Важно: {@code NOT_EVALUATED} (от {@code NO_EVALUATION}) никогда не маскируется в HIDDEN.
 * Это разные понятия: HIDDEN = оценка есть, но скрыта; NOT_EVALUATED = оценка не проводилась.
 */
@Component
public class AnswerFeedbackModePolicy {

    /**
     * Applies feedback masking to the real evaluation result.
     *
     * @param realResult          the real evaluation result (always computed and saved)
     * @param mode                the feedback mode configured on the question version
     * @param assignmentCompleted confirmed completion of the whole assigned work
     * @return masked result safe for student response
     */
    public InputAnswerResult applyPolicy(
            InputAnswerResult realResult, AnswerFeedbackMode mode, boolean assignmentCompleted) {

        boolean revealVerdict = mode == AnswerFeedbackMode.IMMEDIATE
                || (mode == AnswerFeedbackMode.AFTER_COMPLETION && assignmentCompleted);

        // Level 2 — the author's feedback — opens only after the confirmed completion
        // of the whole assignment and never in CREATOR_ONLY mode.
        String disclosedExplanation = discloseExplanation(
                realResult.explanation(), mode, assignmentCompleted);

        if (revealVerdict) {
            return new InputAnswerResult(
                    realResult.questionVersionId(),
                    realResult.evaluationStatus(),
                    realResult.inputStatuses(),
                    realResult.correct(),
                    realResult.earnedPoints(),
                    realResult.maxPoints(),
                    assignmentCompleted,
                    disclosedExplanation,
                    realResult.publicErrorCode()
            );
        }

        // CREATOR_ONLY and not-yet-completed AFTER_COMPLETION: mask all feedback
        Map<String, InputEvaluationStatus> maskedStatuses = maskStatuses(realResult.inputStatuses());

        QuestionEvaluationStatus maskedStatus = maskEvaluationStatus(realResult.evaluationStatus());

        return new InputAnswerResult(
                realResult.questionVersionId(),
                maskedStatus,
                maskedStatuses,
                null, // correct hidden
                null, // earnedPoints hidden
                realResult.maxPoints(),
                assignmentCompleted,
                disclosedExplanation,
                realResult.publicErrorCode()
        );
    }

    /**
     * Decides whether the author's explanation (level 2 of the feedback) may be
     * disclosed to the student.
     *
     * <p>The rule is the same for every student-facing response: the explanation is
     * disclosed only after the confirmed completion of the whole assigned work and
     * never in {@code CREATOR_ONLY} mode.
     *
     * @param explanation         the authored explanation (may be null)
     * @param mode                the feedback mode configured on the question version
     * @param assignmentCompleted confirmed completion of the whole assigned work
     * @return the explanation to send to the student, or {@code null}
     */
    public String discloseExplanation(
            String explanation, AnswerFeedbackMode mode, boolean assignmentCompleted) {
        if (explanation == null || explanation.isBlank()) {
            return null;
        }
        if (mode == AnswerFeedbackMode.CREATOR_ONLY) {
            return null;
        }
        return assignmentCompleted ? explanation : null;
    }

    /**
     * Masks per-input statuses.
     *
     * <p>NOT_EVALUATED stays NOT_EVALUATED (evaluation didn't happen).
     * CORRECT/INCORRECT → HIDDEN while the verdict is not revealed.
     */
    private Map<String, InputEvaluationStatus> maskStatuses(
            Map<String, InputEvaluationStatus> raw) {
        return raw.entrySet().stream()
                .collect(Collectors.toMap(
                        Map.Entry::getKey,
                        e -> {
                            InputEvaluationStatus status = e.getValue();
                            if (status == InputEvaluationStatus.NOT_EVALUATED) {
                                return InputEvaluationStatus.NOT_EVALUATED;
                            }
                            return InputEvaluationStatus.HIDDEN;
                        }));
    }

    /**
     * Masks aggregate evaluation status.
     * While the verdict is not revealed the status is PENDING (the result exists but is not shown).
     */
    private QuestionEvaluationStatus maskEvaluationStatus(QuestionEvaluationStatus real) {
        if (real == QuestionEvaluationStatus.NOT_EVALUATED) {
            return QuestionEvaluationStatus.NOT_EVALUATED;
        }
        return QuestionEvaluationStatus.PENDING;
    }
}

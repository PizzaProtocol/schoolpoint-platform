package ru.ildar.schoolpoint.assessment.application.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.assessment.application.dto.InputAnswerResult;
import ru.ildar.schoolpoint.assessment.domain.AnswerFeedbackMode;
import ru.ildar.schoolpoint.assessment.domain.InputEvaluationStatus;
import ru.ildar.schoolpoint.assessment.domain.QuestionEvaluationStatus;

@DisplayName("AnswerFeedbackModePolicy")
class AnswerFeedbackModePolicyTest {

    private static final String EXPLANATION = "10 + 2 = 12";

    private AnswerFeedbackModePolicy policy;

    @BeforeEach
    void setUp() {
        policy = new AnswerFeedbackModePolicy();
    }

    private InputAnswerResult buildResult(
            QuestionEvaluationStatus evalStatus,
            Map<String, InputEvaluationStatus> inputStatuses,
            Boolean correct,
            Integer earnedPoints) {
        return buildResult(evalStatus, inputStatuses, correct, earnedPoints, EXPLANATION);
    }

    private InputAnswerResult buildResult(
            QuestionEvaluationStatus evalStatus,
            Map<String, InputEvaluationStatus> inputStatuses,
            Boolean correct,
            Integer earnedPoints,
            String explanation) {
        return new InputAnswerResult(
                UUID.randomUUID(),
                evalStatus,
                inputStatuses,
                correct,
                earnedPoints,
                10,
                false,
                explanation
        );
    }

    @Test
    @DisplayName("IMMEDIATE mode — the verdict passes through unchanged")
    void immediateMode_passesThrough() {
        InputAnswerResult real = buildResult(
                QuestionEvaluationStatus.EVALUATED,
                Map.of("inp-1", InputEvaluationStatus.CORRECT, "inp-2", InputEvaluationStatus.INCORRECT),
                true,
                8
        );

        InputAnswerResult result = policy.applyPolicy(real, AnswerFeedbackMode.IMMEDIATE, false);

        assertThat(result.questionVersionId()).isEqualTo(real.questionVersionId());
        assertThat(result.evaluationStatus()).isEqualTo(real.evaluationStatus());
        assertThat(result.inputStatuses()).isEqualTo(real.inputStatuses());
        assertThat(result.correct()).isTrue();
        assertThat(result.earnedPoints()).isEqualTo(8);
        assertThat(result.maxPoints()).isEqualTo(10);
        // The author's feedback is level 2 — it stays closed until the whole work is done.
        assertThat(result.explanation()).isNull();
    }

    @Test
    @DisplayName("CREATOR_ONLY — masks correct, earnedPoints, inputStatuses")
    void creatorOnly_masksAll() {
        InputAnswerResult real = buildResult(
                QuestionEvaluationStatus.EVALUATED,
                Map.of("inp-1", InputEvaluationStatus.CORRECT, "inp-2", InputEvaluationStatus.INCORRECT),
                true,
                8
        );

        InputAnswerResult result = policy.applyPolicy(real, AnswerFeedbackMode.CREATOR_ONLY, false);

        assertThat(result.correct()).isNull();
        assertThat(result.earnedPoints()).isNull();
        assertThat(result.evaluationStatus()).isEqualTo(QuestionEvaluationStatus.PENDING);
        assertThat(result.inputStatuses()).containsEntry("inp-1", InputEvaluationStatus.HIDDEN);
        assertThat(result.inputStatuses()).containsEntry("inp-2", InputEvaluationStatus.HIDDEN);
        assertThat(result.maxPoints()).isEqualTo(10);
        assertThat(result.questionVersionId()).isNotNull();
    }

    @Test
    @DisplayName("AFTER_COMPLETION — masks the verdict while the work is not completed")
    void afterCompletion_notCompleted_masksAll() {
        InputAnswerResult real = buildResult(
                QuestionEvaluationStatus.EVALUATED,
                Map.of("inp-1", InputEvaluationStatus.CORRECT),
                true,
                5
        );

        InputAnswerResult result = policy.applyPolicy(real, AnswerFeedbackMode.AFTER_COMPLETION, false);

        assertThat(result.correct()).isNull();
        assertThat(result.earnedPoints()).isNull();
        assertThat(result.evaluationStatus()).isEqualTo(QuestionEvaluationStatus.PENDING);
        assertThat(result.inputStatuses()).containsEntry("inp-1", InputEvaluationStatus.HIDDEN);
        assertThat(result.explanation()).isNull();
    }

    @Test
    @DisplayName("AFTER_COMPLETION — reveals the verdict and the author's feedback after completion")
    void afterCompletion_completed_revealsVerdict() {
        InputAnswerResult real = buildResult(
                QuestionEvaluationStatus.EVALUATED,
                Map.of("inp-1", InputEvaluationStatus.CORRECT),
                true,
                5
        );

        InputAnswerResult result = policy.applyPolicy(real, AnswerFeedbackMode.AFTER_COMPLETION, true);

        assertThat(result.correct()).isTrue();
        assertThat(result.earnedPoints()).isEqualTo(5);
        assertThat(result.evaluationStatus()).isEqualTo(QuestionEvaluationStatus.EVALUATED);
        assertThat(result.inputStatuses()).containsEntry("inp-1", InputEvaluationStatus.CORRECT);
        assertThat(result.explanation()).isEqualTo(EXPLANATION);
        assertThat(result.assignmentCompleted()).isTrue();
    }

    @Test
    @DisplayName("CREATOR_ONLY — stays masked even after the confirmed completion")
    void creatorOnly_completed_staysMasked() {
        InputAnswerResult real = buildResult(
                QuestionEvaluationStatus.EVALUATED,
                Map.of("inp-1", InputEvaluationStatus.CORRECT),
                true,
                5
        );

        InputAnswerResult result = policy.applyPolicy(real, AnswerFeedbackMode.CREATOR_ONLY, true);

        assertThat(result.correct()).isNull();
        assertThat(result.earnedPoints()).isNull();
        assertThat(result.evaluationStatus()).isEqualTo(QuestionEvaluationStatus.PENDING);
        assertThat(result.inputStatuses()).containsEntry("inp-1", InputEvaluationStatus.HIDDEN);
        assertThat(result.explanation()).isNull();
    }

    @Test
    @DisplayName("IMMEDIATE — the verdict is revealed immediately, the author's feedback only after completion")
    void immediate_explanationOnlyAfterCompletion() {
        InputAnswerResult real = buildResult(
                QuestionEvaluationStatus.EVALUATED,
                Map.of("inp-1", InputEvaluationStatus.CORRECT),
                true,
                5
        );

        InputAnswerResult beforeCompletion = policy.applyPolicy(real, AnswerFeedbackMode.IMMEDIATE, false);
        assertThat(beforeCompletion.evaluationStatus()).isEqualTo(QuestionEvaluationStatus.EVALUATED);
        assertThat(beforeCompletion.correct()).isTrue();
        assertThat(beforeCompletion.explanation()).isNull();

        InputAnswerResult afterCompletion = policy.applyPolicy(real, AnswerFeedbackMode.IMMEDIATE, true);
        assertThat(afterCompletion.explanation()).isEqualTo(EXPLANATION);
    }

    @Test
    @DisplayName("discloseExplanation — the second level opens only after completion and never in CREATOR_ONLY")
    void discloseExplanation_followsPolicy() {
        assertThat(policy.discloseExplanation(EXPLANATION, AnswerFeedbackMode.IMMEDIATE, false)).isNull();
        assertThat(policy.discloseExplanation(EXPLANATION, AnswerFeedbackMode.AFTER_COMPLETION, false)).isNull();
        assertThat(policy.discloseExplanation(EXPLANATION, AnswerFeedbackMode.CREATOR_ONLY, true)).isNull();
        assertThat(policy.discloseExplanation(EXPLANATION, AnswerFeedbackMode.IMMEDIATE, true)).isEqualTo(EXPLANATION);
        assertThat(policy.discloseExplanation(EXPLANATION, AnswerFeedbackMode.AFTER_COMPLETION, true)).isEqualTo(EXPLANATION);
        assertThat(policy.discloseExplanation(null, AnswerFeedbackMode.IMMEDIATE, true)).isNull();
        assertThat(policy.discloseExplanation("   ", AnswerFeedbackMode.IMMEDIATE, true)).isNull();
    }

    @Test
    @DisplayName("NOT_EVALUATED stays NOT_EVALUATED even under CREATOR_ONLY")
    void notEvaluated_notMaskedByCreatorOnly() {
        InputAnswerResult real = buildResult(
                QuestionEvaluationStatus.NOT_EVALUATED,
                Map.of("inp-1", InputEvaluationStatus.NOT_EVALUATED),
                null,
                null
        );

        InputAnswerResult result = policy.applyPolicy(real, AnswerFeedbackMode.CREATOR_ONLY, false);

        assertThat(result.evaluationStatus()).isEqualTo(QuestionEvaluationStatus.NOT_EVALUATED);
        assertThat(result.inputStatuses()).containsEntry("inp-1", InputEvaluationStatus.NOT_EVALUATED);
        assertThat(result.correct()).isNull();
        assertThat(result.earnedPoints()).isNull();
    }

    @Test
    @DisplayName("Mixed statuses: CORRECT → HIDDEN, NOT_EVALUATED stays")
    void mixedStatuses_partialMasking() {
        InputAnswerResult real = buildResult(
                QuestionEvaluationStatus.EVALUATED,
                Map.of(
                        "inp-1", InputEvaluationStatus.CORRECT,
                        "inp-2", InputEvaluationStatus.NOT_EVALUATED
                ),
                false,
                3
        );

        InputAnswerResult result = policy.applyPolicy(real, AnswerFeedbackMode.CREATOR_ONLY, false);

        assertThat(result.inputStatuses()).containsEntry("inp-1", InputEvaluationStatus.HIDDEN);
        assertThat(result.inputStatuses()).containsEntry("inp-2", InputEvaluationStatus.NOT_EVALUATED);
        assertThat(result.correct()).isNull();
        assertThat(result.earnedPoints()).isNull();
    }
}

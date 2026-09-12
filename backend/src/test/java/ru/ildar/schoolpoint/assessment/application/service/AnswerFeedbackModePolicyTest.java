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
        return new InputAnswerResult(
                UUID.randomUUID(),
                evalStatus,
                inputStatuses,
                correct,
                earnedPoints,
                10
        );
    }

    @Test
    @DisplayName("IMMEDIATE mode — passes through unchanged")
    void immediateMode_passesThrough() {
        InputAnswerResult real = buildResult(
                QuestionEvaluationStatus.EVALUATED,
                Map.of("inp-1", InputEvaluationStatus.CORRECT, "inp-2", InputEvaluationStatus.INCORRECT),
                true,
                8
        );

        InputAnswerResult result = policy.applyPolicy(real, AnswerFeedbackMode.IMMEDIATE);

        assertThat(result).isSameAs(real);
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

        InputAnswerResult result = policy.applyPolicy(real, AnswerFeedbackMode.CREATOR_ONLY);

        assertThat(result.correct()).isNull();
        assertThat(result.earnedPoints()).isNull();
        assertThat(result.evaluationStatus()).isEqualTo(QuestionEvaluationStatus.PENDING);
        assertThat(result.inputStatuses()).containsEntry("inp-1", InputEvaluationStatus.HIDDEN);
        assertThat(result.inputStatuses()).containsEntry("inp-2", InputEvaluationStatus.HIDDEN);
        assertThat(result.maxPoints()).isEqualTo(10);
        assertThat(result.questionVersionId()).isNotNull();
    }

    @Test
    @DisplayName("AFTER_COMPLETION — masks correctly (same as CREATOR_ONLY for now)")
    void afterCompletion_masksAll() {
        InputAnswerResult real = buildResult(
                QuestionEvaluationStatus.EVALUATED,
                Map.of("inp-1", InputEvaluationStatus.CORRECT),
                true,
                5
        );

        InputAnswerResult result = policy.applyPolicy(real, AnswerFeedbackMode.AFTER_COMPLETION);

        assertThat(result.correct()).isNull();
        assertThat(result.earnedPoints()).isNull();
        assertThat(result.evaluationStatus()).isEqualTo(QuestionEvaluationStatus.PENDING);
        assertThat(result.inputStatuses()).containsEntry("inp-1", InputEvaluationStatus.HIDDEN);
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

        InputAnswerResult result = policy.applyPolicy(real, AnswerFeedbackMode.CREATOR_ONLY);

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

        InputAnswerResult result = policy.applyPolicy(real, AnswerFeedbackMode.CREATOR_ONLY);

        assertThat(result.inputStatuses()).containsEntry("inp-1", InputEvaluationStatus.HIDDEN);
        assertThat(result.inputStatuses()).containsEntry("inp-2", InputEvaluationStatus.NOT_EVALUATED);
        assertThat(result.correct()).isNull();
        assertThat(result.earnedPoints()).isNull();
    }
}

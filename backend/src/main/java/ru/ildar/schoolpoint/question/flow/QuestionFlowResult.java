package ru.ildar.schoolpoint.question.flow;

import ru.ildar.schoolpoint.progression.domain.ProgressionResult;

import java.time.LocalDateTime;
import java.util.Optional;
import java.util.UUID;

public record QuestionFlowResult(
        boolean correct,
        boolean alreadySolved,
        int earnedXp,
        Optional<ProgressionResult> progressionResult,
        UUID interactionId
) {
    public QuestionFlowResult {
        if (progressionResult == null) {
            throw new IllegalArgumentException("progressionResult must not be null - use Optional.empty() instead");
        }
        if (interactionId == null) {
            throw new IllegalArgumentException("interactionId must not be null");
        }
    }

    public static QuestionFlowResult incorrect(UUID interactionId) {
        return new QuestionFlowResult(false, false, 0, Optional.empty(), interactionId);
    }

    public static QuestionFlowResult alreadySolved(UUID interactionId) {
        return new QuestionFlowResult(true, true, 0, Optional.empty(), interactionId);
    }

    public static QuestionFlowResult solved(int earnedXp, ProgressionResult progressionResult, UUID interactionId) {
        return new QuestionFlowResult(true, false, earnedXp, Optional.of(progressionResult), interactionId);
    }
}

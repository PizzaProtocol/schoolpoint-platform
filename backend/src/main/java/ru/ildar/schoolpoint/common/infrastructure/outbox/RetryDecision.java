package ru.ildar.schoolpoint.common.infrastructure.outbox;

import java.time.Instant;
import java.util.Objects;

/**
 * Immutable retry decision returned by RetryPolicy.
 */
public record RetryDecision(
    boolean deadLetter,
    Instant nextRetryAt
) {
    
    public RetryDecision {
        if (deadLetter && nextRetryAt != null) {
            throw new IllegalArgumentException("deadLetter=true requires nextRetryAt to be null");
        }
        if (!deadLetter && nextRetryAt == null) {
            throw new IllegalArgumentException("deadLetter=false requires nextRetryAt to be non-null");
        }
    }
    
    /**
     * Creates a dead-letter decision (max retries exceeded or non-retryable error).
     */
    public static RetryDecision deadLetterDecision() {
        return new RetryDecision(true, null);
    }
    
    /**
     * Creates a retry decision with next retry time.
     */
    public static RetryDecision retry(Instant nextRetryAt) {
        Objects.requireNonNull(nextRetryAt, "nextRetryAt must not be null");
        return new RetryDecision(false, nextRetryAt);
    }
}

package ru.ildar.schoolpoint.common.infrastructure.outbox;

import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Instant;
import java.util.Objects;
import java.util.concurrent.ThreadLocalRandom;

/**
 * Retry policy for outbox event processing.
 * Uses exponential backoff with optional jitter.
 * 
 * This component is immutable after construction.
 */
@Component
public class RetryPolicy {

    private static final long MAX_DELAY_SECONDS = 86400; // 24 hours
    private static final int MAX_EXPONENT = 20; // Prevents overflow: 2^20 = ~1M seconds

    private final RetryProperties properties;
    private final Clock clock;

    public RetryPolicy(RetryProperties properties, Clock clock) {
        this.properties = Objects.requireNonNull(properties, "properties must not be null");
        this.clock = Objects.requireNonNull(clock, "clock must not be null");
    }

    /**
     * Calculates next retry timestamp with exponential backoff and optional jitter.
     * 
     * Retry attempt semantics:
     * - retryAttempt is a cumulative retry execution counter (1-based)
     * - retryAttempt = 1 means FIRST retry after initial failure
     * - retryAttempt increments on each retry attempt
     * - retryAttempt lifecycle: 1 -> 2 -> 3 -> ... -> maxRetries -> dead-letter
     * - retryAttempt never resets for the same event
     * 
     * Exponential backoff uses retryAttempt - 1 as exponent:
     * - retryAttempt=1: exponent=0, delay=baseDelay
     * - retryAttempt=2: exponent=1, delay=2*baseDelay
     * - retryAttempt=3: exponent=2, delay=4*baseDelay
     * 
     * @param retryAttempt the retry attempt number (1-based, must be >= 1)
     * @return Instant when the event should be retried
     */
    public Instant calculateNextRetryAt(int retryAttempt) {
        if (retryAttempt < 1) {
            throw new IllegalArgumentException("retryAttempt must be >= 1");
        }
        
        // Integer-safe exponential backoff using bit shifting
        int exponent = Math.min(retryAttempt - 1, MAX_EXPONENT);
        long delaySeconds = (1L << exponent) * properties.baseDelaySeconds();
        
        if (properties.enableJitter()) {
            long jitterRange = (long) (delaySeconds * properties.jitterFactor());
            long jitter = ThreadLocalRandom.current().nextLong(-jitterRange, jitterRange + 1);
            delaySeconds += jitter;
        }
        
        // Clamp after jitter to guarantee bounds
        delaySeconds = Math.max(1, Math.min(delaySeconds, MAX_DELAY_SECONDS));
        
        return Instant.now(clock).plusSeconds(delaySeconds);
    }

    /**
     * Checks if max retries have been exceeded.
     * 
     * Retry attempt semantics:
     * - retryAttempt is a cumulative retry execution counter (1-based)
     * - retryAttempt > maxRetries means max retries exceeded
     * - Example: maxRetries=5, retryAttempt=6 -> exceeded (dead-letter)
     * - Example: maxRetries=5, retryAttempt=5 -> not exceeded (allow retry)
     * 
     * @param retryAttempt the retry attempt number (1-based)
     * @return true if max retries exceeded, false otherwise
     */
    public boolean hasExceededMaxRetries(int retryAttempt) {
        return retryAttempt > properties.maxRetries();
    }

    /**
     * Decides retry outcome for a failed event.
     * 
     * Retry attempt semantics:
     * - retryAttempt is a cumulative retry execution counter (1-based)
     * - retryAttempt = 1 means FIRST retry after initial failure
     * - retryAttempt increments on each retry attempt
     * 
     * @param category the failure category
     * @param retryAttempt the retry attempt number (1-based, must be >= 1)
     * @return immutable RetryDecision describing what should happen
     */
    public RetryDecision decideRetry(FailureCategory category, int retryAttempt) {
        if (retryAttempt < 1) {
            throw new IllegalArgumentException("retryAttempt must be >= 1");
        }
        
        // Non-retryable categories go directly to dead-letter
        if (!category.isRetryable()) {
            return RetryDecision.deadLetterDecision();
        }
        
        // Check if max retries exceeded
        if (hasExceededMaxRetries(retryAttempt)) {
            return RetryDecision.deadLetterDecision();
        }
        
        // Calculate next retry time
        Instant nextRetryAt = calculateNextRetryAt(retryAttempt);
        return RetryDecision.retry(nextRetryAt);
    }
}

package ru.ildar.schoolpoint.common.infrastructure.outbox;

/**
 * Categorizes failure types for outbox retry orchestration.
 * 
 * <p>Each category has explicit retry semantics:
 * <ul>
 *   <li>TRANSIENT - retryable temporary failures (network timeouts, temporary unavailability)</li>
 *   <li>POISON_EVENT - permanent data corruption, dead-letter immediately</li>
 *   <li>INFRASTRUCTURE_FATAL - permanent infrastructure failure, dead-letter immediately</li>
 * </ul>
 */
public enum FailureCategory {
    /**
     * Transient infrastructure failures that may succeed on retry.
     * Examples: network timeouts, temporary service unavailability, rate limiting.
     * Retry behavior: exponential backoff until max retries exceeded.
     */
    TRANSIENT(true),
    
    /**
     * Permanent data corruption or invalid payload.
     * Retry is useless because the event data itself is invalid.
     * Examples: JSON deserialization errors, schema violations, malformed payload.
     * Retry behavior: dead-letter immediately, no retry attempts.
     */
    POISON_EVENT(false),
    
    /**
     * Permanent infrastructure or configuration failure.
     * Retry is useless because the system cannot process the event.
     * Examples: downstream service permanently unavailable, missing handler, configuration errors.
     * Retry behavior: dead-letter immediately, no retry attempts.
     */
    INFRASTRUCTURE_FATAL(false);
    
    private final boolean retryable;
    
    FailureCategory(boolean retryable) {
        this.retryable = retryable;
    }
    
    /**
     * Returns whether failures of this category are retryable.
     * 
     * @return true if retryable, false if should dead-letter immediately
     */
    public boolean isRetryable() {
        return retryable;
    }
}

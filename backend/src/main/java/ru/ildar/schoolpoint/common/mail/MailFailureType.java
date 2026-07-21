package ru.ildar.schoolpoint.common.mail;

/**
 * Classifies mail delivery failures for retry orchestration.
 *
 * <p>Each type has explicit semantics:
 * <ul>
 *     <li>{@link #TRANSIENT} — temporary failure that may succeed on retry
 *         (network timeout, service unavailable, rate limit). Retry with backoff.</li>
 *     <li>{@link #PERMANENT} — permanent failure that retry cannot fix
 *         (invalid recipient, validation error, authentication error, configuration error).
 *         Move to dead-letter immediately. Do not retry.</li>
 * </ul>
 *
 * <p>This enum is the authoritative signal for the outbox retry policy. Any
 * provider-specific exception MUST be wrapped in {@link MailSendException} with
 * the correct failure type so the outbox can route the event correctly.
 */
public enum MailFailureType {

    /**
     * Temporary failure — network glitch, provider outage, rate limit (HTTP 429/5xx).
     * Outbox will retry with exponential backoff up to {@code outbox.retry.max-retries}.
     */
    TRANSIENT,

    /**
     * Permanent failure — configuration error, invalid recipient, validation error,
     * authentication/authorization error (HTTP 400/401/403/404/422).
     * Outbox will dead-letter immediately without retries.
     */
    PERMANENT;

    public boolean isRetryable() {
        return this == TRANSIENT;
    }
}

package ru.ildar.schoolpoint.common.mail;

import java.util.Objects;

/**
 * Base exception for all mail send failures.
 *
 * <p>Carries explicit failure classification ({@link MailFailureType}) so the
 * outbox retry policy can decide whether to retry or dead-letter the event
 * without inspecting provider-specific exception types.
 *
 * <p>Fields:
 * <ul>
 *     <li>{@code failureType} — TRANSIENT (retry) or PERMANENT (DLQ)</li>
 *     <li>{@code provider} — provider name (e.g. "resend", "smtp")</li>
 *     <li>{@code httpStatus} — upstream HTTP status, may be {@code null} for IO errors</li>
 *     <li>{@code responseBody} — truncated provider response, may be {@code null}</li>
 * </ul>
 */
public class MailSendException extends RuntimeException {

    private final MailFailureType failureType;
    private final String provider;
    private final Integer httpStatus;
    private final String responseBody;

    public MailSendException(
            String message,
            MailFailureType failureType,
            String provider,
            Integer httpStatus,
            String responseBody,
            Throwable cause
    ) {
        super(message, cause);
        this.failureType = Objects.requireNonNull(failureType, "failureType must not be null");
        this.provider = provider;
        this.httpStatus = httpStatus;
        this.responseBody = responseBody;
    }

    public MailSendException(
            String message,
            MailFailureType failureType,
            String provider,
            Throwable cause
    ) {
        this(message, failureType, provider, null, null, cause);
    }

    public MailSendException(
            String message,
            MailFailureType failureType,
            String provider
    ) {
        this(message, failureType, provider, null, null, null);
    }

    public MailFailureType getFailureType() {
        return failureType;
    }

    public String getProvider() {
        return provider;
    }

    public Integer getHttpStatus() {
        return httpStatus;
    }

    public String getResponseBody() {
        return responseBody;
    }

    public boolean isRetryable() {
        return failureType.isRetryable();
    }

    @Override
    public String getMessage() {
        StringBuilder sb = new StringBuilder(super.getMessage());
        sb.append(" [provider=").append(provider == null ? "unknown" : provider);
        sb.append(", failureType=").append(failureType);
        if (httpStatus != null) {
            sb.append(", httpStatus=").append(httpStatus);
        }
        sb.append("]");
        return sb.toString();
    }
}

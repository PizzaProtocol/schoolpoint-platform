package ru.ildar.schoolpoint.common.mail;

import java.util.Map;
import java.util.Objects;

/**
 * Email provider abstraction.
 *
 * <p>Decouples SchoolPoint business logic from any specific email service
 * implementation. Multiple providers may be active simultaneously
 * (selected by {@code app.mail.provider}); the active one is wired into
 * {@link EmailService} by {@link EmailProviderFactory}.
 *
 * <p>Implementations:
 * <ul>
 *     <li>{@link ResendEmailProvider} — Resend HTTP API</li>
 *     <li>{@link SmtpEmailProvider} — generic SMTP relay</li>
 * </ul>
 *
 * <p>Future providers (SendGrid, Mailgun, Amazon SES) only need to implement
 * this interface and register a {@code @Bean} in a
 * {@code @Configuration} class.
 */
public interface EmailProvider {

    /**
     * Sends an email message through this provider.
     *
     * <p>Implementations MUST throw {@link MailSendException} on failure with
     * an accurate {@link MailFailureType}. The outbox retry policy depends on
     * this classification — TRANSIENT errors are retried with backoff,
     * PERMANENT errors are dead-lettered immediately.
     *
     * @param message the email message to send
     * @throws MailSendException when delivery fails
     */
    void send(EmailMessage message);

    /**
     * Returns the stable, lowercase provider identifier
     * (e.g. {@code "resend"}, {@code "smtp"}).
     *
     * <p>Used by the {@link EmailProviderFactory} to match the configured
     * {@code app.mail.provider} value and by health endpoints to report
     * the active provider.
     */
    String providerName();

    /**
     * Lightweight availability check that does not actually send email.
     *
     * <p>Implementations may probe the provider API (with a short timeout)
     * and report a boolean status. The result is exposed via
     * {@code /actuator/mail}.
     *
     * @return {@code true} if the provider is reachable and configured correctly
     */
    boolean health();

    /**
     * Immutable email message carried from business logic to the provider.
     *
     * <p>Body is HTML; subject and recipient are plain strings. All fields
     * are required and validated at construction time so no provider ever
     * receives a malformed message.
     */
    record EmailMessage(
            String to,
            String subject,
            String body
    ) {
        public EmailMessage {
            Objects.requireNonNull(to, "to must not be null");
            Objects.requireNonNull(subject, "subject must not be null");
            Objects.requireNonNull(body, "body must not be null");
            if (to.isBlank()) {
                throw new IllegalArgumentException("to must not be blank");
            }
            if (subject.isBlank()) {
                throw new IllegalArgumentException("subject must not be blank");
            }
            if (body.isBlank()) {
                throw new IllegalArgumentException("body must not be blank");
            }
        }
    }

    /**
     * Diagnostic snapshot returned by health checks. Carries enough
     * information for {@code /actuator/mail} to render a useful status
     * without exposing any secret material.
     */
    record HealthSnapshot(
            boolean available,
            String detail,
            Map<String, Object> details
    ) {
        public static HealthSnapshot up(String detail) {
            return new HealthSnapshot(true, detail, Map.of());
        }

        public static HealthSnapshot down(String detail) {
            return new HealthSnapshot(false, detail, Map.of());
        }

        public static HealthSnapshot down(String detail, Map<String, Object> details) {
            return new HealthSnapshot(false, detail, details);
        }
    }
}

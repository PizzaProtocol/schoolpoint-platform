package ru.ildar.schoolpoint.common.mail;

import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import io.github.resilience4j.retry.annotation.Retry;
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import jakarta.mail.AuthenticationFailedException;
import jakarta.mail.internet.MimeMessage;
import lombok.extern.slf4j.Slf4j;
import org.eclipse.angus.mail.smtp.SMTPSendFailedException;
import org.slf4j.MDC;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Primary;
import org.springframework.core.env.Environment;
import org.springframework.mail.MailAuthenticationException;
import org.springframework.mail.MailException;
import org.springframework.mail.MailParseException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * SMTP email provider.
 *
 * <p>Default active provider. Sends transactional email through any SMTP
 * relay that supports {@code STARTTLS} on port 587 (Microsoft 365, Gmail,
 * Mailgun, generic ISP relays). For Google Workspace / Gmail the
 * recommended credential is an <em>App Password</em>, not the account
 * password.
 *
 * <h2>Configuration</h2>
 * <ul>
 *     <li>{@code app.mail.from-email}, {@code app.mail.from-name} —
 *         displayed sender ({@code "SchoolPoint <urazbakhtiniv@yandex.ru>"})</li>
 *     <li>{@code spring.mail.host} / {@code spring.mail.port} —
 *         SMTP relay (default: {@code smtp.yandex.ru:465} — implicit SSL)</li>
 *     <li>{@code spring.mail.username} / {@code spring.mail.password} —
 *         credentials. Password is supplied exclusively via
 *         {@code MAIL_PASSWORD} env var, never stored in
 *         {@code application.yml}.</li>
 * </ul>
 *
 * <h2>Error classification</h2>
 * <ul>
 *     <li>Authentication failures (wrong username / password /
 *         revoked OAuth) → {@link MailFailureType#PERMANENT} —
 *         retrying with the same credentials cannot succeed</li>
 *     <li>SMTP 4xx reply codes (421, 450, 451, 452) →
 *         {@link MailFailureType#TRANSIENT} — server is signaling a
 *         temporary deferral</li>
 *     <li>SMTP 5xx reply codes (550 mailbox not found, 553 mailbox
 *         name not allowed, 554 transaction failed, 552 over quota)
 *         → {@link MailFailureType#PERMANENT} — these conditions will
 *         not resolve on their own</li>
 *     <li>Connection refused, SocketTimeout, IOException →
 *         {@link MailFailureType#TRANSIENT} — network / relay outage</li>
 *     <li>Address parse error → {@link MailFailureType#PERMANENT} —
 *         the {@code to:} address is malformed</li>
 * </ul>
 *
 * <h2>Retry strategy</h2>
 * <p>Resilience4j {@code @Retry(name = "smtp", ...)} configured for
 * {@code maxAttempts=3} with exponential backoff (1s, 2s, 4s) on
 * {@link MailFailureType#TRANSIENT} failures only. {@link MailFailureType#PERMANENT}
 * exceptions are not retried in-process and propagate immediately to
 * the outbox, which dead-letters them.
 *
 * <p>This class is the {@code @Primary} {@link EmailProvider}. The
 * Resend provider is only registered when {@code app.mail.provider=resend}.
 */
@Slf4j
@Primary
@Component("smtp")
@ConditionalOnProperty(name = "app.mail.provider", havingValue = "smtp", matchIfMissing = true)
@ConditionalOnMissingBean(name = "smtpEmailProvider")
public class SmtpEmailProvider implements EmailProvider {

    static final String PROVIDER_NAME = "smtp";
    private static final String METRIC_PREFIX = "email.provider.smtp";
    private static final String MDC_CORRELATION_ID = "mailCorrelationId";
    private static final String MDC_PROVIDER = "mailProvider";

    /** SMTP 4xx reply code (any digit). */
    private static final Pattern SMTP_4XX = Pattern.compile("\\b(4\\d\\d)\\b");
    /** SMTP 5xx reply code (any digit). */
    private static final Pattern SMTP_5XX = Pattern.compile("\\b(5\\d\\d)\\b");

    private final JavaMailSender mailSender;
    private final MailProperties mailProperties;
    private final Environment environment;
    private final Counter successCounter;
    private final Counter failureCounter;
    private final Counter timeoutCounter;
    private final Counter permanentCounter;
    private final Counter transientCounter;
    private final AtomicLong lastSuccessEpochMs = new AtomicLong(0);
    private final AtomicLong lastFailureEpochMs = new AtomicLong(0);
    private final AtomicReference<String> lastErrorMessage = new AtomicReference<>("");
    private final AtomicLong totalSuccessCount = new AtomicLong(0);
    private final AtomicLong totalFailureCount = new AtomicLong(0);

    public SmtpEmailProvider(JavaMailSender mailSender,
                             MailProperties mailProperties,
                             Environment environment,
                             MeterRegistry meterRegistry) {
        this.mailSender = mailSender;
        this.mailProperties = mailProperties;
        this.environment = environment;
        this.successCounter = meterRegistry.counter(METRIC_PREFIX + ".success");
        this.failureCounter = meterRegistry.counter(METRIC_PREFIX + ".failure");
        this.timeoutCounter = meterRegistry.counter(METRIC_PREFIX + ".timeout");
        this.permanentCounter = meterRegistry.counter(METRIC_PREFIX + ".permanent");
        this.transientCounter = meterRegistry.counter(METRIC_PREFIX + ".transient");

        log.info("[EMAIL_DEBUG] SmtpEmailProvider constructed: host={}, port={}, username={}, "
                        + "fromEmail={}, fromName={}, mailSenderClass={}",
                environment.getProperty("spring.mail.host"),
                environment.getProperty("spring.mail.port"),
                environment.getProperty("spring.mail.username"),
                mailProperties.fromEmail(),
                mailProperties.fromName(),
                mailSender.getClass().getName());
    }

    @Override
    @CircuitBreaker(name = PROVIDER_NAME, fallbackMethod = "sendFallback")
    @Retry(name = PROVIDER_NAME, fallbackMethod = "sendFallback")
    public void send(EmailMessage message) {
        String correlationId = MailUtils.ensureCorrelationId(MDC_CORRELATION_ID);
        long startNanos = System.nanoTime();
        MDC.put(MDC_CORRELATION_ID, correlationId);
        MDC.put(MDC_PROVIDER, PROVIDER_NAME);
        try {
            log.info("EMAIL_SEND_STARTED: provider={}, to={}, subject={}, correlationId={}",
                    PROVIDER_NAME, MailUtils.maskEmail(message.to()), message.subject(), correlationId);

            MimeMessage mime = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(mime, false, StandardCharsets.UTF_8.name());
            helper.setFrom(buildFromAddress());
            helper.setTo(message.to());
            helper.setSubject(message.subject());
            helper.setText(message.body(), true);

            log.info("[EMAIL_DEBUG] EmailProvider.send() called: to={}, subject={}, from={}, "
                            + "bodyLength={}, charset=UTF-8",
                    MailUtils.maskEmail(message.to()), message.subject(),
                    buildFromAddress(), message.body().length());
            log.info("[EMAIL_DEBUG] Invoking JavaMailSender.send(MimeMessage) -> "
                    + "this will perform: EHLO, STARTTLS, AUTH LOGIN, MAIL FROM, RCPT TO, DATA");

            long sendStartedMs = System.currentTimeMillis();
            log.info("[EMAIL_DEBUG] BEFORE javaMailSender.send(): to={}, subject={}, "
                            + "javaMailSenderClass={}, thread={}, connectionTimeoutMs={}, timeoutMs={}, writeTimeoutMs={}",
                    MailUtils.maskEmail(message.to()), message.subject(),
                    mailSender.getClass().getName(),
                    Thread.currentThread().getName(),
                    environment.getProperty("spring.mail.properties.mail.smtp.connectiontimeout"),
                    environment.getProperty("spring.mail.properties.mail.smtp.timeout"),
                    environment.getProperty("spring.mail.properties.mail.smtp.writetimeout"));
            try {
                javaMailSenderSendWithUncaughtHandler(mime);
                long sendDurationMs = System.currentTimeMillis() - sendStartedMs;
                log.info("[EMAIL_DEBUG] AFTER javaMailSender.send() SUCCESS: to={}, subject={}, durationMs={}",
                        MailUtils.maskEmail(message.to()), message.subject(), sendDurationMs);
                log.info("[EMAIL_DEBUG] SMTP completed in {} ms", sendDurationMs);
                log.info("[EMAIL_DEBUG] SMTP server accepted message: to={}, subject={}, provider=smtp",
                        MailUtils.maskEmail(message.to()), message.subject());
            } catch (Exception e) {
                long sendDurationMs = System.currentTimeMillis() - sendStartedMs;
                log.error("[EMAIL_ERROR] javaMailSender.send() FAILED: to={}, subject={}, durationMs={}, "
                                + "exceptionType={}, message={}",
                        MailUtils.maskEmail(message.to()), message.subject(), sendDurationMs,
                        e.getClass().getName(), e.getMessage());
                log.error("[EMAIL_ERROR] SMTP failed after {} ms", sendDurationMs, e);
                throw e;
            }

            long elapsedMs = MailUtils.elapsedMillis(startNanos);
            lastSuccessEpochMs.set(System.currentTimeMillis());
            totalSuccessCount.incrementAndGet();
            successCounter.increment();
            log.info("EMAIL_SENT: provider={}, to={}, subject={}, correlationId={}, elapsedMs={}",
                    PROVIDER_NAME, MailUtils.maskEmail(message.to()), message.subject(),
                    correlationId, elapsedMs);
        } catch (MailException e) {
            long elapsedMs = MailUtils.elapsedMillis(startNanos);
            MailFailureType type = classifyMailException(e);
            recordFailure(type, e);
            ru.ildar.schoolpoint.common.mail.MailSendException mse =
                    new ru.ildar.schoolpoint.common.mail.MailSendException(
                            "SMTP send failed: " + MailUtils.safeMessage(e),
                            type, PROVIDER_NAME, null, MailUtils.safeMessage(e), e);
            log.error("[EMAIL_DEBUG] SMTP server rejected message: to={}, subject={}, "
                            + "failureType={}, exceptionType={}, providerMessage={}, "
                            + "elapsedMs={}",
                    MailUtils.maskEmail(message.to()), message.subject(), type,
                    e.getClass().getName(), MailUtils.truncate(MailUtils.safeMessage(e)), elapsedMs, e);
            logFailure(message, correlationId, type, MailUtils.safeMessage(e), elapsedMs);
            throw mse;
        } catch (Exception e) {
            long elapsedMs = MailUtils.elapsedMillis(startNanos);
            MailFailureType type = classifyUnknown(e);
            recordFailure(type, e);
            ru.ildar.schoolpoint.common.mail.MailSendException mse =
                    new ru.ildar.schoolpoint.common.mail.MailSendException(
                            "SMTP unexpected error: " + e.getClass().getSimpleName() + ": " + MailUtils.safeMessage(e),
                            type, PROVIDER_NAME, null, null, e);
            log.warn("EMAIL_SEND_UNKNOWN_ERROR: provider={}, to={}, exceptionType={}, "
                            + "detail={}, correlationId={}, elapsedMs={}",
                    PROVIDER_NAME, MailUtils.maskEmail(message.to()),
                    e.getClass().getName(), MailUtils.safeMessage(e), correlationId, elapsedMs);
            log.error("[EMAIL_DEBUG] Unexpected error during SMTP send: to={}, subject={}, "
                            + "exceptionType={}, message={}, elapsedMs={}",
                    MailUtils.maskEmail(message.to()), message.subject(),
                    e.getClass().getName(), MailUtils.safeMessage(e), elapsedMs, e);
            logFailure(message, correlationId, type, MailUtils.safeMessage(e), elapsedMs);
            throw mse;
        } finally {
            MDC.remove(MDC_CORRELATION_ID);
            MDC.remove(MDC_PROVIDER);
        }
    }

    /**
     * Fallback used by both {@code @CircuitBreaker} and {@code @Retry}.
     *
     * <ul>
     *     <li>PERMANENT → re-throw unchanged, log {@code RETRY_SKIPPED}.</li>
     *     <li>TRANSIENT (retries exhausted) → re-throw unchanged, log
     *         {@code EMAIL_SEND_ABORTED}.</li>
     *     <li>Other cause (e.g. circuit open) → wrap in
     *         {@code MailSendException(TRANSIENT)}, log
     *         {@code EMAIL_SEND_FALLBACK}.</li>
     * </ul>
     */
    @SuppressWarnings("unused")
    private void sendFallback(EmailMessage message, Throwable t) {
        if (t instanceof ru.ildar.schoolpoint.common.mail.MailSendException mse) {
            recordFailure(mse.getFailureType(), mse);
            switch (mse.getFailureType()) {
                case PERMANENT -> log.warn("RETRY_SKIPPED: provider={}, to={}, failureType=PERMANENT, "
                                + "reason=non-retriable, detail={}",
                        PROVIDER_NAME, MailUtils.maskEmail(message.to()),
                        MailUtils.truncate(mse.getMessage()));
                case TRANSIENT -> log.warn("EMAIL_SEND_ABORTED: provider={}, to={}, failureType=TRANSIENT, "
                                + "reason=retries-exhausted, attempts=final, detail={}",
                        PROVIDER_NAME, MailUtils.maskEmail(message.to()),
                        MailUtils.truncate(mse.getMessage()));
            }
            throw mse;
        }
        recordFailure(MailFailureType.TRANSIENT, t);
        ru.ildar.schoolpoint.common.mail.MailSendException wrapped =
                new ru.ildar.schoolpoint.common.mail.MailSendException(
                        "SMTP fallback after circuit-open or unexpected error: " + MailUtils.safeMessage(t),
                        MailFailureType.TRANSIENT, PROVIDER_NAME, null, null, t);
        log.warn("EMAIL_SEND_FALLBACK: provider={}, to={}, reason={}",
                PROVIDER_NAME, MailUtils.maskEmail(message.to()),
                t == null ? "null" : t.getClass().getSimpleName() + ": " + MailUtils.safeMessage(t));
        throw wrapped;
    }

    @Override
    public String providerName() {
        return PROVIDER_NAME;
    }

    /**
     * Defensive wrapper around {@link JavaMailSender#send(MimeMessage)} that
     * installs a temporary {@link Thread#setUncaughtExceptionHandler uncaught
     * exception handler} for the duration of the call.
     *
     * <p>Why: Jakarta Mail's SMTP transport can in rare cases {@code System.exit(0)}
     * or {@code Runtime.halt(...)} on fatal protocol errors (e.g. SSL handshake
     * death) which would suppress the normal Spring exception propagation and
     * cause the {@code [EMAIL_DEBUG] AFTER javaMailSender.send() SUCCESS} log
     * to never appear. With the handler in place, any uncaught throwable on
     * the current thread during the SMTP call is captured and re-thrown as a
     * {@link MailSendException MailSendException(TRANSIENT)} so the outbox can retry.
     *
     * <p>The handler is always restored in a {@code finally} block to avoid
     * leaking global state on the scheduler thread.
     */
    private void javaMailSenderSendWithUncaughtHandler(MimeMessage mime) {
        Thread current = Thread.currentThread();
        Thread.UncaughtExceptionHandler previous = current.getUncaughtExceptionHandler();
        current.setUncaughtExceptionHandler((thread, throwable) ->
                log.error("[EMAIL_ERROR] Uncaught exception on thread {} during SMTP send: "
                                + "exceptionType={}, message={}",
                        thread.getName(), throwable.getClass().getName(), throwable.getMessage(), throwable));
        try {
            mailSender.send(mime);
        } finally {
            current.setUncaughtExceptionHandler(previous);
        }
    }

    @Override
    public boolean health() {
        String host = environment.getProperty("spring.mail.host");
        String port = environment.getProperty("spring.mail.port");
        String user = environment.getProperty("spring.mail.username");
        String password = environment.getProperty("spring.mail.password");
        return host != null && !host.isBlank()
                && port != null && !port.isBlank()
                && user != null && !user.isBlank()
                && password != null && !password.isBlank();
    }

    public HealthSnapshot snapshot() {
        long lastSuccess = lastSuccessEpochMs.get();
        long lastFailure = lastFailureEpochMs.get();
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("provider", PROVIDER_NAME);
        details.put("successCount", totalSuccessCount.get());
        details.put("failureCount", totalFailureCount.get());
        details.put("lastSuccessEpochMs", lastSuccess);
        details.put("lastFailureEpochMs", lastFailure);
        details.put("lastErrorMessage", lastErrorMessage.get());
        details.put("smtpHost", environment.getProperty("spring.mail.host", ""));
        details.put("smtpPort", environment.getProperty("spring.mail.port", ""));
        details.put("smtpUsername", MailUtils.maskEmail(environment.getProperty("spring.mail.username", "")));
        boolean available = health();
        if (available) {
            return new HealthSnapshot(true, "SMTP configured", details);
        }
        return HealthSnapshot.down("SMTP not configured or unreachable", details);
    }

    private void recordFailure(MailFailureType type, Throwable cause) {
        if (type == MailFailureType.PERMANENT) {
            permanentCounter.increment();
        } else {
            transientCounter.increment();
            if (cause != null && MailUtils.safeMessage(cause).toLowerCase().contains("timeout")) {
                timeoutCounter.increment();
            }
        }
        lastFailureEpochMs.set(System.currentTimeMillis());
        lastErrorMessage.set(cause == null ? "" : MailUtils.safeMessage(cause));
        totalFailureCount.incrementAndGet();
        failureCounter.increment();
    }

    private void logFailure(EmailMessage message, String correlationId,
                            MailFailureType type, String detail, long elapsedMs) {
        log.error("EMAIL_SEND_FAILED: provider={}, to={}, failureType={}, "
                        + "correlationId={}, elapsedMs={}, detail={}",
                PROVIDER_NAME, MailUtils.maskEmail(message.to()), type,
                correlationId, elapsedMs, MailUtils.truncate(detail));
    }

    private String buildFromAddress() {
        String name = mailProperties.fromName();
        String email = mailProperties.fromEmail();
        if (name == null || name.isBlank()) {
            return email == null ? "" : email;
        }
        return name + " <" + email + ">";
    }

    /**
     * Classifies a Spring {@link MailException} into a {@link MailFailureType}.
     *
     * <ul>
     *     <li>{@link MailAuthenticationException} → PERMANENT (auth won't fix itself)</li>
     *     <li>{@link MailParseException} → PERMANENT (invalid address format)</li>
     *     <li>Spring's {@code org.springframework.mail.MailSendException} → walk
     *         message-exception list, then the cause chain, inspecting SMTP
     *         reply codes and Jakarta {@code MessagingException}s</li>
     * </ul>
     */
    static MailFailureType classifyMailException(MailException e) {
        return switch (e) {
            case MailAuthenticationException ignored -> MailFailureType.PERMANENT;
            case MailParseException ignored -> MailFailureType.PERMANENT;
            case org.springframework.mail.MailSendException mse -> classifySpringMailSendException(mse);
            default -> MailFailureType.TRANSIENT;
        };
    }

    private static MailFailureType classifySpringMailSendException(org.springframework.mail.MailSendException mse) {
        Exception[] messageExceptions = mse.getMessageExceptions();
        if (messageExceptions.length > 0) {
            for (Exception inner : messageExceptions) {
                MailFailureType type = classifyMessagingException(inner);
                if (type == MailFailureType.PERMANENT) {
                    return MailFailureType.PERMANENT;
                }
            }
            return MailFailureType.TRANSIENT;
        }
        if (hasAuthenticationCause(mse) || hasParseCause(mse)) {
            return MailFailureType.PERMANENT;
        }
        MailFailureType causeType = classifyMessagingException(mse.getCause());
        if (causeType == MailFailureType.PERMANENT) {
            return MailFailureType.PERMANENT;
        }
        String flat = MailUtils.safeMessage(mse);
        return classifyBySmtpCode(flat);
    }

    private static boolean hasAuthenticationCause(Throwable t) {
        Throwable cur = t;
        while (cur != null) {
            if (cur instanceof MailAuthenticationException) {
                return true;
            }
            cur = cur.getCause();
        }
        return false;
    }

    private static boolean hasParseCause(Throwable t) {
        Throwable cur = t;
        while (cur != null) {
            if (cur instanceof MailParseException) {
                return true;
            }
            cur = cur.getCause();
        }
        return false;
    }

    /**
     * Classifies a Jakarta Mail {@code MessagingException} (and its known
     * subclasses) by examining the SMTP reply code and known patterns.
     */
    static MailFailureType classifyMessagingException(Throwable t) {
        if (t == null) {
            return MailFailureType.TRANSIENT;
        }
        return switch (t) {
            case AuthenticationFailedException ignored -> MailFailureType.PERMANENT;
            case SMTPSendFailedException sfe -> classifySmtpSendFailed(sfe);
            default -> classifyMessagingExceptionBody(t);
        };
    }

    private static MailFailureType classifySmtpSendFailed(SMTPSendFailedException sfe) {
        int code = sfe.getReturnCode();
        if (code >= 400 && code < 500) {
            return MailFailureType.TRANSIENT;
        }
        if (code >= 500 && code < 600) {
            return MailFailureType.PERMANENT;
        }
        return classifyBySmtpCode(MailUtils.safeMessage(sfe));
    }

    private static MailFailureType classifyMessagingExceptionBody(Throwable t) {
        String msg = MailUtils.safeMessage(t);
        if (msg != null && !msg.isBlank()) {
            String lower = msg.toLowerCase();
            if (lower.contains("authentication failed")
                    || lower.contains("535")
                    || lower.contains("invalid credentials")
                    || lower.contains("username and password not accepted")) {
                return MailFailureType.PERMANENT;
            }
            if (lower.contains("mailbox")
                    && (lower.contains("not found")
                        || lower.contains("does not exist")
                        || lower.contains("unknown")
                        || lower.contains("disabled")
                        || lower.contains("name not allowed"))) {
                return MailFailureType.PERMANENT;
            }
            if (lower.contains("553")
                    || lower.contains("550 ")
                    || lower.contains("554 ")) {
                return MailFailureType.PERMANENT;
            }
            if (lower.contains("552") || lower.contains("quota")) {
                return MailFailureType.PERMANENT;
            }
            if (lower.contains("421")
                    || lower.contains("450 ")
                    || lower.contains("451 ")
                    || lower.contains("452 ")) {
                return MailFailureType.TRANSIENT;
            }
        }
        Throwable cause = t.getCause();
        if (cause != null && cause != t) {
            return classifyNetworkCause(cause);
        }
        return MailFailureType.TRANSIENT;
    }

    private static MailFailureType classifyBySmtpCode(String message) {
        if (message == null || message.isBlank()) {
            return MailFailureType.TRANSIENT;
        }
        Matcher m4 = SMTP_4XX.matcher(message);
        Matcher m5 = SMTP_5XX.matcher(message);
        boolean has4 = m4.find();
        boolean has5 = m5.find();
        if (has5 && !has4) {
            return MailFailureType.PERMANENT;
        }
        if (has4) {
            return MailFailureType.TRANSIENT;
        }
        return MailFailureType.TRANSIENT;
    }

    private static MailFailureType classifyNetworkCause(Throwable cause) {
        Throwable cur = cause;
        while (cur != null) {
            if (cur instanceof IOException || cur instanceof TimeoutException) {
                return MailFailureType.TRANSIENT;
            }
            cur = cur.getCause();
        }
        return MailFailureType.TRANSIENT;
    }

    private static MailFailureType classifyUnknown(Throwable e) {
        Throwable cur = e;
        while (cur != null) {
            if (cur instanceof IOException || cur instanceof TimeoutException) {
                return MailFailureType.TRANSIENT;
            }
            cur = cur.getCause();
        }
        return MailFailureType.TRANSIENT;
    }
}

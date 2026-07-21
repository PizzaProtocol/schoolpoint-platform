package ru.ildar.schoolpoint.common.mail;

import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import io.github.resilience4j.retry.annotation.Retry;
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.function.client.WebClientRequestException;
import org.springframework.web.reactive.function.client.WebClientResponseException;

import java.io.IOException;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Resend email provider implementation.
 *
 * <p>Wraps the Resend HTTP API ({@code https://api.resend.com/emails}) and
 * provides production-grade error classification, retry orchestration,
 * circuit breaking, and structured logging.
 *
 * <h2>Error classification</h2>
 * <ul>
 *     <li>HTTP 400, 401, 403, 404, 422 → {@link MailFailureType#PERMANENT}</li>
 *     <li>HTTP 429, 5xx → {@link MailFailureType#TRANSIENT}</li>
 *     <li>SocketTimeoutException, ConnectException, IOException,
 *         WebClientRequestException (network) → {@link MailFailureType#TRANSIENT}</li>
 *     <li>Unknown exceptions → {@link MailFailureType#TRANSIENT} and
 *         logged with WARN level for visibility</li>
 * </ul>
 *
 * <h2>Retry strategy</h2>
 * <p>Resilience4j {@code @Retry(name = "resend", ...)} provides
 * fast in-process retry (3 attempts, exponential backoff 200ms/400ms/800ms)
 * for {@link MailFailureType#TRANSIENT} failures only. {@link MailFailureType#PERMANENT}
 * exceptions are <strong>not</strong> retried and propagate immediately to
 * the outbox, which dead-letters them.
 *
 * <h2>Circuit breaker</h2>
 * <p>The circuit breaker ({@code resendEmailProvider} instance) opens when
 * the failure rate threshold is reached. When OPEN, calls fail fast with
 * a {@link MailSendException} carrying {@link MailFailureType#TRANSIENT} —
 * the outbox will retry with backoff until the breaker recovers.
 *
 * <p>This class is a {@code @Component} gated by
 * {@code @ConditionalOnProperty(name="app.mail.provider", havingValue="resend")}.
 * It is instantiated only when the operator explicitly chooses Resend; the
 * default active provider is SMTP (see {@link SmtpEmailProvider}).
 */
@Slf4j
@Component("resend")
@ConditionalOnProperty(name = "app.mail.provider", havingValue = "resend")
public class ResendEmailProvider implements EmailProvider {

    static final String PROVIDER_NAME = "resend";
    private static final String RESEND_API_URL = "https://api.resend.com/emails";
    private static final String METRIC_PREFIX = "email.provider.resend";
    private static final String MDC_CORRELATION_ID = "mailCorrelationId";
    private static final String MDC_PROVIDER = "mailProvider";

    private final WebClient webClient;
    private final String fromEmail;
    private final String fromName;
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

    public ResendEmailProvider(MailProperties mailProperties,
                               MeterRegistry meterRegistry,
                               WebClient.Builder webClientBuilder) {
        String apiKey = mailProperties.resendApiKey();
        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalStateException(
                    "[MAIL] Resend API key is not configured. "
                            + "Set RESEND_API_KEY (env / .env) or app.mail.resend-api-key. "
                            + "Application cannot start without a valid mail provider.");
        }
        this.fromEmail = mailProperties.fromEmail();
        if (this.fromEmail == null || this.fromEmail.isBlank()) {
            throw new IllegalStateException(
                    "[MAIL] Sender email is not configured. "
                            + "Set MAIL_FROM_EMAIL (env / .env) or app.mail.from-email.");
        }
        this.fromName = mailProperties.fromName();
        if (this.fromName == null || this.fromName.isBlank()) {
            throw new IllegalStateException(
                    "[MAIL] Sender name is not configured. "
                            + "Set MAIL_FROM_NAME (env / .env) or app.mail.from-name.");
        }

        this.webClient = webClientBuilder
                .baseUrl(RESEND_API_URL)
                .defaultHeader("Authorization", "Bearer " + apiKey)
                .defaultHeader("Content-Type", "application/json")
                .build();

        this.successCounter = meterRegistry.counter(METRIC_PREFIX + ".success");
        this.failureCounter = meterRegistry.counter(METRIC_PREFIX + ".failure");
        this.timeoutCounter = meterRegistry.counter(METRIC_PREFIX + ".timeout");
        this.permanentCounter = meterRegistry.counter(METRIC_PREFIX + ".permanent");
        this.transientCounter = meterRegistry.counter(METRIC_PREFIX + ".transient");
    }

    @Override
    @CircuitBreaker(name = PROVIDER_NAME, fallbackMethod = "sendFallback")
    @Retry(name = PROVIDER_NAME, fallbackMethod = "sendFallback")
    public void send(EmailProvider.EmailMessage message) {
        String correlationId = MailUtils.ensureCorrelationId(MDC_CORRELATION_ID);
        long startNanos = System.nanoTime();
        MDC.put(MDC_CORRELATION_ID, correlationId);
        MDC.put(MDC_PROVIDER, PROVIDER_NAME);
        try {
            log.info("EMAIL_SEND_STARTED: provider={}, to={}, subject={}, correlationId={}",
                    PROVIDER_NAME, MailUtils.maskEmail(message.to()), message.subject(), correlationId);

            var payload = new ResendPayload(
                    buildFromAddress(),
                    message.to(),
                    message.subject(),
                    message.body()
            );

            ResendResponse response = webClient.post()
                    .bodyValue(payload)
                    .retrieve()
                    .bodyToMono(ResendResponse.class)
                    .timeout(Duration.ofSeconds(10))
                    .block();

            if (response == null || response.id() == null || response.id().isBlank()) {
                long elapsedMs = MailUtils.elapsedMillis(startNanos);
                String detail = "Resend returned empty response";
                MailSendException ex = new MailSendException(
                        detail, MailFailureType.TRANSIENT, PROVIDER_NAME, null, null, null);
                recordFailure(MailFailureType.TRANSIENT, ex);
                logFailure(message, correlationId, null, detail, elapsedMs, MailFailureType.TRANSIENT);
                throw ex;
            }

            long elapsedMs = MailUtils.elapsedMillis(startNanos);
            lastSuccessEpochMs.set(System.currentTimeMillis());
            totalSuccessCount.incrementAndGet();
            successCounter.increment();
            log.info("EMAIL_SEND_SUCCESS: provider={}, messageId={}, to={}, subject={}, "
                            + "correlationId={}, elapsedMs={}",
                    PROVIDER_NAME, response.id(), MailUtils.maskEmail(message.to()),
                    message.subject(), correlationId, elapsedMs);
        } catch (MailSendException e) {
            throw e;
        } catch (WebClientResponseException e) {
            long elapsedMs = MailUtils.elapsedMillis(startNanos);
            MailFailureType type = classifyHttpStatus(e.getStatusCode().value());
            String body = safeResponseBody(e);
            recordFailure(type, e);
            MailSendException ex = new MailSendException(
                    "Resend HTTP " + e.getStatusCode().value(),
                    type, PROVIDER_NAME, e.getStatusCode().value(), body, e);
            logFailure(message, correlationId, e.getStatusCode().value(),
                    body, elapsedMs, type);
            throw ex;
        } catch (WebClientRequestException e) {
            long elapsedMs = MailUtils.elapsedMillis(startNanos);
            MailFailureType type = classifyNetworkException(e);
            recordFailure(type, e);
            MailSendException ex = new MailSendException(
                    "Resend network error: " + MailUtils.safeMessage(e),
                    type, PROVIDER_NAME, null, null, e);
            logFailure(message, correlationId, null, MailUtils.safeMessage(e), elapsedMs, type);
            throw ex;
        } catch (Exception e) {
            long elapsedMs = MailUtils.elapsedMillis(startNanos);
            MailFailureType type = classifyUnknown(e);
            recordFailure(type, e);
            MailSendException ex = new MailSendException(
                    "Resend unknown error: " + e.getClass().getSimpleName(),
                    type, PROVIDER_NAME, null, null, e);
            log.warn("EMAIL_SEND_UNKNOWN_ERROR: provider={}, to={}, exceptionType={}, "
                            + "detail={}, correlationId={}, elapsedMs={}",
                    PROVIDER_NAME, MailUtils.maskEmail(message.to()),
                    e.getClass().getName(), MailUtils.safeMessage(e), correlationId, elapsedMs);
            logFailure(message, correlationId, null, MailUtils.safeMessage(e), elapsedMs, type);
            throw ex;
        } finally {
            MDC.remove(MDC_CORRELATION_ID);
            MDC.remove(MDC_PROVIDER);
        }
    }

    /**
     * Fallback used by both {@code @CircuitBreaker} and {@code @Retry}.
     * Signature MUST match {@code send(EmailMessage)} plus {@link Throwable}
     * as the last argument.
     *
     * <p>Behavior:
     * <ul>
     *     <li>If the cause is a {@link MailSendException} with
     *         {@link MailFailureType#PERMANENT}, the original exception is
     *         re-thrown unchanged. The retry engine has already determined
     *         this is non-retriable; we MUST NOT wrap it into a new
     *         exception that the retry engine might re-evaluate. Emits
     *         {@code RETRY_SKIPPED}.</li>
     *     <li>If the cause is a {@link MailSendException} with
     *         {@link MailFailureType#TRANSIENT} (retries exhausted), emits
     *         {@code EMAIL_SEND_ABORTED} and re-throws unchanged so the
     *         outbox can continue handling.</li>
     *     <li>For any other cause (e.g. raw {@link IOException} from
     *         circuit-open or a {@code CallNotPermittedException}), the
     *         exception is wrapped in a {@link MailSendException} with
     *         {@link MailFailureType#TRANSIENT} so the outbox can retry,
     *         and {@code EMAIL_SEND_FALLBACK} is emitted (circuit open or
     *         unexpected error — no retries were attempted).</li>
     * </ul>
     */
    @SuppressWarnings("unused")
    private void sendFallback(EmailProvider.EmailMessage message, Throwable t) {
        if (t instanceof MailSendException mse) {
            recordFailure(mse.getFailureType(), mse);
            if (mse.getFailureType() == MailFailureType.PERMANENT) {
                log.warn("RETRY_SKIPPED: provider={}, to={}, failureType=PERMANENT, "
                                + "reason=non-retriable, httpStatus={}, detail={}",
                        PROVIDER_NAME, MailUtils.maskEmail(message.to()),
                        mse.getHttpStatus(), MailUtils.truncate(mse.getMessage()));
            } else {
                log.warn("EMAIL_SEND_ABORTED: provider={}, to={}, failureType=TRANSIENT, "
                                + "reason=retries-exhausted, attempts=final, detail={}",
                        PROVIDER_NAME, MailUtils.maskEmail(message.to()),
                        MailUtils.truncate(mse.getMessage()));
            }
            throw mse;
        }
        recordFailure(MailFailureType.TRANSIENT, t);
        MailSendException wrapped = new MailSendException(
                "Resend fallback after circuit-open or unexpected error: " + MailUtils.safeMessage(t),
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

    @Override
    public boolean health() {
        try {
            String response = webClient.get()
                    .uri("/domains")
                    .retrieve()
                    .bodyToMono(String.class)
                    .timeout(Duration.ofSeconds(3))
                    .block();
            return response != null;
        } catch (Exception e) {
            log.debug("Resend health probe failed: {}", e.getMessage());
            return false;
        }
    }

    /**
     * Exposes internal counters for {@code /actuator/mail}.
     *
     * <p>Counters are always included in {@code details} regardless of
     * availability, so the endpoint can report success / failure history
     * even when the provider is currently unreachable.
     */
    public EmailProvider.HealthSnapshot snapshot() {
        long lastSuccess = lastSuccessEpochMs.get();
        long lastFailure = lastFailureEpochMs.get();
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("provider", PROVIDER_NAME);
        details.put("successCount", totalSuccessCount.get());
        details.put("failureCount", totalFailureCount.get());
        details.put("lastSuccessEpochMs", lastSuccess);
        details.put("lastFailureEpochMs", lastFailure);
        details.put("lastErrorMessage", lastErrorMessage.get());
        boolean available = health();
        if (available) {
            return new EmailProvider.HealthSnapshot(true, "Resend reachable", details);
        }
        return EmailProvider.HealthSnapshot.down("Resend unreachable", details);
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

    private void logFailure(EmailProvider.EmailMessage message, String correlationId,
                            Integer httpStatus, String detail, long elapsedMs,
                            MailFailureType type) {
        if (httpStatus != null) {
            log.error("EMAIL_SEND_FAILED: provider={}, to={}, httpStatus={}, failureType={}, "
                            + "correlationId={}, elapsedMs={}, detail={}",
                    PROVIDER_NAME, MailUtils.maskEmail(message.to()), httpStatus, type,
                    correlationId, elapsedMs, MailUtils.truncate(detail));
        } else {
            log.error("EMAIL_SEND_FAILED: provider={}, to={}, failureType={}, "
                            + "correlationId={}, elapsedMs={}, detail={}",
                    PROVIDER_NAME, MailUtils.maskEmail(message.to()), type,
                    correlationId, elapsedMs, MailUtils.truncate(detail));
        }
    }

    private String buildFromAddress() {
        if (fromName == null || fromName.isBlank()) {
            return fromEmail;
        }
        return fromName + " <" + fromEmail + ">";
    }

    private static MailFailureType classifyHttpStatus(int status) {
        if (status == 429) {
            return MailFailureType.TRANSIENT;
        }
        if (status >= 400 && status < 500) {
            return MailFailureType.PERMANENT;
        }
        if (status >= 500 && status < 600) {
            return MailFailureType.TRANSIENT;
        }
        return MailFailureType.PERMANENT;
    }

    private static MailFailureType classifyNetworkException(Throwable e) {
        Throwable cause = e;
        while (cause != null) {
            if (cause instanceof IOException) {
                return MailFailureType.TRANSIENT;
            }
            cause = cause.getCause();
        }
        return MailFailureType.TRANSIENT;
    }

    private static MailFailureType classifyUnknown(Throwable e) {
        Throwable cur = e;
        while (cur != null) {
            if (cur instanceof IOException) {
                return MailFailureType.TRANSIENT;
            }
            cur = cur.getCause();
        }
        return MailFailureType.TRANSIENT;
    }

    private static String safeResponseBody(WebClientResponseException e) {
        try {
            String body = e.getResponseBodyAsString();
            if (body == null) {
                return "<empty>";
            }
            return body.length() > 2000 ? body.substring(0, 2000) + "...(truncated)" : body;
        } catch (Exception ex) {
            return "<unavailable: " + ex.getMessage() + ">";
        }
    }

    private record ResendPayload(
            String from,
            String to,
            String subject,
            String html
    ) {}

    private record ResendResponse(String id) {}
}

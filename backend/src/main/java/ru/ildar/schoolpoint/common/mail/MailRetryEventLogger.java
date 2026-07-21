package ru.ildar.schoolpoint.common.mail;

import io.github.resilience4j.retry.Retry;
import io.github.resilience4j.retry.RetryRegistry;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.stereotype.Component;

import java.util.UUID;

/**
 * Subscribes to Resilience4j retry events for the mail provider instances
 * and emits structured {@code RETRY_SCHEDULED} log lines.
 *
 * <p>This complements the {@code RETRY_SKIPPED} log emitted from
 * {@code ResendEmailProvider.sendFallback} so operators can see both
 * sides of the retry decision:
 * <ul>
 *     <li>{@code RETRY_SCHEDULED} — retry IS about to happen
 *         (Resilience4j event, attempt &gt; 0)</li>
 *     <li>{@code RETRY_SKIPPED} — retry is suppressed because the
 *         cause is a {@link MailSendException} with
 *         {@link MailFailureType#PERMANENT}</li>
 * </ul>
 *
 * <p>Correlation IDs are propagated through MDC so {@code RETRY_SCHEDULED}
 * can be matched against the {@code EMAIL_SEND_STARTED} / {@code EMAIL_SEND_FAILED}
 * events of the same logical call.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class MailRetryEventLogger {

    private static final String MDC_CORRELATION_ID = "mailCorrelationId";
    private static final String MDC_PROVIDER = "mailProvider";

    private final RetryRegistry retryRegistry;

    @PostConstruct
    public void wire() {
        register(ResendEmailProvider.PROVIDER_NAME);
        register(SmtpEmailProvider.PROVIDER_NAME);
    }

    private void register(String instanceName) {
        Retry retry;
        try {
            retry = retryRegistry.retry(instanceName);
        } catch (Exception e) {
            log.debug("Retry instance {} not found, skipping event logger", instanceName);
            return;
        }
        retry.getEventPublisher().onRetry(event -> {
            String correlationId = ensureCorrelationId();
            MDC.put(MDC_CORRELATION_ID, correlationId);
            MDC.put(MDC_PROVIDER, instanceName);
            try {
                Throwable last = event.getLastThrowable();
                MailFailureType failureType = classify(last);
                log.info("RETRY_SCHEDULED: provider={}, failureType={}, attempt={}, "
                                + "waitDurationMs={}, correlationId={}, reason={}",
                        instanceName,
                        failureType,
                        event.getNumberOfRetryAttempts(),
                        event.getWaitInterval().toMillis(),
                        correlationId,
                        last == null ? "null" : MailUtils.truncate(last.getMessage()));
            } finally {
                MDC.remove(MDC_CORRELATION_ID);
                MDC.remove(MDC_PROVIDER);
            }
        });
    }

    private static MailFailureType classify(Throwable t) {
        Throwable cause = t;
        while (cause != null) {
            if (cause instanceof MailSendException mse) {
                return mse.getFailureType();
            }
            cause = cause.getCause();
        }
        return MailFailureType.TRANSIENT;
    }

    private static String ensureCorrelationId() {
        String existing = MDC.get(MDC_CORRELATION_ID);
        if (existing != null && !existing.isBlank()) {
            return existing;
        }
        return UUID.randomUUID().toString();
    }
}

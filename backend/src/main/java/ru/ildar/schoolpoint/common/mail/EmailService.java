package ru.ildar.schoolpoint.common.mail;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.stereotype.Service;

/**
 * Business-facing email service.
 *
 * <p>Decoupled from any specific email provider — delegates to the active
 * {@link EmailProvider} selected by {@link EmailProviderFactory}. Business
 * code is provider-agnostic: switching from Resend to SMTP (or any future
 * provider) only requires changing {@code app.mail.provider}.
 *
 * <p>All send operations emit structured logs with the {@code EMAIL_SEND_*}
 * tags defined by the email subsystem contract. Email addresses are always
 * masked before logging. Correlation IDs are propagated through MDC for
 * end-to-end traceability.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class EmailService {

    private static final String MDC_CORRELATION_ID = "mailCorrelationId";
    private static final String MDC_PROVIDER = "mailProvider";

    private final EmailProviderFactory providerFactory;

    /**
     * Sends an email to the specified recipient.
     *
     * <p>Errors are propagated to the caller as {@link MailSendException}.
     * The {@link MailFailureType} on the exception determines whether the
     * outbox will retry the event or dead-letter it.
     *
     * @param to      recipient email address
     * @param subject email subject line
     * @param body    HTML body
     */
    public void send(String to, String subject, String body) {
        EmailProvider provider = providerFactory.active();
        String correlationId = ensureCorrelationId();
        MDC.put(MDC_CORRELATION_ID, correlationId);
        MDC.put(MDC_PROVIDER, provider.providerName());
        try {
            log.info("EMAIL_SERVICE_DISPATCH: provider={}, to={}, subject={}, correlationId={}",
                    provider.providerName(), maskEmail(to), subject, correlationId);
            log.info("[EMAIL_DEBUG] EmailService.send: provider={}, providerClass={}, "
                            + "to={}, subject={}, bodyLength={}, correlationId={}",
                    provider.providerName(), provider.getClass().getSimpleName(),
                    maskEmail(to), subject, body.length(), correlationId);
            log.info("[EMAIL_DEBUG] Delegating to EmailProvider.send()");
            provider.send(new EmailProvider.EmailMessage(to, subject, body));
            log.info("[EMAIL_DEBUG] EmailProvider.send() returned (no exception)");
        } catch (Exception e) {
            log.error("[EMAIL_DEBUG] EmailProvider.send() threw exception: provider={}, to={}, "
                            + "exceptionType={}, message={}",
                    provider.providerName(), maskEmail(to),
                    e.getClass().getName(), e.getMessage(), e);
            throw e;
        } finally {
            MDC.remove(MDC_CORRELATION_ID);
            MDC.remove(MDC_PROVIDER);
        }
    }

    private static String ensureCorrelationId() {
        String existing = MDC.get(MDC_CORRELATION_ID);
        if (existing != null && !existing.isBlank()) {
            return existing;
        }
        return MailUtils.ensureCorrelationId(MDC_CORRELATION_ID);
    }

    private static String maskEmail(String email) {
        return MailUtils.maskEmail(email);
    }
}

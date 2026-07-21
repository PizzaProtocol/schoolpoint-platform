package ru.ildar.schoolpoint.auth.event.listener;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.auth.event.outbox.EmailChangeRequestedPayload;
import ru.ildar.schoolpoint.common.mail.EmailService;
import ru.ildar.schoolpoint.common.mail.EmailTemplateService;
import ru.ildar.schoolpoint.common.mail.MailProperties;

import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;

@Slf4j
@Component
@RequiredArgsConstructor
public class EmailChangeRequestedEventListener {

    private static final DateTimeFormatter DATE_FORMATTER = DateTimeFormatter.ofPattern("dd.MM.yyyy HH:mm");

    private final EmailService emailService;
    private final EmailTemplateService emailTemplateService;
    private final MailProperties mailProperties;

    @EventListener
    public void handleEmailChangeRequestedEvent(EmailChangeRequestedPayload payload) {
        Long userId = payload.userId();
        String newEmail = payload.newEmail();
        String currentEmail = payload.currentEmail();
        String token = payload.token();
        String requestTime = ZonedDateTime.now(ZoneId.of("Europe/Moscow")).format(DATE_FORMATTER);

        log.info("EMAIL_CHANGE_REQUESTED_EVENT: userId={}, newEmail={}", userId, maskEmail(newEmail));
        log.info("[EMAIL_DEBUG] EmailChangeRequestedEventListener.handleEmailChangeRequestedEvent: "
                + "userId={}, newEmail={}, hasCurrentEmail={}",
                userId, maskEmail(newEmail), currentEmail != null && !currentEmail.isBlank());

        String confirmationUrl = mailProperties.frontendUrl() + "/email-confirmation?token=" + token;
        log.info("[EMAIL_DEBUG] Confirmation URL built: {} chars, frontendUrl={}",
                confirmationUrl.length(), maskUrl(mailProperties.frontendUrl()));

        try {
            log.info("[EMAIL_DEBUG] Sending verification email to: {}", maskEmail(newEmail));
            String htmlContent = emailTemplateService.buildEmailChangeConfirmationTemplate(newEmail, confirmationUrl);
            log.info("[EMAIL_DEBUG] Email template rendered, htmlLength={}", htmlContent.length());

            log.info("[EMAIL_DEBUG] Delegating to EmailService for verification email");
            emailService.send(newEmail, "Подтверждение смены Email", htmlContent);
            log.info("[EMAIL_DEBUG] EmailService.send() returned for verification email (no exception)");

            log.info("EMAIL_CHANGE_CONFIRMATION_SENT: userId={}, newEmail={}", userId, maskEmail(newEmail));
        } catch (ru.ildar.schoolpoint.common.mail.MailSendException mse) {
            log.error("[EMAIL_DEBUG] EmailService.send() threw MailSendException for verification email: "
                            + "userId={}, newEmail={}, failureType={}, provider={}, httpStatus={}, detail={}",
                    userId, maskEmail(newEmail), mse.getFailureType(),
                    mse.getProvider(), mse.getHttpStatus(),
                    mse.getMessage() == null ? "<null>" : truncate(mse.getMessage(), 500), mse);
            throw mse;
        } catch (Exception e) {
            log.error("[EMAIL_DEBUG] EmailService.send() threw unexpected exception for verification email: "
                            + "userId={}, newEmail={}, exceptionType={}, message={}",
                    userId, maskEmail(newEmail), e.getClass().getName(), e.getMessage(), e);
            throw e;
        }

        if (currentEmail != null && !currentEmail.isBlank()) {
            try {
                log.info("[EMAIL_DEBUG] Sending notification email to old address: {}", maskEmail(currentEmail));
                String oldHtmlContent = emailTemplateService.buildEmailChangeNotificationOldTemplate(
                        currentEmail, newEmail, requestTime);
                emailService.send(currentEmail, "Уведомление о смене Email", oldHtmlContent);
                log.info("[EMAIL_DEBUG] EmailService.send() returned for old-email notification (no exception)");

                log.info("EMAIL_CHANGE_NOTIFICATION_SENT: userId={}, currentEmail={}", userId, maskEmail(currentEmail));
            } catch (ru.ildar.schoolpoint.common.mail.MailSendException mse) {
                log.error("[EMAIL_DEBUG] EmailService.send() threw MailSendException for old-email notification: "
                                + "userId={}, currentEmail={}, failureType={}, provider={}, detail={}",
                        userId, maskEmail(currentEmail), mse.getFailureType(),
                        mse.getProvider(),
                        mse.getMessage() == null ? "<null>" : truncate(mse.getMessage(), 500), mse);
            } catch (Exception e) {
                log.error("[EMAIL_DEBUG] EmailService.send() threw unexpected exception for old-email notification: "
                                + "userId={}, currentEmail={}, exceptionType={}, message={}",
                        userId, maskEmail(currentEmail), e.getClass().getName(), e.getMessage(), e);
            }
        }
    }

    private static String maskEmail(String email) {
        if (email == null || email.isEmpty()) {
            return "***";
        }
        int atIndex = email.indexOf('@');
        if (atIndex <= 0) {
            return "***";
        }
        String localPart = email.substring(0, atIndex);
        String domain = email.substring(atIndex);
        if (localPart.length() <= 2) {
            return "***" + domain;
        }
        return localPart.charAt(0) + "***" + localPart.charAt(localPart.length() - 1) + domain;
    }

    private static String maskUrl(String url) {
        if (url == null || url.isBlank()) {
            return "***";
        }
        int schemeEnd = url.indexOf("://");
        if (schemeEnd < 0) {
            return "***";
        }
        return url.substring(0, schemeEnd + 3) + "***";
    }

    private static String truncate(String s, int max) {
        if (s == null) {
            return "<null>";
        }
        return s.length() <= max ? s : s.substring(0, max) + "...(truncated)";
    }
}

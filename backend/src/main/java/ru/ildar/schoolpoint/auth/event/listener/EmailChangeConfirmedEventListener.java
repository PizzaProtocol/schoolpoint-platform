package ru.ildar.schoolpoint.auth.event.listener;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.auth.event.outbox.EmailChangeConfirmedPayload;
import ru.ildar.schoolpoint.common.mail.EmailService;
import ru.ildar.schoolpoint.common.mail.EmailTemplateService;

import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;

@Slf4j
@Component
@RequiredArgsConstructor
public class EmailChangeConfirmedEventListener {

    private static final DateTimeFormatter DATE_FORMATTER = DateTimeFormatter.ofPattern("dd.MM.yyyy HH:mm");

    private final EmailService emailService;
    private final EmailTemplateService emailTemplateService;

    @EventListener
    public void handleEmailChangeConfirmedEvent(EmailChangeConfirmedPayload payload) {
        Long userId = payload.userId();
        String oldEmail = payload.oldEmail();
        String newEmail = payload.newEmail();
        String changeDate = ZonedDateTime.now(ZoneId.of("Europe/Moscow")).format(DATE_FORMATTER);

        log.info("EMAIL_CHANGE_CONFIRMED_EVENT: userId={}, oldEmail={}, newEmail={}",
                userId, maskEmail(oldEmail), maskEmail(newEmail));

        if (oldEmail != null && !oldEmail.isBlank()) {
            String oldHtmlContent = emailTemplateService.buildEmailChangeSuccessOldTemplate(
                    oldEmail, newEmail, changeDate);
            emailService.send(oldEmail, "Email учетной записи изменен", oldHtmlContent);
            log.info("EMAIL_CHANGE_NOTIFIED_OLD: userId={}, oldEmail={}", userId, maskEmail(oldEmail));
        }

        String newHtmlContent = emailTemplateService.buildEmailChangeSuccessNewTemplate(
                oldEmail, newEmail, changeDate);
        emailService.send(newEmail, "Смена Email успешно завершена", newHtmlContent);
        log.info("EMAIL_CHANGE_NOTIFIED_NEW: userId={}, newEmail={}", userId, maskEmail(newEmail));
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
}

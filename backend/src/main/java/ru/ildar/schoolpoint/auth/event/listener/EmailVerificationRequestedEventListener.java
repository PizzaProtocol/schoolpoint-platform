package ru.ildar.schoolpoint.auth.event.listener;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.auth.event.outbox.EmailVerificationRequestedPayload;
import ru.ildar.schoolpoint.common.mail.EmailService;
import ru.ildar.schoolpoint.common.mail.EmailTemplateService;
import ru.ildar.schoolpoint.common.mail.MailProperties;

@Slf4j
@Component
@RequiredArgsConstructor
public class EmailVerificationRequestedEventListener {

    private final EmailService emailService;
    private final EmailTemplateService emailTemplateService;
    private final MailProperties mailProperties;

    @EventListener
    public void handleEmailVerificationRequested(EmailVerificationRequestedPayload payload) {
        Long userId = payload.userId();
        String email = payload.email();
        String token = payload.token();

        String verificationUrl = mailProperties.frontendUrl() + "/verify-email?token=" + token;

        log.info("EMAIL_VERIFICATION_SENT: userId={}, email={}", userId, maskEmail(email));

        String htmlContent = emailTemplateService.buildEmailVerificationTemplate(email, verificationUrl);
        emailService.send(email, "Подтверждение адреса электронной почты", htmlContent);
    }

    private static String maskEmail(String email) {
        if (email == null || email.isEmpty()) return "***";
        int atIndex = email.indexOf('@');
        if (atIndex <= 0) return "***";
        String localPart = email.substring(0, atIndex);
        String domain = email.substring(atIndex);
        if (localPart.length() <= 2) return "***" + domain;
        return localPart.charAt(0) + "***" + localPart.charAt(localPart.length() - 1) + domain;
    }
}

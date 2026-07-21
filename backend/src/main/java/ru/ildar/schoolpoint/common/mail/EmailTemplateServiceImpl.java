package ru.ildar.schoolpoint.common.mail;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.thymeleaf.context.Context;
import org.thymeleaf.spring6.SpringTemplateEngine;

@Service
@RequiredArgsConstructor
public class EmailTemplateServiceImpl implements EmailTemplateService {

    private final SpringTemplateEngine templateEngine;

    @Override
    public String buildEmailChangeConfirmationTemplate(String newEmail, String confirmationUrl) {
        Context context = new Context();
        context.setVariable("newEmail", newEmail);
        context.setVariable("confirmationUrl", confirmationUrl);
        return templateEngine.process("email/email-change-confirmation", context);
    }

    @Override
    public String buildEmailChangeNotificationOldTemplate(String currentEmail, String newEmail, String requestTime) {
        Context context = new Context();
        context.setVariable("currentEmail", currentEmail);
        context.setVariable("newEmail", newEmail);
        context.setVariable("requestTime", requestTime);
        return templateEngine.process("email/email-change-notification-old", context);
    }

    @Override
    public String buildEmailChangeSuccessOldTemplate(String oldEmail, String newEmail, String changeDate) {
        Context context = new Context();
        context.setVariable("oldEmail", oldEmail);
        context.setVariable("newEmail", newEmail);
        context.setVariable("changeDate", changeDate);
        return templateEngine.process("email/email-change-success-old", context);
    }

    @Override
    public String buildEmailChangeSuccessNewTemplate(String oldEmail, String newEmail, String changeDate) {
        Context context = new Context();
        context.setVariable("oldEmail", oldEmail);
        context.setVariable("newEmail", newEmail);
        context.setVariable("changeDate", changeDate);
        return templateEngine.process("email/email-change-success-new", context);
    }

    @Override
    public String buildEmailVerificationTemplate(String email, String verificationUrl) {
        Context context = new Context();
        context.setVariable("email", email);
        context.setVariable("verificationUrl", verificationUrl);
        return templateEngine.process("email/email-verification", context);
    }

    @Override
    public String buildSystemAdminInvitationTemplate(String displayName, String username, String tempPassword, String loginUrl) {
        Context context = new Context();
        context.setVariable("displayName", displayName);
        context.setVariable("username", username);
        context.setVariable("tempPassword", tempPassword);
        context.setVariable("loginUrl", loginUrl);
        return templateEngine.process("email/system-admin-invitation", context);
    }

    @Override
    public String buildSystemAdminSetPasswordTemplate(String displayName, String username, String setPasswordUrl) {
        Context context = new Context();
        context.setVariable("displayName", displayName);
        context.setVariable("username", username);
        context.setVariable("setPasswordUrl", setPasswordUrl);
        return templateEngine.process("email/system-admin-set-password", context);
    }

    @Override
    public String buildStaffPasswordResetTemplate(String username, String tempPassword) {
        Context context = new Context();
        context.setVariable("username", username);
        context.setVariable("tempPassword", tempPassword);
        return templateEngine.process("email/staff-password-reset", context);
    }

    @Override
    public String buildPasswordResetTemplate(String displayName, String resetUrl, long expirationHours) {
        Context context = new Context();
        context.setVariable("displayName", displayName);
        context.setVariable("resetUrl", resetUrl);
        context.setVariable("expirationHours", expirationHours);
        return templateEngine.process("email/password-reset", context);
    }
}

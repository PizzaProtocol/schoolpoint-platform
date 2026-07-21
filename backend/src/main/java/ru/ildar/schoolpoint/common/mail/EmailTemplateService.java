package ru.ildar.schoolpoint.common.mail;

public interface EmailTemplateService {

    String buildEmailChangeConfirmationTemplate(String newEmail, String confirmationUrl);

    String buildEmailChangeNotificationOldTemplate(String currentEmail, String newEmail, String requestTime);

    String buildEmailChangeSuccessOldTemplate(String oldEmail, String newEmail, String changeDate);

    String buildEmailChangeSuccessNewTemplate(String oldEmail, String newEmail, String changeDate);

    String buildEmailVerificationTemplate(String email, String verificationUrl);

    String buildSystemAdminInvitationTemplate(String displayName, String username, String tempPassword, String loginUrl);

    String buildSystemAdminSetPasswordTemplate(String displayName, String username, String setPasswordUrl);

    String buildStaffPasswordResetTemplate(String username, String tempPassword);

    String buildPasswordResetTemplate(String displayName, String resetUrl, long expirationHours);
}

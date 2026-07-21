package ru.ildar.schoolpoint.systemadmin.event;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.common.mail.EmailService;
import ru.ildar.schoolpoint.common.mail.EmailTemplateService;

@Component
@RequiredArgsConstructor
@Slf4j
public class SystemAdminInvitationEventListener {

    private final EmailService emailService;
    private final EmailTemplateService emailTemplateService;

    @EventListener
    public void handleSystemAdminInvitation(SystemAdminInvitationPayload payload) {
        String setPasswordUrl = payload.frontendUrl() + "/set-password?token=" + payload.activationToken();
        String body = emailTemplateService.buildSystemAdminInvitationTemplate(
            payload.displayName(),
            payload.username(),
            payload.tempPassword(),
            setPasswordUrl
        );
        emailService.send(payload.email(), "Welcome to SchoolPoint - System Admin Access", body);
        log.info("SYSTEM_ADMIN_INVITATION_EMAIL: userId={}, email={}", payload.userId(), payload.email());
    }
}

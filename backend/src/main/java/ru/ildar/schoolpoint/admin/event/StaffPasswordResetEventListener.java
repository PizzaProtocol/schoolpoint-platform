package ru.ildar.schoolpoint.admin.event;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import ru.ildar.schoolpoint.common.mail.EmailService;
import ru.ildar.schoolpoint.common.mail.EmailTemplateService;

@Component
@RequiredArgsConstructor
@Slf4j
public class StaffPasswordResetEventListener {

    private final EmailService emailService;
    private final EmailTemplateService emailTemplateService;

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void handleStaffPasswordReset(StaffPasswordResetEvent event) {
        String hash = Integer.toHexString(System.identityHashCode(this));
        log.info("STAFF_PASSWORD_RESET_EMAIL_SEND userId={} eventId={} email={} listenerHash={} timestamp={}",
                event.userId(), event.eventId(), event.email(), hash, event.occurredAt());

        String displayName = event.displayName() != null ? event.displayName() : event.username();
        String emailBody = emailTemplateService.buildStaffPasswordResetTemplate(displayName, event.rawPassword());
        emailService.send(event.email(), "Сброс пароля SchoolPoint", emailBody);

        log.info("STAFF_PASSWORD_RESET_EMAIL_DONE userId={} eventId={}", event.userId(), event.eventId());
    }
}

package ru.ildar.schoolpoint.media.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.service.AuditPublisher;
import ru.ildar.schoolpoint.audit.service.AuditCommand;
import ru.ildar.schoolpoint.audit.model.AuditContext;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.StringAuditDetails;
import ru.ildar.schoolpoint.auth.model.CurrentUser;

import java.util.Collections;
import java.util.List;

@Service
@RequiredArgsConstructor
public class MediaAssetConflictAuditService {

    private final AuditPublisher auditPublisher;

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void persistConflictAudit(Long fileId, String storageKey, String reason, int references, String details, CurrentUser currentUser) {
        AuditCommand command = new AuditCommand(
                AuditEventType.MEDIA_ASSET_DELETE_FAILED,
                "MEDIA_ASSET",
                String.valueOf(fileId),
                null,
                storageKey,
                new StringAuditDetails("reason=" + reason + ";references=" + references + (details != null ? ";details=" + details : "")),
                currentUser != null ? currentUser.userId() : null,
                currentUser != null ? currentUser.username() : null,
                currentUser != null ? currentUser.displayName() : null,
                currentUser != null ? List.copyOf(currentUser.roles() != null ? currentUser.roles() : Collections.emptyList()) : Collections.emptyList()
        );
        AuditContext context = currentUser != null ? AuditContext.user(currentUser) : AuditContext.system();
        auditPublisher.publishFailure(command, context);
    }
}

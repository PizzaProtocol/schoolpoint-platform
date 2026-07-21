package ru.ildar.schoolpoint.developer.controller;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.StringAuditDetails;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.developer.annotation.DevelopmentComponent;
import ru.ildar.schoolpoint.developer.config.DeveloperProperties;
import ru.ildar.schoolpoint.developer.dto.DeveloperSessionStatus;
import ru.ildar.schoolpoint.developer.service.DeveloperSessionService;

@DevelopmentComponent
@RestController
@RequestMapping("/api/dev/session")
public class DeveloperSessionController {

    private static final Logger log = LoggerFactory.getLogger(DeveloperSessionController.class);

    private final DeveloperSessionService sessionService;
    private final DeveloperProperties properties;
    private final Audit audit;

    public DeveloperSessionController(DeveloperSessionService sessionService,
                                       DeveloperProperties properties,
                                       Audit audit) {
        this.sessionService = sessionService;
        this.properties = properties;
        this.audit = audit;
    }

    @GetMapping
    public ResponseEntity<DeveloperSessionStatus> status() {
        return ResponseEntity.ok(DeveloperSessionStatus.from(sessionService.currentSession()));
    }

    @PostMapping("/enable")
    public ResponseEntity<DeveloperSessionStatus> enable(CurrentUser currentUser) {
        log.info("[DEV_SESSION] Enable requested by user={}", currentUser.userId());

        if (!properties.enabled()) {
            audit.record()
                .custom(AuditEventType.DEVELOPER_SESSION_ENABLE_FAILED, "DEVELOPER_SESSION", null,
                    currentUser.username(), new StringAuditDetails("development disabled"))
                .by(currentUser)
                .commit();
            return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(new DeveloperSessionStatus(false, null, null, 0));
        }

        if (sessionService.isActive()) {
            audit.record()
                .custom(AuditEventType.DEVELOPER_SESSION_ENABLE_FAILED, "DEVELOPER_SESSION", null,
                    currentUser.username(), new StringAuditDetails("session already active"))
                .by(currentUser)
                .commit();
            return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(DeveloperSessionStatus.from(sessionService.currentSession()));
        }

        sessionService.enable(currentUser.username());
        var session = sessionService.currentSession();

        audit.record()
            .custom(AuditEventType.DEVELOPER_SESSION_ENABLED, "DEVELOPER_SESSION", null,
                currentUser.username(), new StringAuditDetails("timeout=" + properties.sessionTimeout()))
            .by(currentUser)
            .commit();

        log.info("[DEV_SESSION] Enabled for user={}, expires={}", currentUser.userId(), session.expiresAt());
        return ResponseEntity.ok(DeveloperSessionStatus.from(session));
    }

    @PostMapping("/disable")
    public ResponseEntity<Void> disable(CurrentUser currentUser) {
        log.info("[DEV_SESSION] Disable requested by user={}", currentUser.userId());

        sessionService.disable();

        audit.record()
            .custom(AuditEventType.DEVELOPER_SESSION_DISABLED, "DEVELOPER_SESSION", null,
                currentUser.username(), new StringAuditDetails("manual disable"))
            .by(currentUser)
            .commit();

        log.info("[DEV_SESSION] Disabled by user={}", currentUser.userId());
        return ResponseEntity.noContent().build();
    }
}

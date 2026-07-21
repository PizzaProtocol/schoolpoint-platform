package ru.ildar.schoolpoint.systemadmin.component;

import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.SystemHealthDetails;
import ru.ildar.schoolpoint.systemadmin.model.SystemHealthStatus;
import ru.ildar.schoolpoint.systemadmin.service.SystemHealthService;

/**
 * Startup health check that evaluates SYSTEM_ADMIN availability immediately
 * after the application context is fully initialized.
 *
 * <p><b>Lifecycle:</b> Listens for {@link ApplicationReadyEvent}, which fires
 * after the Spring context is fully initialized and all
 * {@code ApplicationRunner}/{@code CommandLineRunner} beans have executed.
 * This guarantees that the database, Flyway migrations, and all services are
 * available before this check runs.
 *
 * <p><b>Behavior:</b>
 * <ul>
 *   <li>{@link SystemHealthStatus#CRITICAL} — {@code log.error} + audit failure.
 *       Indicates zero active SYSTEM_ADMIN accounts (platform cannot operate).</li>
 *   <li>{@link SystemHealthStatus#WARNING} — {@code log.warn} + audit failure.
 *       Indicates exactly one active SYSTEM_ADMIN (no redundancy).</li>
 *   <li>{@link SystemHealthStatus#HEALTHY} — {@code log.info}. No audit event.
 *       Indicates two or more active SYSTEM_ADMIN accounts.</li>
     *   <li>Any unrecognized status — {@code log.warn}. Audit event created.
 *       Protects against future enum extensions.</li>
 * </ul>
 *
 * <p><b>Fault tolerance:</b> Audit operations are isolated via
 * {@link #safeAudit(AuditEventType, String)} so that a failing audit service
 * (e.g. temporary database unavailability) never prevents application startup
 * or suppresses health check logging.
 *
 * <p><b>Idempotency:</b> This listener fires exactly once per application context
 * lifecycle. It does not run during {@code @SpringBootTest} integration tests
 * that use mock web environments (no real server port).
 */
@Component
@Slf4j
public class SystemAdminHealthStartupCheck {

    private static final String SYSTEM_ACTOR = "system";


    private final SystemHealthService systemHealthService;
    private final Audit audit;

    /**
     * @param systemHealthService  provides SYSTEM_ADMIN availability evaluation
     * @param audit         publishes health audit events (failures are isolated)
     */
    public SystemAdminHealthStartupCheck(SystemHealthService systemHealthService,
                                         Audit audit) {
        this.systemHealthService = systemHealthService;
        this.audit = audit;
    }

    /**
     * Evaluates SYSTEM_ADMIN health at startup and logs/audits the result.
     *
     * <p>This method never throws. Any audit service failure is caught and logged
     * at WARN level so that application startup is never blocked by a health check.
     */
    @EventListener(ApplicationReadyEvent.class)
    public void onApplicationReady() {
        SystemHealthStatus status = systemHealthService.getStatus();

        switch (status) {
            case CRITICAL -> {
                log.error("[SYSTEM_HEALTH] CRITICAL: no active SYSTEM_ADMIN accounts detected");
                safeAudit(AuditEventType.SYSTEM_HEALTH_CRITICAL,
                        "No active SYSTEM_ADMIN accounts detected. Recovery mode is active.");
            }
            case WARNING -> {
                log.warn("[SYSTEM_HEALTH] WARNING: only one active SYSTEM_ADMIN account detected");
                safeAudit(AuditEventType.SYSTEM_HEALTH_WARNING,
                        "Only one active SYSTEM_ADMIN account detected.");
            }
            case HEALTHY ->
                log.info("[SYSTEM_HEALTH] HEALTHY: at least 2 active SYSTEM_ADMIN accounts detected");
            default -> {
                log.warn("[SYSTEM_HEALTH] UNKNOWN_STATUS: {} — no action taken", status);
                safeAudit(AuditEventType.SYSTEM_HEALTH_WARNING,
                        "Unrecognized health status: " + status);
            }
        }
    }

    /**
     * Persists a health audit event. Any failure is caught and logged at WARN level
     * so that a temporary audit service outage does not block application startup
     * or suppress the health check log output.
     *
     * @param eventType  the audit event type
     * @param details    human-readable description
     */
    private void safeAudit(AuditEventType eventType, String message) {
        try {
            SystemHealthDetails healthDetails = eventType == AuditEventType.SYSTEM_HEALTH_CRITICAL
                    ? SystemHealthDetails.critical(message)
                    : SystemHealthDetails.warning(message);
            audit.record()
                .custom(eventType, "SYSTEM", null, "Platform", healthDetails)
                .commit();
        } catch (RuntimeException e) {
            log.warn("[SYSTEM_HEALTH] Failed to persist audit event: type={}, details={}",
                    eventType, message, e);
        }
    }
}
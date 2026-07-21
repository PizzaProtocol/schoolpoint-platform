package ru.ildar.schoolpoint.audit.model;

import ru.ildar.schoolpoint.audit.service.AuditCommand;

import java.time.Instant;
import java.util.UUID;

public record AuditEventRecord(
    UUID eventId,
    AuditCommand command,
    AuditContext context,
    AuditResult result,
    Instant occurredAt
) {
    public static AuditEventRecord create(
            AuditCommand command, AuditContext context, AuditResult result) {
        return new AuditEventRecord(
            UUID.randomUUID(),
            command,
            context,
            result,
            Instant.now()
        );
    }
}

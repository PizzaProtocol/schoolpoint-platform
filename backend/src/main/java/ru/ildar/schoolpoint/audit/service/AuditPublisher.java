package ru.ildar.schoolpoint.audit.service;

import ru.ildar.schoolpoint.audit.event.AuditDomainEvent;
import ru.ildar.schoolpoint.audit.model.AuditContext;

public interface AuditPublisher {

    void publishSuccess(AuditDomainEvent event);

    void publishFailure(AuditCommand command, AuditContext context);
}

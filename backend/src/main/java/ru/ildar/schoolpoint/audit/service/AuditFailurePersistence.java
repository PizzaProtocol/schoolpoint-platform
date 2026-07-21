package ru.ildar.schoolpoint.audit.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.audit.model.AuditContext;

@Service
public class AuditFailurePersistence {

    private static final Logger log = LoggerFactory.getLogger(AuditFailurePersistence.class);

    private final AuditPublisher auditPublisher;

    public AuditFailurePersistence(AuditPublisher auditPublisher) {
        this.auditPublisher = auditPublisher;
    }

    public void persist(AuditCommand command, AuditContext context) {
        auditPublisher.publishFailure(command, context);
    }
}

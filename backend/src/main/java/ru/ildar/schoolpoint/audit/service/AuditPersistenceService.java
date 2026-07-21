package ru.ildar.schoolpoint.audit.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.audit.entity.AuditEventEntity;
import ru.ildar.schoolpoint.audit.event.AuditDomainEvent;
import ru.ildar.schoolpoint.audit.model.ResourceType;

@Service
public class AuditPersistenceService {

    private static final Logger log = LoggerFactory.getLogger(AuditPersistenceService.class);

    private final AuditPublisher auditPublisher;

    public AuditPersistenceService(AuditPublisher auditPublisher) {
        this.auditPublisher = auditPublisher;
    }

    public void persist(AuditDomainEvent domainEvent) {
        ResourceType resourceType = AuditEventEntity.resolveResourceType(domainEvent.resourceType());
        if (resourceType == ResourceType.UNKNOWN && domainEvent.resourceType() != null) {
            log.warn("AUDIT_UNKNOWN_RESOURCE_TYPE targetType={}", domainEvent.resourceType());
        }
        auditPublisher.publishSuccess(domainEvent);
    }
}

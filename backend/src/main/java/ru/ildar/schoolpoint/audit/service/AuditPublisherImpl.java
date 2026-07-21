package ru.ildar.schoolpoint.audit.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.entity.AuditEventEntity;
import ru.ildar.schoolpoint.audit.event.AuditDomainEvent;
import ru.ildar.schoolpoint.audit.model.AuditContext;
import ru.ildar.schoolpoint.audit.model.AuditEventRecord;
import ru.ildar.schoolpoint.audit.model.AuditResult;
import ru.ildar.schoolpoint.audit.repository.AuditEventRepository;

@Service
public class AuditPublisherImpl implements AuditPublisher {

    private static final Logger log = LoggerFactory.getLogger(AuditPublisherImpl.class);

    private final AuditHashChainService hashChainService;
    private final AuditEventRepository repository;

    public AuditPublisherImpl(AuditHashChainService hashChainService,
                               AuditEventRepository repository) {
        this.hashChainService = hashChainService;
        this.repository = repository;
    }

    @Override
    public void publishSuccess(AuditDomainEvent event) {
        AuditCommand command = toCommand(event);
        AuditContext context = resolveContext(event);
        persist(command, context, AuditResult.SUCCESS);
    }

    @Override
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void publishFailure(AuditCommand command, AuditContext context) {
        persist(command, context, AuditResult.FAILURE);
    }

    private void persist(AuditCommand command, AuditContext context, AuditResult result) {
        AuditEventRecord record = AuditEventRecord.create(command, context, result);
        AuditEventEntity entity = AuditEventEntity.from(record, hashChainService);
        repository.save(entity);

        log.debug("AUDIT_PERSISTED eventType={} targetType={} actor={}",
            command.eventType(), command.targetType(), context.actorUsername());
    }

    private static AuditCommand toCommand(AuditDomainEvent event) {
        return new AuditCommand(
            event.eventType(),
            event.resourceType(),
            event.resourceId(),
            null,
            event.resourceName(),
            event.details(),
            event.actorId(),
            event.actorUsername(),
            event.actorDisplayName(),
            event.actorRoles()
        );
    }

    private static AuditContext resolveContext(AuditDomainEvent event) {
        return new AuditContext(
            event.actorId(),
            event.actorUsername(),
            event.actorDisplayName(),
            event.actorRoles(),
            null, null, null, null
        );
    }
}

package ru.ildar.schoolpoint.audit.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.event.AuditDomainEvent;
import ru.ildar.schoolpoint.audit.model.AuditResult;

/**
 * Фасад бизнес-уровня для публикации событий аудита.
 *
 * <p>Не содержит логики преобразования или сохранения.
 * <ul>
 *   <li>{@link #logSuccess(AuditCommand)} — публикует доменное событие,
 *       которое обрабатывается {@link AuditEventListener} и сохраняется
 *       через {@link AuditPersistenceService}.</li>
 *   <li>{@link #logFailure(AuditCommand)} — сохраняет запись о неудачной
 *       операции напрямую через {@link AuditPersistenceService}
 *       в отдельной транзакции.</li>
 * </ul>
 */
@Service
@Slf4j
public class AuditServiceImpl implements AuditService {

    private final ApplicationEventPublisher eventPublisher;
    private final AuditPersistenceService persistenceService;

    public AuditServiceImpl(ApplicationEventPublisher eventPublisher,
                            AuditPersistenceService persistenceService) {
        this.eventPublisher = eventPublisher;
        this.persistenceService = persistenceService;
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void logSuccess(AuditCommand command) {
        AuditDomainEvent event = AuditDomainEvent.from(command, AuditResult.SUCCESS);
        eventPublisher.publishEvent(event);

        log.debug("AUDIT_PUBLISHED eventType={} targetType={} targetId={}",
            command.eventType(), command.targetType(), command.targetId());
    }

    @Override
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void logFailure(AuditCommand command) {
        AuditDomainEvent event = AuditDomainEvent.from(command, AuditResult.FAILURE);
        persistenceService.persist(event);

        log.info("AUDIT_FAILURE_WRITTEN eventType={} targetType={} targetId={}",
            command.eventType(), command.targetType(), command.targetId());
    }
}

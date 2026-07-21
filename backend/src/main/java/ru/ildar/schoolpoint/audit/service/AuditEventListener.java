package ru.ildar.schoolpoint.audit.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import ru.ildar.schoolpoint.audit.event.AuditDomainEvent;
import ru.ildar.schoolpoint.audit.exception.AuditException;

/**
 * Обработчик доменных событий аудита.
 *
 * <p>Получает {@link AuditDomainEvent} от {@code AuditEventComposer},
 * делегирует сохранение в {@link AuditPersistenceService}.
 *
 * <p>Не содержит логики преобразования или персистентности —
 * вся работа по сохранению вынесена в специализированный сервис.
 *
 * <p>Бизнес-сервисы ничего не знают про этот класс.
 */
@Component
@Slf4j
public class AuditEventListener {

    private final AuditPersistenceService persistenceService;

    public AuditEventListener(AuditPersistenceService persistenceService) {
        this.persistenceService = persistenceService;
    }

    /**
     * Обрабатывает доменное событие аудита после успешного commit бизнес-транзакции.
     * Работает в отдельной транзакции, чтобы не откатывать бизнес-данные.
     */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void handleDomainEvent(AuditDomainEvent domainEvent) {
        try {
            persistenceService.persist(domainEvent);

            log.debug("AUDIT_DOMAIN_EVENT_PERSISTED eventType={} resourceType={} resourceId={}",
                domainEvent.eventType(), domainEvent.resourceType(), domainEvent.resourceId());
        } catch (AuditException e) {
            log.error("AUDIT_PERSIST_FAILED eventType={} resourceName={} error={}",
                domainEvent.eventType(), domainEvent.resourceName(), e.getMessage());
        } catch (Exception e) {
            log.error("AUDIT_PERSIST_FAILED_UNEXPECTED eventType={} error={}",
                domainEvent.eventType(), e.getMessage(), e);
        }
    }
}

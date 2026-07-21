package ru.ildar.schoolpoint.audit.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import ru.ildar.schoolpoint.audit.model.AuditEventRecord;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.RiskLevel;

import java.util.Set;

/**
 * Сервис оповещений для критических событий аудита.
 *
 * <p>Генерирует уведомления для событий с {@link RiskLevel#CRITICAL}.
 * В текущей реализации логирует предупреждение. В production
 * должен отправлять email/Slack/PagerDuty через NotificationService.
 */
@Slf4j
@Service
public class AuditCriticalNotificationService {

    private static final Set<AuditEventType> MASS_OPERATIONS = Set.of(
        AuditEventType.USER_DELETED,
        AuditEventType.ROLE_ASSIGNED,
        AuditEventType.ROLE_REMOVED,
        AuditEventType.PERMISSION_GRANTED,
        AuditEventType.PERMISSION_REVOKED
    );

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onCriticalEvent(AuditEventRecord record) {
        AuditEventType eventType = record.command().eventType();
        if (eventType.getRiskLevel() == RiskLevel.CRITICAL) {
            log.warn("CRITICAL_AUDIT_EVENT eventType={} actor={} target={} correlationId={}",
                eventType,
                record.command().actorUsername(),
                record.command().targetName(),
                record.context().correlationId());
        }

        if (eventType.getRiskLevel() == RiskLevel.HIGH && MASS_OPERATIONS.contains(eventType)) {
            log.info("HIGH_RISK_OPERATION eventType={} actor={} target={} correlationId={}",
                eventType,
                record.command().actorUsername(),
                record.command().targetName(),
                record.context().correlationId());
        }
    }
}

package ru.ildar.schoolpoint.audit.service;

import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.RiskLevel;

import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;

/**
 * Сервис динамического расчёта уровня риска.
 *
 * <p>В отличие от статического {@link AuditEventType#getRiskLevel()},
 * учитывает контекст выполнения: роль пользователя, время суток,
 * тип ресурса, частоту действий.
 */
@Service
public class AuditDynamicRiskService {

    private static final int BULK_OPERATION_THRESHOLD = 50;

    public RiskLevel calculate(AuditEventType eventType, String actorRole, String resourceType,
                               int recentActionsCount, Instant timestamp) {
        RiskLevel baseRisk = eventType.getRiskLevel();
        int riskScore = riskScore(baseRisk);

        // Повышение риска для SYSTEM_ADMIN
        if ("SYSTEM_ADMIN".equals(actorRole)) {
            riskScore += 1;
        }

        // Повышение риска для действий после рабочего времени (22:00 - 06:00)
        LocalTime time = timestamp.atZone(ZoneId.systemDefault()).toLocalTime();
        if (time.isBefore(LocalTime.of(6, 0)) || time.isAfter(LocalTime.of(22, 0))) {
            riskScore += 1;
        }

        // Повышение риска при массовых операциях
        if (recentActionsCount > BULK_OPERATION_THRESHOLD) {
            riskScore += 2;
        }

        // Критические ресурсы всегда HIGH+
        if (isCriticalResource(resourceType) && riskScore < 3) {
            riskScore = 3;
        }

        return fromScore(riskScore);
    }

    public RiskLevel calculateBulk(String actorRole, String resourceType, int count) {
        if (count > 100) return RiskLevel.CRITICAL;
        if (count > 50) return RiskLevel.HIGH;
        if ("SYSTEM_ADMIN".equals(actorRole)) return RiskLevel.HIGH;
        return RiskLevel.MEDIUM;
    }

    private static int riskScore(RiskLevel level) {
        return switch (level) {
            case LOW -> 1;
            case MEDIUM -> 2;
            case HIGH -> 3;
            case CRITICAL -> 4;
        };
    }

    private static RiskLevel fromScore(int score) {
        if (score >= 4) return RiskLevel.CRITICAL;
        if (score >= 3) return RiskLevel.HIGH;
        if (score >= 2) return RiskLevel.MEDIUM;
        return RiskLevel.LOW;
    }

    private static boolean isCriticalResource(String resourceType) {
        return "SCHOOL".equals(resourceType)
            || "SYSTEM_CONFIGURATION".equals(resourceType)
            || "JWT_CONFIGURATION".equals(resourceType)
            || "SMTP_CONFIGURATION".equals(resourceType);
    }
}

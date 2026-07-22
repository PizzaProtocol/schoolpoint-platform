package ru.ildar.schoolpoint.audit.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import lombok.Getter;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import ru.ildar.schoolpoint.audit.model.ActorType;
import ru.ildar.schoolpoint.audit.model.AuditContext;
import ru.ildar.schoolpoint.audit.model.AuditDetails;
import ru.ildar.schoolpoint.audit.model.AuditEventCategory;
import ru.ildar.schoolpoint.audit.model.AuditEventRecord;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.AuditResult;
import ru.ildar.schoolpoint.audit.model.ResourceType;
import ru.ildar.schoolpoint.audit.model.ResourceTypeConverter;
import ru.ildar.schoolpoint.audit.model.RiskLevel;
import ru.ildar.schoolpoint.audit.service.AuditCommand;
import ru.ildar.schoolpoint.audit.service.AuditHashChainService;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "audit_events", indexes = {
    @Index(name = "idx_audit_events_occurred_at", columnList = "occurred_at DESC"),
    @Index(name = "idx_audit_events_event_type", columnList = "event_type"),
    @Index(name = "idx_audit_events_actor_id", columnList = "actor_id"),
    @Index(name = "idx_audit_events_actor_occurred", columnList = "actor_id, occurred_at DESC"),
    @Index(name = "idx_audit_events_type_occurred", columnList = "event_type, occurred_at DESC"),
    @Index(name = "idx_audit_events_risk_level", columnList = "risk_level"),
    @Index(name = "idx_audit_events_target_resource", columnList = "resource_type, target_id, occurred_at DESC"),
    @Index(name = "idx_audit_events_correlation_id", columnList = "correlation_id, occurred_at DESC")
})
@Getter
public class AuditEventEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "event_id", nullable = false, updatable = false, unique = true)
    private UUID eventId;

    @Enumerated(EnumType.STRING)
    @Column(name = "category", nullable = false, length = 50, updatable = false)
    private AuditEventCategory category;

    @Enumerated(EnumType.STRING)
    @Column(name = "event_type", nullable = false, length = 50, updatable = false)
    private AuditEventType eventType;

    @Enumerated(EnumType.STRING)
    @Column(name = "result", nullable = false, length = 20, updatable = false)
    private AuditResult result;

    @Enumerated(EnumType.STRING)
    @Column(name = "risk_level", nullable = false, length = 10, updatable = false)
    private RiskLevel riskLevel;

    @Column(name = "actor_id", updatable = false)
    private Long actorId;

    @Enumerated(EnumType.STRING)
    @Column(name = "actor_type", length = 30, updatable = false)
    private ActorType actorType;

    @Column(name = "actor_username", length = 100, updatable = false)
    private String actorUsername;

    @Column(name = "actor_display_name", length = 255, updatable = false)
    private String actorDisplayName;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "actor_roles", columnDefinition = "jsonb", updatable = false)
    private List<String> actorRoles;

    @Enumerated(EnumType.STRING)
    @Column(name = "resource_type", length = 30, updatable = false)
    private ResourceType resourceType;

    @Column(name = "target_type", length = 50, updatable = false)
    private String targetType;

    @Column(name = "target_id", length = 50, updatable = false)
    private String targetId;

    @Column(name = "target_code", length = 255, updatable = false)
    private String targetCode;

    @Column(name = "target_name", length = 255, updatable = false)
    private String targetName;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "details", columnDefinition = "jsonb", updatable = false)
    private AuditDetails details;

    @Column(name = "correlation_id", length = 100, updatable = false)
    private String correlationId;

    @Column(name = "ip_address", length = 45, updatable = false)
    private String ipAddress;

    @Column(name = "user_agent", length = 512, updatable = false)
    private String userAgent;

    @Column(name = "hash", length = 64, updatable = false)
    private String hash;

    @Column(name = "previous_hash", length = 64, updatable = false)
    private String previousHash;

    @Column(name = "occurred_at", nullable = false, updatable = false, columnDefinition = "TIMESTAMPTZ")
    private Instant occurredAt;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected AuditEventEntity() {
    }

    public AuditEventEntity(
            UUID eventId, AuditEventCategory category, AuditEventType eventType, AuditResult result, RiskLevel riskLevel,
            Long actorId, ActorType actorType, String actorUsername, String actorDisplayName, List<String> actorRoles,
            ResourceType resourceType, String targetType, String targetId, String targetCode, String targetName,
            AuditDetails details, String correlationId, String ipAddress, String userAgent,
            String hash, String previousHash,
            Instant occurredAt) {
        this.eventId = eventId;
        this.category = category;
        this.eventType = eventType;
        this.result = result;
        this.riskLevel = riskLevel;
        this.actorId = actorId;
        this.actorType = actorType;
        this.actorUsername = actorUsername;
        this.actorDisplayName = actorDisplayName;
        this.actorRoles = actorRoles;
        this.resourceType = resourceType;
        this.targetType = targetType;
        this.targetId = targetId;
        this.targetCode = targetCode;
        this.targetName = targetName;
        this.details = details;
        this.correlationId = correlationId;
        this.ipAddress = ipAddress;
        this.userAgent = userAgent;
        this.hash = hash;
        this.previousHash = previousHash;
        this.occurredAt = occurredAt;
    }

    /**
     * Создаёт Entity из записи аудита.
     *
     * <p>Единственный способ создания Entity в production-коде.
     * Конструктор используется только внутри этого метода и в тестах.
     *
     * <p>Жизненный цикл:
     * <ol>
     *   <li>Выбор actor: явный из {@link AuditCommand} → контекстный из {@link AuditContext}</li>
     *   <li>Определение {@link ResourceType} по targetType</li>
     *   <li>Построение Entity через конструктор</li>
     *   <li>Вычисление hash chain (SHA-256) через {@link AuditHashChainService}</li>
     * </ol>
     *
     * <p>Все поля Entity неизменяемы ({@code updatable = false}).
     * {@code occurredAt} задаётся из {@link AuditEventRecord#occurredAt()}.
     * {@code createdAt} устанавливается Hibernate через {@code @CreationTimestamp}.
     */
    public static AuditEventEntity from(AuditEventRecord record, AuditHashChainService hashChainService) {
        AuditCommand cmd = record.command();
        AuditContext ctx = record.context();

        Long actorId = resolveActorId(cmd, ctx);
        String actorUsername = resolveActorUsername(cmd, ctx);
        String actorDisplayName = resolveActorDisplayName(cmd, ctx);
        List<String> actorRoles = resolveActorRoles(cmd, ctx);
        ActorType actorType = resolveActorType(cmd, ctx, actorRoles);
        ResourceType resourceType = resolveResourceType(cmd.targetType());

        AuditEventEntity entity = buildEntity(record, cmd, ctx,
            actorId, actorUsername, actorDisplayName, actorRoles, actorType, resourceType);

        return applyHashChain(entity, hashChainService);
    }

    private static Long resolveActorId(AuditCommand cmd, AuditContext ctx) {
        return cmd.actorId() != null ? cmd.actorId() : ctx.actorId();
    }

    private static String resolveActorUsername(AuditCommand cmd, AuditContext ctx) {
        return cmd.actorUsername() != null ? cmd.actorUsername() : ctx.actorUsername();
    }

    private static String resolveActorDisplayName(AuditCommand cmd, AuditContext ctx) {
        return cmd.actorDisplayName() != null ? cmd.actorDisplayName() : ctx.actorDisplayName();
    }

    private static List<String> resolveActorRoles(AuditCommand cmd, AuditContext ctx) {
        return cmd.actorRoles() != null ? cmd.actorRoles() : ctx.actorRoles();
    }

    private static ActorType resolveActorType(AuditCommand cmd, AuditContext ctx, List<String> actorRoles) {
        if (cmd.actorId() != null) {
            if (actorRoles != null) {
                if (actorRoles.contains("SYSTEM_ADMIN")) return ActorType.SYSTEM_ADMIN;
                if (actorRoles.contains("ADMINISTRATOR")) return ActorType.ADMINISTRATOR;
            }
            return ActorType.USER;
        }
        ActorType ctxType = ctx.actorType();
        if (ctxType != null) return ctxType;
        if (ctx.actorUsername() != null && !"SYSTEM".equals(ctx.actorUsername())) return ActorType.USER;
        return ActorType.SYSTEM;
    }

    /**
     * Преобразует строковый targetType в {@link ResourceType}.
     *
     * <p>Делегирует в {@link ResourceTypeConverter#fromValue(String)} для поддержки
     * как UPPERCASE-имён enum, так и legacy PascalCase-значений из AuditTargetType.
     *
     * <p>Если тип не найден, возвращает {@link ResourceType#UNKNOWN}.
     * Логирование неизвестных типов выполняется в {@code AuditPersistenceService}.
     */
    public static ResourceType resolveResourceType(String targetType) {
        return ResourceTypeConverter.fromValue(targetType);
    }

    private static AuditEventEntity buildEntity(AuditEventRecord record, AuditCommand cmd, AuditContext ctx,
                                                  Long actorId, String actorUsername, String actorDisplayName,
                                                  List<String> actorRoles, ActorType actorType,
                                                  ResourceType resourceType) {
        return new AuditEventEntity(
            record.eventId(),
            cmd.eventType().getCategory(),
            cmd.eventType(),
            record.result(),
            cmd.eventType().getRiskLevel(),
            actorId,
            actorType,
            actorUsername,
            actorDisplayName,
            actorRoles,
            resourceType,
            cmd.targetType(),
            cmd.targetId(),
            cmd.targetCode(),
            cmd.targetName(),
            cmd.details(),
            ctx.correlationId(),
            ctx.ipAddress(),
            ctx.userAgent(),
            null, null,
            record.occurredAt()
        );
    }

    private static AuditEventEntity applyHashChain(AuditEventEntity entity, AuditHashChainService hashChainService) {
        AuditHashChainService.HashChainResult hashResult = hashChainService.computeAndAdvance(entity);
        entity.hash = hashResult.hash();
        entity.previousHash = hashResult.previousHash();
        return entity;
    }
}

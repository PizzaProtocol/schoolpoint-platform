package ru.ildar.schoolpoint.admin.service;

import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.admin.dto.RecoveryHistoryFilterRequest;
import ru.ildar.schoolpoint.admin.dto.RecoveryHistoryItemResponse;
import ru.ildar.schoolpoint.admin.dto.RecoveryHistoryStatsResponse;
import ru.ildar.schoolpoint.audit.entity.AuditEventEntity;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.AuditResult;
import ru.ildar.schoolpoint.audit.repository.AuditEventRepository;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

@Service
public class AccessRecoveryHistoryService {

    private static final Set<AuditEventType> RECOVERY_EVENT_TYPES = Set.of(
            AuditEventType.ACCESS_RECOVERY_TEMP_PASSWORD_CREATED,
            AuditEventType.ACCESS_RECOVERY_RESET_LINK_SENT,
            AuditEventType.ACCESS_RECOVERY_ACCOUNT_UNLOCKED,
            AuditEventType.ACCESS_RECOVERY_LOGIN_ATTEMPTS_RESET,
            AuditEventType.STAFF_PASSWORD_RESET,
            AuditEventType.ACCESS_RECOVERY_BULK_RESET
    );

    private final AuditEventRepository auditEventRepository;
    private final Clock clock;

    public AccessRecoveryHistoryService(AuditEventRepository auditEventRepository, Clock clock) {
        this.auditEventRepository = auditEventRepository;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public Page<RecoveryHistoryItemResponse> getHistory(RecoveryHistoryFilterRequest filter) {
        Specification<AuditEventEntity> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            predicates.add(root.get("eventType").in(RECOVERY_EVENT_TYPES));

            if (filter.eventTypes() != null && !filter.eventTypes().isEmpty()) {
                predicates.add(root.get("eventType").as(String.class).in(filter.eventTypes()));
            }

            if (filter.actorId() != null) {
                predicates.add(cb.equal(root.get("actorId"), filter.actorId()));
            }

            if (filter.from() != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("occurredAt"), filter.from()));
            }
            if (filter.to() != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("occurredAt"), filter.to()));
            }

            if (filter.search() != null && !filter.search().isBlank()) {
                String pattern = "%" + filter.search().toLowerCase() + "%";
                Predicate targetNameLike = cb.like(cb.lower(root.get("targetName")), pattern);
                Predicate targetIdLike = cb.like(root.get("targetId").as(String.class), pattern);
                predicates.add(cb.or(targetNameLike, targetIdLike));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };

        PageRequest pageRequest = PageRequest.of(
                filter.page(), filter.size(),
                Sort.by(Sort.Direction.DESC, "occurredAt")
        );

        return auditEventRepository.findAll(spec, pageRequest)
                .map(this::toResponse);
    }

    @Transactional(readOnly = true)
    public RecoveryHistoryStatsResponse getStats() {
        Instant now = clock.instant();
        Instant todayStart = now.truncatedTo(ChronoUnit.DAYS);
        Instant thirtyDaysAgo = now.minus(30, ChronoUnit.DAYS);

        long todayTempPasswords = countByTypeSince(
                AuditEventType.ACCESS_RECOVERY_TEMP_PASSWORD_CREATED, todayStart);
        long todayResetLinks = countByTypeSince(
                AuditEventType.ACCESS_RECOVERY_RESET_LINK_SENT, todayStart);
        long todayUnlocks = countByTypeSince(
                AuditEventType.ACCESS_RECOVERY_ACCOUNT_UNLOCKED, todayStart);

        long totalLast30Days = 0;
        long successLast30Days = 0;
        long failedLast30Days = 0;

        for (AuditEventType type : RECOVERY_EVENT_TYPES) {
            totalLast30Days += countByTypeSince(type, thirtyDaysAgo);
            successLast30Days += countByTypeAndResultSince(type, AuditResult.SUCCESS, thirtyDaysAgo);
            failedLast30Days += countByTypeAndResultSince(type, AuditResult.FAILURE, thirtyDaysAgo);
        }

        return new RecoveryHistoryStatsResponse(
                todayTempPasswords, todayResetLinks, todayUnlocks,
                totalLast30Days, successLast30Days, failedLast30Days
        );
    }

    private long countByTypeSince(AuditEventType type, Instant since) {
        return auditEventRepository.count((root, query, cb) ->
                cb.and(
                        cb.equal(root.get("eventType"), type),
                        cb.greaterThanOrEqualTo(root.get("occurredAt"), since)
                ));
    }

    private long countByTypeAndResultSince(AuditEventType type, AuditResult result, Instant since) {
        return auditEventRepository.count((root, query, cb) ->
                cb.and(
                        cb.equal(root.get("eventType"), type),
                        cb.equal(root.get("result"), result),
                        cb.greaterThanOrEqualTo(root.get("occurredAt"), since)
                ));
    }

    private RecoveryHistoryItemResponse toResponse(AuditEventEntity entity) {
        return new RecoveryHistoryItemResponse(
                entity.getId(),
                entity.getEventType().name(),
                entity.getResult().name(),
                entity.getActorId(),
                entity.getActorUsername(),
                entity.getTargetType(),
                entity.getTargetId(),
                entity.getTargetName(),
                entity.getDetails(),
                entity.getCorrelationId(),
                entity.getOccurredAt()
        );
    }
}

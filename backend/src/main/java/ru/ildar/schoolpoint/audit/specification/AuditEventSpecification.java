package ru.ildar.schoolpoint.audit.specification;

import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import org.springframework.data.jpa.domain.Specification;
import ru.ildar.schoolpoint.audit.dto.AuditSearchRequest;
import ru.ildar.schoolpoint.audit.entity.AuditEventEntity;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/**
 * Builds JPA {@link Specification} instances for {@link AuditEventEntity}.
 *
 * <p>Централизованное место для всех запросов к {@code audit_events}.
 * Сервисы не содержат Criteria API.
 *
 * <p>Все методы возвращают готовый {@link Specification}.
 * Сортировка не задаётся внутри Specification — она управляется через {@link org.springframework.data.domain.Pageable}.
 *
 * <p>Имена полей вынесены в константы для централизованного управления
 * и уменьшения риска опечаток. JPA Static Metamodel в проекте отсутствует.
 */
public final class AuditEventSpecification {

    private static final String ID = "id";
    private static final String CATEGORY = "category";
    private static final String EVENT_TYPE = "eventType";
    private static final String RESULT = "result";
    private static final String RISK_LEVEL = "riskLevel";
    private static final String ACTOR_ID = "actorId";
    private static final String ACTOR_TYPE = "actorType";
    private static final String RESOURCE_TYPE = "resourceType";
    private static final String OCCURRED_AT = "occurredAt";
    private static final String CORRELATION_ID = "correlationId";
    private static final String TARGET_TYPE = "targetType";
    private static final String TARGET_ID = "targetId";
    private static final String DETAILS = "details";
    private static final String ACTOR_USERNAME = "actorUsername";
    private static final String TARGET_NAME = "targetName";
    private static final String TARGET_CODE = "targetCode";
    private static final String USER_AGENT = "userAgent";

    private AuditEventSpecification() {
    }

    public static Specification<AuditEventEntity> from(AuditSearchRequest request) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            addIfNotNull(predicates, cb, root, CATEGORY, request.category());
            addIfNotNull(predicates, cb, root, EVENT_TYPE, request.eventType());
            addIfNotNull(predicates, cb, root, RESULT, request.result());
            addIfNotNull(predicates, cb, root, RISK_LEVEL, request.riskLevel());
            addIfNotNull(predicates, cb, root, ACTOR_ID, request.actorId());
            addIfNotNull(predicates, cb, root, ACTOR_TYPE, request.actorType());
            addIfNotNull(predicates, cb, root, RESOURCE_TYPE, request.resourceType());
            addDateRange(predicates, cb, root, request.dateFrom(), request.dateTo());
            addIfNotBlank(predicates, cb, root, CORRELATION_ID, request.correlationId());
            addIfNotNull(predicates, cb, root, ID, request.eventId());
            addIfNotBlank(predicates, cb, root, TARGET_TYPE, request.targetType());
            addIfNotBlank(predicates, cb, root, TARGET_ID, request.targetId());
            addErrorSearch(predicates, cb, root, request.errorDescription());
            addSearch(predicates, cb, root, request.search());

            return predicates.isEmpty() ? cb.conjunction() : cb.and(predicates.toArray(new Predicate[0]));
        };
    }

    /**
     * Создаёт {@link Specification} для поиска по ресурсу (resourceType + targetId).
     */
    public static Specification<AuditEventEntity> byResource(String resourceType, String resourceId) {
        return (root, query, cb) ->
            cb.and(
                cb.equal(root.get(RESOURCE_TYPE), resourceType),
                cb.equal(root.get(TARGET_ID), resourceId)
            );
    }

    /**
     * Создаёт {@link Specification} для поиска по цели (targetType + targetId).
     */
    public static Specification<AuditEventEntity> byTarget(String targetType, String targetId) {
        return (root, query, cb) ->
            cb.and(
                cb.equal(root.get(TARGET_TYPE), targetType),
                cb.equal(root.get(TARGET_ID), targetId)
            );
    }

    private static void addIfNotNull(List<Predicate> predicates, CriteriaBuilder cb,
                                      Root<AuditEventEntity> root, String field, Object value) {
        if (value != null) {
            predicates.add(cb.equal(root.get(field), value));
        }
    }

    private static void addIfNotBlank(List<Predicate> predicates, CriteriaBuilder cb,
                                       Root<AuditEventEntity> root, String field, String value) {
        if (value != null && !value.isBlank()) {
            predicates.add(cb.equal(root.get(field), value));
        }
    }

    private static void addDateRange(List<Predicate> predicates, CriteriaBuilder cb,
                                      Root<AuditEventEntity> root, Instant dateFrom, Instant dateTo) {
        if (dateFrom != null) {
            predicates.add(cb.greaterThanOrEqualTo(root.get(OCCURRED_AT), dateFrom));
        }
        if (dateTo != null) {
            predicates.add(cb.lessThanOrEqualTo(root.get(OCCURRED_AT), dateTo));
        }
    }

    private static void addErrorSearch(List<Predicate> predicates, CriteriaBuilder cb,
                                        Root<AuditEventEntity> root, String errorDescription) {
        if (errorDescription == null || errorDescription.isBlank()) return;
        String pattern = "%" + errorDescription.toLowerCase() + "%";
        predicates.add(cb.like(cb.lower(
            cb.function("jsonb_extract_path_text", String.class, root.get(DETAILS), cb.literal("reason"))
        ), pattern));
    }

    private static void addSearch(List<Predicate> predicates, CriteriaBuilder cb,
                                   Root<AuditEventEntity> root, String search) {
        if (search == null || search.isBlank()) return;

        String pattern = "%" + search.toLowerCase() + "%";
        predicates.add(cb.or(
            likeLower(cb, root.get(ACTOR_USERNAME), pattern),
            likeLower(cb, root.get(TARGET_NAME), pattern),
            likeLower(cb, root.get(TARGET_CODE), pattern),
            likeLower(cb, root.get(TARGET_TYPE), pattern),
            likeLower(cb, root.get(TARGET_ID), pattern),
            likeLower(cb, root.get(CORRELATION_ID), pattern),
            likeLower(cb, root.get(USER_AGENT), pattern)
        ));
    }

    private static Predicate likeLower(CriteriaBuilder cb,
                                        jakarta.persistence.criteria.Expression<String> expression,
                                        String pattern) {
        return cb.like(cb.lower(expression), pattern);
    }
}

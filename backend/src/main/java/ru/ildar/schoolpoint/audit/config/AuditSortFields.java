package ru.ildar.schoolpoint.audit.config;

import java.util.Arrays;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Whitelist разрешённых полей сортировки для запросов аудита.
 *
 * <p>Произвольная сортировка по любым колонкам {@code audit_events} запрещена,
 * чтобы исключить:
 * <ul>
 *   <li>сортировку по неиндексированным колонкам (деградация производительности);</li>
 *   <li>сортировку по JSONB-полю {@code details} (не поддерживается);</li>
 *   <li>утечку служебных полей (например, {@code hash}, {@code previousHash}).</li>
 * </ul>
 *
 * <p>Для добавления нового поля сортировки достаточно добавить одну константу
 * в {@link Field} — никаких строковых литералов искать по проекту не нужно.
 *
 * <p>Класс остаётся легковесной инфраструктурной утилитой без зависимостей:
 * ни Spring, ни Reflection, ни БД.
 */
public final class AuditSortFields {

    private enum Field {
        ID("id"),
        EVENT_ID("eventId"),
        OCCURRED_AT("occurredAt"),
        EVENT_TYPE("eventType"),
        CATEGORY("category"),
        RESULT("result"),
        ACTOR_ID("actorId"),
        ACTOR_TYPE("actorType"),
        ACTOR_USERNAME("actorUsername"),
        ACTOR_DISPLAY_NAME("actorDisplayName"),
        RESOURCE_TYPE("resourceType"),
        TARGET_TYPE("targetType"),
        TARGET_ID("targetId"),
        TARGET_CODE("targetCode"),
        TARGET_NAME("targetName"),
        CORRELATION_ID("correlationId"),
        IP_ADDRESS("ipAddress"),
        USER_AGENT("userAgent");

        private final String propertyName;

        Field(String propertyName) {
            this.propertyName = propertyName;
        }
    }

    private static final Set<String> ALLOWED = Arrays.stream(Field.values())
        .map(f -> f.propertyName)
        .collect(Collectors.toUnmodifiableSet());

    public static boolean isAllowed(String field) {
        return ALLOWED.contains(field);
    }

    private AuditSortFields() {
    }
}

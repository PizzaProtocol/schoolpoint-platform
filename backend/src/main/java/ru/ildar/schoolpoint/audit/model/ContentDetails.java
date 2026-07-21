package ru.ildar.schoolpoint.audit.model;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonTypeName;

import java.util.List;
import java.util.Map;
import java.util.Objects;

/**
 * Структурированные детали для событий над контентом (сущностями системы).
 *
 * <p>Содержит бизнес-данные: тип сущности, идентификатор, название, действие.
 * Для UPDATE-событий опционально содержит {@link #changes} — массив изменений полей.
 * Для DELETE/ARCHIVE опционально содержит {@link #entitySnapshot} — снимок удалённой сущности.
 *
 * <p>Не содержит человекочитаемых сообщений. Локализация выполняется на frontend.
 */
@JsonTypeName(ContentDetails.SCHEMA)
public record ContentDetails(
    @JsonProperty("schema") String schema,
    @JsonProperty("entityType") String entityType,
    @JsonProperty("entityId") String entityId,
    @JsonProperty("entityName") String entityName,
    @JsonProperty("action") String action,
    @JsonProperty("changes") List<FieldChange> changes,
    @JsonProperty("entitySnapshot") Map<String, Object> entitySnapshot
) implements AuditDetails {

    public static final String SCHEMA = "content@1";

    @JsonCreator
    public ContentDetails {
        Objects.requireNonNull(entityType, "entityType must not be null");
        Objects.requireNonNull(action, "action must not be null");
    }

    public static ContentDetails created(String entityType, String entityId, String entityName) {
        return new ContentDetails(SCHEMA, entityType, entityId, entityName, "CREATED", null, null);
    }

    public static ContentDetails updated(String entityType, String entityId, String entityName) {
        return new ContentDetails(SCHEMA, entityType, entityId, entityName, "UPDATED", null, null);
    }

    public static ContentDetails updated(String entityType, String entityId, String entityName, List<FieldChange> changes) {
        return new ContentDetails(SCHEMA, entityType, entityId, entityName, "UPDATED", changes, null);
    }

    public static ContentDetails deleted(String entityType, String entityId, String entityName) {
        return new ContentDetails(SCHEMA, entityType, entityId, entityName, "DELETED", null, null);
    }

    public static ContentDetails deleted(String entityType, String entityId, String entityName, Map<String, Object> snapshot) {
        return new ContentDetails(SCHEMA, entityType, entityId, entityName, "DELETED", null, snapshot);
    }

    public static ContentDetails archived(String entityType, String entityId, String entityName) {
        return new ContentDetails(SCHEMA, entityType, entityId, entityName, "ARCHIVED", null, null);
    }

    public static ContentDetails restored(String entityType, String entityId, String entityName) {
        return new ContentDetails(SCHEMA, entityType, entityId, entityName, "RESTORED", null, null);
    }

    public static ContentDetails activated(String entityType, String entityId, String entityName) {
        return new ContentDetails(SCHEMA, entityType, entityId, entityName, "ACTIVATED", null, null);
    }

    public static ContentDetails deactivated(String entityType, String entityId, String entityName) {
        return new ContentDetails(SCHEMA, entityType, entityId, entityName, "DEACTIVATED", null, null);
    }

    public static ContentDetails reordered(String entityType, int count) {
        return new ContentDetails(SCHEMA, entityType, String.valueOf(count), null, "REORDERED", null, null);
    }

    public static ContentDetails of(String entityType, String entityId, String entityName, String action) {
        return new ContentDetails(SCHEMA, entityType, entityId, entityName, action, null, null);
    }

    public static ContentDetails of(String entityType, String entityId, String entityName, String action,
                                     List<FieldChange> changes, Map<String, Object> snapshot) {
        return new ContentDetails(SCHEMA, entityType, entityId, entityName, action, changes, snapshot);
    }

    @Override
    public String schema() {
        return schema;
    }

    public record FieldChange(
        @JsonProperty("field") String field,
        @JsonProperty("oldValue") Object oldValue,
        @JsonProperty("newValue") Object newValue
    ) {
        public FieldChange {
            Objects.requireNonNull(field, "field must not be null");
        }
    }
}

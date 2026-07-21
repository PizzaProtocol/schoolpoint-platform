package ru.ildar.schoolpoint.audit.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;

/**
 * Полиморфный тип для деталей события аудита.
 *
 * <p>Каждая реализация идентифицируется значением поля {@code schema}
 * в JSON (например {@code "content@1"}, {@code "error@1"}).
 * Идентификатор используется Jackson для выбора конкретного подтипа
 * при десериализации.
 *
 * <p><b>Обратная совместимость:</b>
 * Исторические записи аудита (созданные до миграции V49) не содержат
 * поле {@code schema} — они хранятся как {@code {"message": "..."}}.
 * Параметр {@code defaultImpl = StringAuditDetails.class} гарантирует,
 * что такие записи корректно десериализуются без ошибки.
 *
 * <p>Неизвестные значения {@code schema} также обрабатываются через
 * {@code defaultImpl} — это осознанное решение: потеря информации
 * о схеме предпочтительнее, чем HTTP 500 для всего журнала аудита.
 */
@JsonTypeInfo(
    use = JsonTypeInfo.Id.NAME,
    property = "schema",
    visible = true,
    defaultImpl = StringAuditDetails.class
)
@JsonSubTypes({
    @JsonSubTypes.Type(value = AuthenticationDetails.class, name = AuthenticationDetails.SCHEMA),
    @JsonSubTypes.Type(value = UserManagementDetails.class, name = UserManagementDetails.SCHEMA),
    @JsonSubTypes.Type(value = SecurityDetails.class, name = SecurityDetails.SCHEMA),
    @JsonSubTypes.Type(value = ContentDetails.class, name = ContentDetails.SCHEMA),
    @JsonSubTypes.Type(value = SystemHealthDetails.class, name = SystemHealthDetails.SCHEMA),
    @JsonSubTypes.Type(value = PermissionDelta.class, name = PermissionDelta.SCHEMA),
    @JsonSubTypes.Type(value = RoleAssignmentDelta.class, name = RoleAssignmentDelta.SCHEMA),
    @JsonSubTypes.Type(value = RolePermissionDelta.class, name = RolePermissionDelta.SCHEMA),
    @JsonSubTypes.Type(value = StringAuditDetails.class, name = StringAuditDetails.SCHEMA),
    @JsonSubTypes.Type(value = ErrorAuditDetails.class, name = ErrorAuditDetails.SCHEMA)
})
public sealed interface AuditDetails
    permits AuthenticationDetails, UserManagementDetails, SecurityDetails, ContentDetails, SystemHealthDetails,
            PermissionDelta, RoleAssignmentDelta, RolePermissionDelta, StringAuditDetails, ErrorAuditDetails {

    String schema();

    @JsonIgnore
    default int schemaVersion() {
        return 1;
    }
}

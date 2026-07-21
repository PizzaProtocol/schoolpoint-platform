package ru.ildar.schoolpoint.audit.model;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonTypeName;

import java.util.Map;
import java.util.Objects;

@JsonTypeName(UserManagementDetails.SCHEMA)
public record UserManagementDetails(
    @JsonProperty("schema") String schema,
    @JsonProperty("userId") Long userId,
    @JsonProperty("username") String username,
    @JsonProperty("action") String action,
    @JsonProperty("changedFields") Map<String, Object> changedFields,
    @JsonProperty("reason") String reason
) implements AuditDetails {

    public static final String SCHEMA = "user_management@1";

    @JsonCreator
    public UserManagementDetails {
    }

    public static UserManagementDetails created(Long userId, String username) {
        return new UserManagementDetails(SCHEMA, userId, username, "CREATED", null, null);
    }

    public static UserManagementDetails updated(Long userId, String username, Map<String, Object> changedFields) {
        return new UserManagementDetails(SCHEMA, userId, username, "UPDATED", changedFields, null);
    }

    public static UserManagementDetails deleted(Long userId, String username) {
        return new UserManagementDetails(SCHEMA, userId, username, "DELETED", null, null);
    }

    public static UserManagementDetails locked(Long userId, String username, String reason) {
        return new UserManagementDetails(SCHEMA, userId, username, "LOCKED", null, reason);
    }

    public static UserManagementDetails unlocked(Long userId, String username) {
        return new UserManagementDetails(SCHEMA, userId, username, "UNLOCKED", null, null);
    }

    public static UserManagementDetails restored(Long userId, String username) {
        return new UserManagementDetails(SCHEMA, userId, username, "RESTORED", null, null);
    }

    public static UserManagementDetails passwordReset(Long userId, String username) {
        return new UserManagementDetails(SCHEMA, userId, username, "PASSWORD_RESET", null, null);
    }

    public static UserManagementDetails of(Long userId, String username, String action, Map<String, Object> changedFields, String reason) {
        return new UserManagementDetails(SCHEMA, userId, username, action, changedFields, reason);
    }

    @Override
    public String schema() {
        return schema;
    }
}

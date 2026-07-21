package ru.ildar.schoolpoint.audit.model;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonTypeName;

import java.util.List;
import java.util.Objects;

@JsonTypeName(SecurityDetails.SCHEMA)
public record SecurityDetails(
    @JsonProperty("schema") String schema,
    @JsonProperty("entityType") String entityType,
    @JsonProperty("entityId") String entityId,
    @JsonProperty("entityName") String entityName,
    @JsonProperty("action") String action,
    @JsonProperty("role") String role,
    @JsonProperty("permissionCodes") List<String> permissionCodes,
    @JsonProperty("reason") String reason
) implements AuditDetails {

    public static final String SCHEMA = "security@1";

    @JsonCreator
    public SecurityDetails {
    }

    public static SecurityDetails roleAssigned(String userId, String username, String role) {
        return new SecurityDetails(SCHEMA, "USER", userId, username, "ROLE_ASSIGNED", role, null, null);
    }

    public static SecurityDetails roleRemoved(String userId, String username, String role) {
        return new SecurityDetails(SCHEMA, "USER", userId, username, "ROLE_REMOVED", role, null, null);
    }

    public static SecurityDetails permissionAssigned(String userId, String username, List<String> permissionCodes) {
        return new SecurityDetails(SCHEMA, "USER", userId, username, "PERMISSION_ASSIGNED", null, permissionCodes, null);
    }

    public static SecurityDetails permissionRemoved(String userId, String username, List<String> permissionCodes) {
        return new SecurityDetails(SCHEMA, "USER", userId, username, "PERMISSION_REMOVED", null, permissionCodes, null);
    }

    public static SecurityDetails permissionGranted(Long grantId, String permissionCode) {
        return new SecurityDetails(SCHEMA, "PERMISSION_GRANT", grantId != null ? grantId.toString() : null, permissionCode, "PERMISSION_GRANTED", null, null, null);
    }

    public static SecurityDetails permissionRevoked(Long grantId, String permissionCode) {
        return new SecurityDetails(SCHEMA, "PERMISSION_GRANT", grantId != null ? grantId.toString() : null, permissionCode, "PERMISSION_REVOKED", null, null, null);
    }

    public static SecurityDetails permissionExpired(Long grantId, String permissionCode) {
        return new SecurityDetails(SCHEMA, "PERMISSION_GRANT", grantId != null ? grantId.toString() : null, permissionCode, "PERMISSION_EXPIRED", null, null, null);
    }

    public static SecurityDetails delegationCreated(Long ruleId, String permissionCode) {
        return new SecurityDetails(SCHEMA, "DELEGATION_RULE", ruleId != null ? ruleId.toString() : null, permissionCode, "DELEGATION_CREATED", null, null, null);
    }

    public static SecurityDetails delegationRemoved(Long ruleId, String permissionCode) {
        return new SecurityDetails(SCHEMA, "DELEGATION_RULE", ruleId != null ? ruleId.toString() : null, permissionCode, "DELEGATION_REMOVED", null, null, null);
    }

    public static SecurityDetails delegationDenied(Long ruleId, String permissionCode, String reason) {
        return new SecurityDetails(SCHEMA, "DELEGATION_RULE", ruleId != null ? ruleId.toString() : null, permissionCode, "DELEGATION_DENIED", null, List.of(), reason);
    }

    public static SecurityDetails systemAdminCreated(String username, String email) {
        return new SecurityDetails(SCHEMA, "SYSTEM_ADMIN", null, username, "SYSTEM_ADMIN_CREATED", null, null, null);
    }

    public static SecurityDetails bootstrapCompleted() {
        return new SecurityDetails(SCHEMA, "SYSTEM", null, null, "BOOTSTRAP_COMPLETED", null, null, null);
    }

    public static SecurityDetails passwordReset(String username) {
        return new SecurityDetails(SCHEMA, "USER", null, username, "STAFF_PASSWORD_RESET", null, null, null);
    }

    public static SecurityDetails of(String entityType, String entityId, String entityName, String action, String role, List<String> permissionCodes, String reason) {
        return new SecurityDetails(SCHEMA, entityType, entityId, entityName, action, role, permissionCodes, reason);
    }

    @Override
    public String schema() {
        return schema;
    }
}

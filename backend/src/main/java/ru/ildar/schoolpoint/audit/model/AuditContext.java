package ru.ildar.schoolpoint.audit.model;

import com.fasterxml.jackson.annotation.JsonProperty;
import ru.ildar.schoolpoint.auth.model.CurrentUser;

import java.util.List;

public record AuditContext(
    @JsonProperty("actorId") Long actorId,
    @JsonProperty("actorUsername") String actorUsername,
    @JsonProperty("actorDisplayName") String actorDisplayName,
    @JsonProperty("actorRoles") List<String> actorRoles,
    @JsonProperty("actorType") ActorType actorType,
    @JsonProperty("ipAddress") String ipAddress,
    @JsonProperty("correlationId") String correlationId,
    @JsonProperty("userAgent") String userAgent
) {

    private static final String SYSTEM_ADMIN_ROLE = "SYSTEM_ADMIN";

    // ───────────── Factory constants ─────────────

    public static AuditContext system() {
        return SYSTEM;
    }

    public static AuditContext unauthorized() {
        return UNAUTHORIZED;
    }

    public static AuditContext anonymous(String name) {
        return new AuditContext(null, name, null, null, ActorType.ANONYMOUS, null, null, null);
    }

    public static AuditContext user(CurrentUser cu) {
        ActorType type = cu.roles() != null && cu.roles().contains(SYSTEM_ADMIN_ROLE)
            ? ActorType.SYSTEM_ADMIN
            : ActorType.USER;
        return new AuditContext(cu.userId(), cu.username(), cu.displayName(), cu.roles(), type, null, null, null);
    }

    public static AuditContext user(Long userId, String username) {
        return new AuditContext(userId, username, null, null, ActorType.USER, null, null, null);
    }

    public static AuditContext user(Long userId, String username, String displayName, List<String> roles) {
        ActorType type = roles != null && roles.contains(SYSTEM_ADMIN_ROLE)
            ? ActorType.SYSTEM_ADMIN
            : ActorType.USER;
        return new AuditContext(userId, username, displayName, roles, type, null, null, null);
    }

    // ───────────── Constants ─────────────

    public static final AuditContext SYSTEM = new AuditContext(null, "SYSTEM", "Системный администратор", null, ActorType.SYSTEM, null, null, null);

    public static final AuditContext UNAUTHORIZED = new AuditContext(null, "Неавторизованный пользователь", null, null, ActorType.UNAUTHORIZED, null, null, null);
}

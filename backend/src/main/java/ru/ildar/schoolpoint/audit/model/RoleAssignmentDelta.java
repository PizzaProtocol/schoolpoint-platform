package ru.ildar.schoolpoint.audit.model;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.Objects;

@JsonIgnoreProperties(ignoreUnknown = false)
public record RoleAssignmentDelta(
    @JsonProperty("schema") String schema,
    @JsonProperty("oldRole") String oldRole,
    @JsonProperty("newRole") String newRole
) implements AuditDetails {

    public static final String SCHEMA = "role_assignment@1";

    @JsonCreator
    public RoleAssignmentDelta {
        Objects.requireNonNull(oldRole, "oldRole must not be null");
        Objects.requireNonNull(newRole, "newRole must not be null");
    }

    @Override
    public String schema() {
        return schema;
    }

    @Override
    public int schemaVersion() {
        return 1;
    }

    public static RoleAssignmentDelta of(String oldRole, String newRole) {
        return new RoleAssignmentDelta(SCHEMA, oldRole, newRole);
    }
}

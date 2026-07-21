package ru.ildar.schoolpoint.audit.model;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.Objects;

@JsonIgnoreProperties(ignoreUnknown = false)
public record RoleAssignmentDelta(
    @JsonProperty("schema") String schema,
    @JsonProperty("previousRole") String previousRole,
    @JsonProperty("newRole") String newRole
) implements AuditDetails {

    public static final String SCHEMA = "role_assignment@1";

    @JsonCreator
    public RoleAssignmentDelta {
        Objects.requireNonNull(previousRole, "previousRole must not be null");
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

    public static RoleAssignmentDelta of(String previousRole, String newRole) {
        return new RoleAssignmentDelta(SCHEMA, previousRole, newRole);
    }
}

package ru.ildar.schoolpoint.audit.model;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonTypeName;

import java.util.Objects;

@JsonTypeName(SystemHealthDetails.SCHEMA)
public record SystemHealthDetails(
    @JsonProperty("schema") String schema,
    @JsonProperty("healthStatus") String healthStatus,
    @JsonProperty("message") String message
) implements AuditDetails {

    public static final String SCHEMA = "system_health@1";

    @JsonCreator
    public SystemHealthDetails {
        Objects.requireNonNull(healthStatus, "healthStatus must not be null");
    }

    public static SystemHealthDetails critical(String message) {
        return new SystemHealthDetails(SCHEMA, "CRITICAL", message);
    }

    public static SystemHealthDetails warning(String message) {
        return new SystemHealthDetails(SCHEMA, "WARNING", message);
    }

    public static SystemHealthDetails of(String healthStatus, String message) {
        return new SystemHealthDetails(SCHEMA, healthStatus, message);
    }

    @Override
    public String schema() {
        return schema;
    }
}

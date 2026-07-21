package ru.ildar.schoolpoint.audit.model;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonTypeName;

import java.util.Objects;

@JsonTypeName(AuthenticationDetails.SCHEMA)
public record AuthenticationDetails(
    @JsonProperty("schema") String schema,
    @JsonProperty("username") String username,
    @JsonProperty("ipAddress") String ipAddress,
    @JsonProperty("failureReason") String failureReason
) implements AuditDetails {

    public static final String SCHEMA = "authentication@1";

    @JsonCreator
    public AuthenticationDetails {
        Objects.requireNonNull(username, "username must not be null");
    }

    public static AuthenticationDetails success(String username, String ipAddress) {
        return new AuthenticationDetails(SCHEMA, username, ipAddress, null);
    }

    public static AuthenticationDetails failure(String username, String ipAddress, String failureReason) {
        return new AuthenticationDetails(SCHEMA, username, ipAddress, Objects.requireNonNull(failureReason, "failureReason must not be null"));
    }

    @Override
    public String schema() {
        return schema;
    }
}

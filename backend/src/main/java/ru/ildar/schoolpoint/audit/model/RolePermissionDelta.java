package ru.ildar.schoolpoint.audit.model;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.List;

@JsonIgnoreProperties(ignoreUnknown = false)
public record RolePermissionDelta(
    @JsonProperty("schema") String schema,
    @JsonProperty("added") List<String> added,
    @JsonProperty("removed") List<String> removed,
    @JsonProperty("total") int total
) implements AuditDetails {

    public static final String SCHEMA = "role_permissions@1";
    private static final int MAX_CODES = 500;

    @JsonCreator
    public RolePermissionDelta {
        added = defensiveSortedCopy(added);
        removed = defensiveSortedCopy(removed);
    }

    @Override
    public String schema() {
        return schema;
    }

    @Override
    public int schemaVersion() {
        return 1;
    }

    public static RolePermissionDelta of(
            Collection<String> added, Collection<String> removed, int total) {
        if (added.size() > MAX_CODES || removed.size() > MAX_CODES) {
            throw new IllegalArgumentException(
                "RolePermissionDelta exceeds maximum size: added=" + added.size() + ", removed=" + removed.size() + ", max=" + MAX_CODES);
        }
        return new RolePermissionDelta(
            SCHEMA,
            defensiveSortedCopy(added),
            defensiveSortedCopy(removed),
            total
        );
    }

    private static List<String> defensiveSortedCopy(Collection<String> source) {
        if (source == null || source.isEmpty()) {
            return Collections.emptyList();
        }
        List<String> copy = new ArrayList<>(source);
        Collections.sort(copy);
        return Collections.unmodifiableList(copy);
    }
}

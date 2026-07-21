package ru.ildar.schoolpoint.audit.model;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@JsonIgnoreProperties(ignoreUnknown = false)
public record PermissionDelta(
    @JsonProperty("schema") String schema,
    @JsonProperty("before") List<PermissionSnapshot> before,
    @JsonProperty("after") List<PermissionSnapshot> after,
    @JsonProperty("added") List<PermissionSnapshot> added,
    @JsonProperty("removed") List<PermissionSnapshot> removed
) implements AuditDetails {

    public static final String SCHEMA = "permission_delta@1";
    private static final int MAX_SNAPSHOTS = 500;

    @JsonCreator
    public PermissionDelta {
        before = defensiveSortedCopy(before);
        after = defensiveSortedCopy(after);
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

    public static PermissionDelta of(
            Collection<PermissionSnapshot> before,
            Collection<PermissionSnapshot> after) {
        if (before.size() > MAX_SNAPSHOTS || after.size() > MAX_SNAPSHOTS) {
            throw new IllegalArgumentException(
                "PermissionDelta exceeds maximum size: before=" + before.size() + ", after=" + after.size() + ", max=" + MAX_SNAPSHOTS);
        }
        List<PermissionSnapshot> beforeList = defensiveSortedCopy(before);
        List<PermissionSnapshot> afterList = defensiveSortedCopy(after);

        Set<String> beforeCodes = new HashSet<>();
        for (PermissionSnapshot s : beforeList) {
            beforeCodes.add(s.code());
        }

        Set<String> afterCodes = new HashSet<>();
        for (PermissionSnapshot s : afterList) {
            afterCodes.add(s.code());
        }

        List<PermissionSnapshot> added = new ArrayList<>();
        List<PermissionSnapshot> removed = new ArrayList<>();

        for (PermissionSnapshot s : afterList) {
            if (!beforeCodes.contains(s.code())) {
                added.add(s);
            }
        }

        for (PermissionSnapshot s : beforeList) {
            if (!afterCodes.contains(s.code())) {
                removed.add(s);
            }
        }

        return new PermissionDelta(
            SCHEMA,
            defensiveSortedCopy(beforeList),
            defensiveSortedCopy(afterList),
            defensiveSortedCopy(added),
            defensiveSortedCopy(removed)
        );
    }

    private static List<PermissionSnapshot> defensiveSortedCopy(Collection<PermissionSnapshot> source) {
        if (source == null || source.isEmpty()) {
            return Collections.emptyList();
        }
        List<PermissionSnapshot> copy = new ArrayList<>(source);
        copy.sort(AuditComparators.PERMISSION_BY_CODE);
        return Collections.unmodifiableList(copy);
    }
}

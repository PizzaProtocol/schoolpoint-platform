package ru.ildar.schoolpoint.user.entity;

import java.util.List;

public record ProfileUpdateResult(List<String> changedFields) {

    public ProfileUpdateResult {
        changedFields = List.copyOf(changedFields);
    }

    public String formattedFields() {
        return String.join(",", changedFields);
    }

    public boolean hasChanges() {
        return !changedFields.isEmpty();
    }
}

package ru.ildar.schoolpoint.approval.model;

import java.util.Objects;

public record ResourceType(String value) {

    public ResourceType {
        Objects.requireNonNull(value, "Resource type must not be null");
        if (value.isBlank()) {
            throw new IllegalArgumentException("Resource type must not be blank");
        }
    }

    @Override
    public String toString() {
        return value;
    }
}

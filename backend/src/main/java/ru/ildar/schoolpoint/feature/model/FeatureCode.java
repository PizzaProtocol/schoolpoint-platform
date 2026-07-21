package ru.ildar.schoolpoint.feature.model;

public record FeatureCode(String value) {
    public FeatureCode {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException("FeatureCode must not be blank");
        }
    }

    @Override
    public String toString() {
        return value;
    }
}

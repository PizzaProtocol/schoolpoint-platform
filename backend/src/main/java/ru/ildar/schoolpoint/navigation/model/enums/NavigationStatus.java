package ru.ildar.schoolpoint.navigation.model.enums;

import com.fasterxml.jackson.annotation.JsonValue;

public enum NavigationStatus {
    ACTIVE("active"),
    DISABLED("disabled");

    private final String value;

    NavigationStatus(String value) {
        this.value = value;
    }

    @JsonValue
    public String getValue() {
        return value;
    }
}

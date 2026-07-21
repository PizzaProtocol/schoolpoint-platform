package ru.ildar.schoolpoint.navigation.model.enums;

import com.fasterxml.jackson.annotation.JsonValue;

public enum NavigationItemType {
    MENU("menu", true),
    GROUP("group", false),
    LINK("link", true),
    EXTERNAL("external", false),
    HEADER("header", false),
    DIVIDER("divider", false);

    private final String value;
    private final boolean screenSupported;

    NavigationItemType(String value, boolean screenSupported) {
        this.value = value;
        this.screenSupported = screenSupported;
    }

    @JsonValue
    public String getValue() {
        return value;
    }

    public boolean supportsScreen() {
        return screenSupported;
    }

    public boolean requiresScreen() {
        return this == MENU || this == LINK;
    }
}

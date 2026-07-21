package ru.ildar.schoolpoint.preference.enumeration;

import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/**
 * Time format types for UI display.
 *
 * Each enum constant stores the actual time pattern used
 * by both backend and frontend integrations.
 */
public enum TimeFormatType {

    /**
     * 11:45 PM
     */
    FORMAT_12H("h:mm a"),
    /**
     * 23:45
     */
    FORMAT_24H("HH:mm");

    private static final LocalTime EXAMPLE_TIME =
            LocalTime.of(23, 45);

    private final String pattern;
    private final DateTimeFormatter formatter;

    TimeFormatType(String pattern) {
        this.pattern = pattern;
        this.formatter = DateTimeFormatter.ofPattern(pattern, Locale.US);
    }

    /**
     * Returns raw time pattern.
     */
    public String pattern() {
        return pattern;
    }

    /**
     * Returns cached formatter instance using the configured locale.
     */
    public DateTimeFormatter formatter() {
        return formatter;
    }

    /**
     * Returns example formatted time for UI selectors.
     */
    public String example() {
        return EXAMPLE_TIME.format(formatter);
    }
}

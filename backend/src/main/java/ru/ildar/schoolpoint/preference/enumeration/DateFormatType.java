package ru.ildar.schoolpoint.preference.enumeration;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/**
 * Date format types for UI display.
 *
 * Each enum constant stores the actual date pattern used
 * by both backend and frontend integrations.
 */
public enum DateFormatType {

    /**
     * 31.12.2026
     */
    DD_MM_YYYY("dd.MM.yyyy"),
    /**
     * 12/31/2026
     */
    MM_DD_YYYY("MM/dd/yyyy"),
    /**
     * 2026-12-31
     */
    YYYY_MM_DD("yyyy-MM-dd");

    private static final LocalDate EXAMPLE_DATE =
            LocalDate.of(2026, 12, 31);

    private final String pattern;
    private final DateTimeFormatter formatter;

    DateFormatType(String pattern) {
        this.pattern = pattern;
        this.formatter = DateTimeFormatter.ofPattern(pattern, Locale.US);
    }

    /**
     * Returns raw date pattern.
     */
    public String pattern() {
        return pattern;
    }

    /**
     * Returns cached formatter instance for date formatting.
     */
    public DateTimeFormatter formatter() {
        return formatter;
    }

    /**
     * Returns example formatted date for UI dropdowns.
     */
    public String example() {
        return EXAMPLE_DATE.format(formatter);
    }

    /**
     * Resolves a pattern string (e.g. "dd.MM.yyyy") to the corresponding enum constant.
     *
     * @param pattern the date pattern string
     * @return the matching DateFormatType
     * @throws IllegalArgumentException if no match is found
     */
    public static DateFormatType fromPattern(String pattern) {
        for (DateFormatType type : values()) {
            if (type.pattern.equals(pattern)) {
                return type;
            }
        }
        throw new IllegalArgumentException("No DateFormatType for pattern: " + pattern);
    }
}

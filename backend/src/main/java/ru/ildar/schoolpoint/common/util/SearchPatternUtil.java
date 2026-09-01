package ru.ildar.schoolpoint.common.util;

/**
 * Utility for safe construction of SQL LIKE search patterns.
 *
 * <p>Escapes user-supplied wildcards ({@code %}, {@code _}) and the escape
 * character itself so that they are treated as literal characters by the
 * database. Wraps the cleaned string with leading/trailing {@code %}.
 */
public final class SearchPatternUtil {

    private static final char ESCAPE = '\\';

    private SearchPatternUtil() {
    }

    /**
     * Normalizes a user search string into a safe SQL LIKE pattern.
     *
     * @param search raw user input (may be null or blank)
     * @return escaped pattern like {@code \%query\%}, or {@code null} if input is null/blank
     */
    public static String normalizeSearchPattern(String search) {
        if (search == null || search.isBlank()) {
            return null;
        }
        String clean = search.trim()
                .replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
        return "%" + clean.toLowerCase() + "%";
    }
}

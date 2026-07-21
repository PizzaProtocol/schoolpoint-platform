package ru.ildar.schoolpoint.i18n.service;

import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Generates a human-readable label from an i18n translation key.
 *
 * <p>This component is used exclusively as a <b>fallback</b> when no translation
 * is found in the database for the requested key and language. It converts
 * technical translation keys (e.g. {@code "role.teacher.name"}) into a readable
 * form (e.g. {@code "Teacher"}) so that the UI never displays raw keys even
 * when a translation is missing.
 *
 * <p><b>This is not a replacement for the localization system.</b> It merely
 * produces a displayable string when the translation pipeline has exhausted
 * all lookup options (request cache → application cache → database → fallback
 * language → this generator).
 */
@Component
public class ReadableLabelGenerator {

    /**
     * Translation-key suffixes that mark a key as a display label.
     * Order matters: the first matching suffix is stripped.
     */
    private static final List<String> DISPLAY_SUFFIXES = List.of(
            ".name", ".description", ".title", ".label", ".short_label"
    );

    /**
     * Converts an i18n translation key into a human-readable label.
     *
     * <p>Algorithm:
     * <ol>
     *   <li>If the input is {@code null} or blank, return it unchanged.</li>
     *   <li>Strip the first matching display suffix ({@code .name},
     *       {@code .description}, {@code .title}, {@code .label},
     *       {@code .short_label}) from the end of the key.</li>
     *   <li>Extract the segment after the last dot ({@code .}) — this is
     *       typically the technical name.</li>
     *   <li>Split the segment on underscores ({@code _}) and capitalise each
     *       word (first letter upper-case, rest lower-case).</li>
     *   <li>Join the words with a single space.</li>
     * </ol>
     *
     * <p>Examples:
     * <pre>{@code
     *   toReadableLabel("role.teacher.name")                              → "Teacher"
     *   toReadableLabel("permission.user_create.description")             → "User Create"
     *   toReadableLabel("user.status.pending_email_verification")         → "Pending Email Verification"
     *   toReadableLabel("api.key")                                        → "Key"
     *   toReadableLabel(null)                                             → null
     *   toReadableLabel("")                                               → ""
     * }</pre>
     *
     * @param key the translation key, may be {@code null} or blank
     * @return a human-readable label, or the input itself if it was
     *         {@code null} or blank
     */
    public String toReadableLabel(String key) {
        if (key == null || key.isBlank()) {
            return key;
        }

        String stripped = stripSuffix(key);
        int lastDot = stripped.lastIndexOf('.');
        String segment = (lastDot >= 0) ? stripped.substring(lastDot + 1) : stripped;
        return capitalizeWords(segment);
    }

    private static String stripSuffix(String key) {
        for (String suffix : DISPLAY_SUFFIXES) {
            if (key.endsWith(suffix)) {
                return key.substring(0, key.length() - suffix.length());
            }
        }
        return key;
    }

    private static String capitalizeWords(String segment) {
        String[] words = segment.split("_");
        StringBuilder label = new StringBuilder();
        for (String word : words) {
            if (word.isEmpty()) continue;
            if (!label.isEmpty()) label.append(' ');
            label.append(Character.toUpperCase(word.charAt(0)));
            if (word.length() > 1) {
                label.append(word.substring(1));
            }
        }
        return label.toString();
    }
}
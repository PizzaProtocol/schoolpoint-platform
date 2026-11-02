package ru.ildar.schoolpoint.audit.model;

import java.util.Map;

/**
 * Converts string representations to {@link ResourceType}, including legacy
 * PascalCase values from the old {@code AuditTargetType} format.
 *
 * <p>Resolution order:
 * <ol>
 *   <li>UPPERCASE enum name — current format</li>
 *   <li>Legacy PascalCase (e.g. "User", "ClassTemplate") — backward compatibility</li>
 *   <li>{@link ResourceType#UNKNOWN} — fallback to prevent data loss</li>
 * </ol>
 */
public final class ResourceTypeConverter {

    private static final Map<String, ResourceType> LEGACY_VALUES = Map.ofEntries(
        Map.entry("User", ResourceType.USER),
        Map.entry("Role", ResourceType.ROLE),
        Map.entry("System", ResourceType.SYSTEM),
        Map.entry("Subject", ResourceType.SUBJECT),
        Map.entry("ClassTemplate", ResourceType.CLASS_TEMPLATE),
        Map.entry("ClassLetter", ResourceType.CLASS_LETTER),
        Map.entry("Curriculum", ResourceType.CURRICULUM),
        Map.entry("Program", ResourceType.PROGRAM),
        Map.entry("CurriculumGrade", ResourceType.GRADE),
        Map.entry("CurriculumGradeSubject", ResourceType.GRADE_SUBJECT),
        Map.entry("Topic", ResourceType.TOPIC),
        Map.entry("TopicProposal", ResourceType.TOPIC_PROPOSAL),
        Map.entry("PDF_DOCUMENT", ResourceType.PDF_EXERCISE_DOCUMENT),
        Map.entry("AUDIO_DOCUMENT", ResourceType.AUDIO_DOCUMENT)
    );

    private ResourceTypeConverter() {
    }

    /**
     * Safely converts a string to {@link ResourceType}.
     *
     * @param value string representation (may be null)
     * @return {@link ResourceType} or {@code null} if input is null
     */
    public static ResourceType fromValue(String value) {
        if (value == null) return null;

        try {
            return ResourceType.valueOf(value.toUpperCase());
        } catch (IllegalArgumentException e) {
        }

        ResourceType legacy = LEGACY_VALUES.get(value);
        if (legacy != null) return legacy;

        return ResourceType.UNKNOWN;
    }
}

package ru.ildar.schoolpoint.audit.model;

import java.util.Map;

/**
 * Единый enum типов ресурсов для аудита.
 *
 * <p>Заменяет использование AuditTargetType и строковых констант в {@code targetType}.
 * Единственный источник истины (Single Source of Truth) для типов ресурсов.
 *
 * <p>{@link #UNKNOWN} используется для типов, отсутствующих в enum,
 * чтобы избежать потери данных из-за {@code IllegalArgumentException}.
 *
 * <p>Содержит методы {@link #fromValue(String)} для безопасного преобразования строк
 * в enum-константу с поддержкой legacy-значений (PascalCase-формат из AuditTargetType).
 */
public enum ResourceType {
    USER,
    ROLE,
    PERMISSION,
    SUBJECT,
    SUBJECT_TYPE,
    TOPIC,
    SECTION,
    LESSON,
    QUESTION,
    QUIZ,
    PROGRAM,
    CURRICULUM,
    GRADE,
    GRADE_SUBJECT,
    ACHIEVEMENT,
    SCHOOL,
    ORGANIZATION,
    CLASS_LETTER,
    CLASS_TEMPLATE,
    SYSTEM_CONFIGURATION,
    FEATURE_FLAG,
    PLATFORM_FEATURE,
    NAVIGATION,
    EMAIL_TEMPLATE,
    DELEGATION_RULE,
    PERMISSION_GRANT,
    TOPIC_PROPOSAL,
    USER_SETTINGS,
    IMPORT,
    EXPORT,
    BACKUP,
    INVITATION,
    SYSTEM,
    UNKNOWN;

    /**
     * Карта обратной совместимости: legacy PascalCase-значения из AuditTargetType → ResourceType.
     *
     * <p>Позволяет читать старые записи аудита, где {@code target_type} хранит
     * значения в формате "User", "Role", "Subject" и т.д.
     */
    private static final Map<String, ResourceType> LEGACY_VALUES = Map.ofEntries(
        Map.entry("User", USER),
        Map.entry("Role", ROLE),
        Map.entry("System", SYSTEM),
        Map.entry("Subject", SUBJECT),
        Map.entry("ClassTemplate", CLASS_TEMPLATE),
        Map.entry("ClassLetter", CLASS_LETTER),
        Map.entry("Curriculum", CURRICULUM),
        Map.entry("Program", PROGRAM),
        Map.entry("CurriculumGrade", GRADE),
        Map.entry("CurriculumGradeSubject", GRADE_SUBJECT),
        Map.entry("Topic", TOPIC),
        Map.entry("TopicProposal", TOPIC_PROPOSAL)
    );

    /**
     * Безопасно преобразует строку в {@link ResourceType}.
     *
     * <p>Порядок разрешения:
     * <ol>
     *   <li>Проверка по enum-имени (UPPERCASE) — основной путь для новых данных</li>
     *   <li>Проверка по legacy-значениям (PascalCase) — обратная совместимость с AuditTargetType</li>
     *   <li>Возврат {@link #UNKNOWN} — защита от потери данных</li>
     * </ol>
     *
     * <p>В отличие от {@code AuditTargetType.fromValue()}, НЕ бросает исключение
     * для неизвестных значений — вместо этого возвращает {@link #UNKNOWN}.
     *
     * @param value строковое представление типа ресурса (может быть null)
     * @return {@link ResourceType} или {@code null} если входной параметр null
     */
    public static ResourceType fromValue(String value) {
        if (value == null) return null;

        try {
            return ResourceType.valueOf(value.toUpperCase());
        } catch (IllegalArgumentException e) {
        }

        ResourceType legacy = LEGACY_VALUES.get(value);
        if (legacy != null) return legacy;

        return UNKNOWN;
    }
}

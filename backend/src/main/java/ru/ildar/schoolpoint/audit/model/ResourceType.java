package ru.ildar.schoolpoint.audit.model;

/**
 * Domain enum for audit resource types.
 *
 * <p>Represents the type of resource that an audit event relates to
 * (e.g. USER, ROLE, SUBJECT, SCHOOL).
 *
 * <p>{@link #UNKNOWN} is used for unrecognised values to prevent data loss
 * from {@code IllegalArgumentException}.
 *
 * <p>This enum contains only current-format resource type constants.
 * Legacy string-to-enum conversion (e.g. PascalCase from old
 * {@code AuditTargetType}) is handled by {@link ResourceTypeConverter}.
 *
 * @see ResourceTypeConverter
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
    MEDIA_ASSET,
    PDF_EXERCISE_DOCUMENT,
    AUDIO_DOCUMENT,
    SYSTEM,
    UNKNOWN,
    EDUCATION_SYSTEM;
}

package ru.ildar.schoolpoint.navigation.model.enums;

/**
 * Stable identifiers of application screens.
 *
 * <p>Backend returns these identifiers to clients instead of frontend URLs.
 * Clients (e.g., React) resolve them to platform-specific routes via their
 * own route registry.
 *
 * <p>This enum is a public API contract.
 * Never rename existing constants — it will break clients.
 * Never reorder for semantic reasons — the enum is ordered for readability only.
 * Only append new values at the end.
 */
public enum NavigationTarget {

    DASHBOARD,
    MY_DASHBOARD,
    ROLES,
    PERMISSIONS,
    ROLE_ASSIGNMENT,
    REFERENCE_SUBJECTS,
    REFERENCE_SCHOOLS,
    REFERENCE_GRADES,
    AUDIT,
    SETTINGS,
    USERS,
    SYS_DASHBOARD,
    REFERENCE_LEARNING_AREAS,
    REFERENCE_EDUCATION_SYSTEMS,
    REFERENCE_GRADE_SUBJECTS,

    CONTENT_DASHBOARD,
    TOPICS,
    TOPIC_PROPOSALS,
    LESSONS,
    EXERCISES,
    QUIZZES,
    SCENARIOS,
    PROGRAMS,
    QUESTIONS,
    REFERENCE_SUBJECT_TYPES,
    REFERENCE_CLASS_LETTERS,
    ADMIN_MEDIA_ASSETS,
    MY_AUDIO,
    MEDIA_MANAGEMENT,
    ADMIN_MEDIA_DOCUMENTS;
}

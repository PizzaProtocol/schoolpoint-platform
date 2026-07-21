package ru.ildar.schoolpoint.common.domain;

/**
 * Lifecycle status for all educational content entities
 * (GradeSubject, Topic, Chapter, Lesson, and future Activity).
 *
 * <p>{@code UNDER_REVIEW} will be added when review workflow is implemented.
 */
public enum ContentStatus {
    DRAFT,
    PUBLISHED,
    ARCHIVED
}

package ru.ildar.schoolpoint.education.domain.model;

/**
 * Lifecycle-статус урока (агрегат).
 * <p>
 * Отличается от {@link LessonDocumentStatus}: это состояние самого урока,
 * а не отдельного снапшота документа. {@code published_version != null}
 * означает наличие опубликованного снапшота и сохраняется при
 * архивировании (archive invariant, см. RFC).
 */
public enum LessonStatus {
    DRAFT,
    PUBLISHED,
    ARCHIVED
}
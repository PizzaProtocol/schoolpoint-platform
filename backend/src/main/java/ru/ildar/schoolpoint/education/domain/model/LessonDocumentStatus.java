package ru.ildar.schoolpoint.education.domain.model;

/**
 * Состояние конкретного снапшота документа урока.
 * <p>
 * Это НЕ lifecycle агрегата (см. {@link LessonStatus}); описывает статус
 * отдельной строки {@code lesson_document}:
 * <ul>
 *   <li>{@code DRAFT} — mutable, одна активная строка на урок;</li>
 *   <li>{@code PUBLISHED} — immutable опубликованный снапшот.</li>
 * </ul>
 */
public enum LessonDocumentStatus {
    DRAFT,
    PUBLISHED
}
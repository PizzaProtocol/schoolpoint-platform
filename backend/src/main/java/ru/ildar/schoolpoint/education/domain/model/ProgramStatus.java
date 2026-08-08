package ru.ildar.schoolpoint.education.domain.model;

/**
 * Бизнес-статус образовательной программы (ADR-014 Copy-on-Write).
 * <p>
 * Статус производный — выводится из {@link Program#isArchived()}
 * и {@link Program#isPublished()} (см. {@link Program#getStatus()}).
 * <p>
 * Жизненный цикл: {@code DRAFT → PUBLISHED → (создание черновика) → DRAFT},
 * при архивации опубликованной версии статус меняется на ARCHIVED.
 */
public enum ProgramStatus {

    DRAFT,
    PUBLISHED,
    ARCHIVED
}

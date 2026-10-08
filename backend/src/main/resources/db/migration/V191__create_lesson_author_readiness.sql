-- =============================================================================
-- V191: Lesson Author Readiness — explicit human confirmation per lesson
-- =============================================================================
-- Introduces the lesson_author_readiness table: a 1:1 state row per lesson
-- holding the author's explicit readiness confirmation.
--
-- Layer separation (no merging with system readiness):
--   - system readiness (MIN_EXERCISES) -> lesson_readiness_requirement (V190),
--     computed values, NOT affected by this table;
--   - author readiness                 -> this table (persisted fact);
--   - publication status               -> lesson.status (untouched here).
--
-- No backfill: lessons without a row read as authorReady = false
-- (lazy default, same as Phase 1).
-- No history retention: unconfirm clears confirmed_by/confirmed_at.
-- =============================================================================

CREATE TABLE lesson_author_readiness (
    id            BIGSERIAL   PRIMARY KEY,
    lesson_id     BIGINT      NOT NULL,
    confirmed     BOOLEAN     NOT NULL DEFAULT false,
    confirmed_by  BIGINT      NULL,
    confirmed_at  TIMESTAMPTZ NULL,
    -- Audit fields (matching ContentBaseEntity pattern)
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by    BIGINT      NOT NULL,
    updated_by    BIGINT      NOT NULL,
    version       BIGINT      NOT NULL DEFAULT 0,
    deleted_at    TIMESTAMPTZ NULL,
    is_deleted    BOOLEAN     NOT NULL DEFAULT false
);

-- Lifecycle bound to the lesson (same as V190 readiness requirements).
ALTER TABLE lesson_author_readiness
    ADD CONSTRAINT fk_lar_lesson
    FOREIGN KEY (lesson_id) REFERENCES lesson(id)
    ON DELETE CASCADE;

-- 1:1 mapping for active rows (soft-delete aware, per project convention).
CREATE UNIQUE INDEX uq_lar_lesson_active
    ON lesson_author_readiness(lesson_id)
    WHERE is_deleted = false;

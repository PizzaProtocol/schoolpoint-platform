-- =============================================================================
-- V194: Lesson Editor State — per-user UI state of the Lesson Editor
-- =============================================================================
-- Introduces the lesson_editor_state table: at most one active row per
-- (user, lesson) holding the viewer's personal editor state.
--
-- Layer separation (why a new table instead of the lesson document):
--   - lesson_document.content (V139) is SHARED lesson content: every PUT
--     bumps documentVersion, feeds optimistic locking (409), is deep-copied
--     into immutable PUBLISHED snapshots and evaluated by
--     MeaningfulContentPolicy. Personal viewer state (which PDF panel the
--     current user has open) must not churn versions, trigger conflicts, or
--     leak into published snapshots — and must not be clobbered by co-authors
--     (last-writer-wins on shared state). Hence per-user ownership here.
--   - user_preferences has no lesson dimension (one global row per user),
--     so per-lesson editor state does not fit there either.
--
-- Semantics:
--   - missing row = expandedPdfBlockId NULL (lazy default, no backfill);
--   - PUT null clears the value, the row stays (no history in this phase);
--   - shape is validated in Java (@Pattern + service); the CHECK below is
--     defense-in-depth at the storage boundary;
--   - lifecycle bound to the lesson (ON DELETE CASCADE); user rows are NOT
--     FK-bound (same convention as lesson_author_readiness.confirmed_by).
-- =============================================================================

CREATE TABLE lesson_editor_state (
    id                      BIGSERIAL   PRIMARY KEY,
    user_id                 BIGINT      NOT NULL,
    lesson_id               BIGINT      NOT NULL,
    expanded_pdf_block_id   VARCHAR(36) NULL,
    -- Audit fields (matching ContentBaseEntity pattern)
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by              BIGINT      NOT NULL,
    updated_by              BIGINT      NOT NULL,
    version                 BIGINT      NOT NULL DEFAULT 0,
    deleted_at              TIMESTAMPTZ NULL,
    is_deleted              BOOLEAN     NOT NULL DEFAULT false,
    CONSTRAINT chk_lesson_editor_state_block_id
        CHECK (expanded_pdf_block_id IS NULL
            OR expanded_pdf_block_id ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$')
);

-- Lifecycle bound to the lesson.
ALTER TABLE lesson_editor_state
    ADD CONSTRAINT fk_lesson_editor_state_lesson
    FOREIGN KEY (lesson_id) REFERENCES lesson(id)
    ON DELETE CASCADE;

-- At most one active row per (user, lesson), soft-delete aware,
-- per project convention (cf. V191 uq_lar_lesson_active).
CREATE UNIQUE INDEX uq_lesson_editor_state_user_lesson_active
    ON lesson_editor_state(user_id, lesson_id)
    WHERE is_deleted = false;

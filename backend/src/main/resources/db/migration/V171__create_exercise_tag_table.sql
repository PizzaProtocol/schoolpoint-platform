-- =============================================================================
-- V171: Exercise Library — create exercise_tag junction table
-- =============================================================================
-- Links exercises to tags from the existing tag table (assessment module).
-- The existing TagEntity and tag table are reused — no new tag entity is created.
--
-- FK targets:
--   exercise_id  → exercise(id)  ON DELETE CASCADE
--   tag_id       → tag(id)       ON DELETE RESTRICT
--
-- CASCADE on exercise_id: junction rows have no independent meaning.
-- RESTRICT on tag_id: prevents deleting a tag that is assigned to exercises.
-- =============================================================================

CREATE TABLE exercise_tag (
    exercise_id     BIGINT NOT NULL,
    tag_id          UUID NOT NULL,
    PRIMARY KEY (exercise_id, tag_id),
    CONSTRAINT fk_etag_exercise
        FOREIGN KEY (exercise_id)
        REFERENCES exercise(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_etag_tag
        FOREIGN KEY (tag_id)
        REFERENCES tag(id)
        ON DELETE RESTRICT
);

-- Index for reverse lookup: find all exercises for a given tag
CREATE INDEX idx_exercise_tag_tag
    ON exercise_tag(tag_id);

-- =============================================================================
-- V170: Exercise Library — create exercise_topics junction table
-- =============================================================================
-- Links exercises to the topics they are associated with.
-- An exercise can span multiple topics; a topic can contain multiple exercises.
--
-- This table will be backfilled from the existing exercise.topic_id column
-- in migration V173. The legacy exercise.topic_id column is preserved
-- temporarily for backward compatibility.
--
-- FK targets:
--   exercise_id  → exercise(id)  ON DELETE CASCADE
--   topic_id     → topic(id)     ON DELETE RESTRICT
--
-- CASCADE on exercise_id: junction rows have no independent meaning.
-- RESTRICT on topic_id: prevents deleting a topic that has exercises.
-- =============================================================================

CREATE TABLE exercise_topics (
    exercise_id     BIGINT NOT NULL,
    topic_id        BIGINT NOT NULL,
    PRIMARY KEY (exercise_id, topic_id),
    CONSTRAINT fk_et_exercise
        FOREIGN KEY (exercise_id)
        REFERENCES exercise(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_et_topic
        FOREIGN KEY (topic_id)
        REFERENCES topic(id)
        ON DELETE RESTRICT
);

-- Index for reverse lookup: find all exercises for a given topic
CREATE INDEX idx_exercise_topics_topic
    ON exercise_topics(topic_id);

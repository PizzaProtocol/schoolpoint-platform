-- =============================================================================
-- V169: Exercise Library — create exercise_grades junction table
-- =============================================================================
-- Links exercises to the grade levels (program_grade) they are intended for.
-- An exercise can target multiple grades; a grade can contain multiple exercises.
--
-- FK targets:
--   exercise_id        → exercise(id)       ON DELETE CASCADE
--   program_grade_id   → program_grade(id)  ON DELETE RESTRICT
--
-- CASCADE on exercise_id: junction rows have no independent meaning.
-- RESTRICT on program_grade_id: prevents deleting a grade that has exercises.
-- =============================================================================

CREATE TABLE exercise_grades (
    exercise_id         BIGINT NOT NULL,
    program_grade_id    BIGINT NOT NULL,
    PRIMARY KEY (exercise_id, program_grade_id),
    CONSTRAINT fk_eg_exercise
        FOREIGN KEY (exercise_id)
        REFERENCES exercise(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_eg_program_grade
        FOREIGN KEY (program_grade_id)
        REFERENCES program_grade(id)
        ON DELETE RESTRICT
);

-- Index for reverse lookup: find all exercises for a given grade
CREATE INDEX idx_exercise_grades_grade
    ON exercise_grades(program_grade_id);

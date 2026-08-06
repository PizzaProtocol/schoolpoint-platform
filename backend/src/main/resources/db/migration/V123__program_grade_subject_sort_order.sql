-- =============================================================
-- V123: Program structure — subject ordering within a grade
-- =============================================================
-- Adds sort_order to program_grade_subject so the structure editor
-- can reorder subjects inside a ProgramGrade (Program → Grade → Subject).
-- =============================================================

ALTER TABLE program_grade_subject
    ADD COLUMN sort_order INT NOT NULL DEFAULT 0;

-- Backfill existing rows per grade in insertion order.
WITH ranked AS (
    SELECT id, ROW_NUMBER() OVER (PARTITION BY program_grade_id ORDER BY id) AS rn
    FROM program_grade_subject
    WHERE is_deleted = FALSE
)
UPDATE program_grade_subject pgs
SET sort_order = ranked.rn
FROM ranked
WHERE pgs.id = ranked.id;

-- Partial unique index mirrors the pattern used by other children
-- (curriculum, topic, lesson, activity): unique per parent while active.
CREATE UNIQUE INDEX uq_program_grade_subject_sort_order
    ON program_grade_subject(program_grade_id, sort_order)
    WHERE is_deleted = FALSE;

COMMENT ON COLUMN program_grade_subject.sort_order IS
    'Order of the subject within its program grade (ProgramGrade).';

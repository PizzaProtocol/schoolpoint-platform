-- V134: ProgramGrade — add sort_order for grade ordering within program
ALTER TABLE program_grade ADD COLUMN sort_order INT NOT NULL DEFAULT 0;

-- Backfill existing rows per program in insertion order
WITH ranked AS (
    SELECT id, ROW_NUMBER() OVER (PARTITION BY program_id ORDER BY id) AS rn
    FROM program_grade
    WHERE is_deleted = FALSE
)
UPDATE program_grade pg
SET sort_order = ranked.rn
FROM ranked
WHERE pg.id = ranked.id;

-- Partial unique index: unique sort_order within program
CREATE UNIQUE INDEX uq_program_grade_sort_order
    ON program_grade(program_id, sort_order)
    WHERE is_deleted = FALSE;

-- =============================================================
-- V115: Curriculum — backfill program_grade_subject_id
-- =============================================================
-- Maps legacy grade_subject_id to new program_grade_subject_id.
-- If any curriculum cannot be mapped, migration stops.
-- =============================================================

-- Backfill from grade_subject_id
UPDATE curriculum c
SET program_grade_subject_id = (
    SELECT pgs.id
    FROM grade_subject gs
    JOIN program_grade pg
        ON pg.program_id = gs.program_id
       AND pg.grade_level_id = gs.grade_id
       AND pg.is_deleted = false
    JOIN program_grade_subject pgs
        ON pgs.program_grade_id = pg.id
       AND pgs.subject_id = gs.subject_id
       AND pgs.is_deleted = false
    WHERE gs.id = c.grade_subject_id
      AND gs.is_deleted = false
)
WHERE c.grade_subject_id IS NOT NULL
  AND c.program_grade_subject_id IS NULL
  AND c.is_deleted = false;

-- Verify: all curriculum with grade_subject_id have program_grade_subject_id
DO $$
DECLARE
    orphan_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO orphan_count
    FROM curriculum
    WHERE grade_subject_id IS NOT NULL
      AND program_grade_subject_id IS NULL
      AND is_deleted = false;

    IF orphan_count > 0 THEN
        RAISE EXCEPTION 'Migration failed: % curriculum records cannot be mapped to program_grade_subject', orphan_count;
    END IF;
END $$;

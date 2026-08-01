-- =============================================================================
-- V106: Seed grade levels for RUSSIA education system (grades 1–11)
-- =============================================================================

INSERT INTO grade_level (code, name, sort_order, education_system_id, is_active, created_by, updated_by, is_deleted)
SELECT v.code, v.name, v.sort_order, es.id, true, 0, 0, false
FROM education_system es
CROSS JOIN (VALUES
    ('GRADE_1',  '1 класс',   1),
    ('GRADE_2',  '2 класс',   2),
    ('GRADE_3',  '3 класс',   3),
    ('GRADE_4',  '4 класс',   4),
    ('GRADE_5',  '5 класс',   5),
    ('GRADE_6',  '6 класс',   6),
    ('GRADE_7',  '7 класс',   7),
    ('GRADE_8',  '8 класс',   8),
    ('GRADE_9',  '9 класс',   9),
    ('GRADE_10', '10 класс', 10),
    ('GRADE_11', '11 класс', 11)
) AS v(code, name, sort_order)
WHERE es.code = 'RUSSIA'
  AND NOT EXISTS (
      SELECT 1 FROM grade_level gl
      WHERE gl.code = v.code
        AND gl.education_system_id = es.id
        AND gl.is_deleted = FALSE
  );

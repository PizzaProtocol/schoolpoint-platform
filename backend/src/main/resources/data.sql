ALTER TABLE subject_type DROP CONSTRAINT IF EXISTS uk_subject_type_name;
DROP INDEX IF EXISTS uk_subject_type_name;

DELETE FROM subject_type
WHERE id NOT IN (
    SELECT MIN(id)
    FROM subject_type
    GROUP BY LOWER(TRIM(name))
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_subject_type_name_ci ON subject_type (LOWER(name));

CREATE UNIQUE INDEX IF NOT EXISTS uk_grade_scale_name_ci ON grade_scales (LOWER(name));
CREATE UNIQUE INDEX IF NOT EXISTS ux_subject_dictionary_name_type ON subject_dictionary (LOWER(name), subject_type_id);

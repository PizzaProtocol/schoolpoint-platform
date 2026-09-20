-- V184: Add authoring answer configuration to PDF exercise fields.
-- Stores multiple correct answer variants per field (JSON array as TEXT),
-- and grading flags: case_sensitive, exact_match.
-- Legacy rows remain NULL / FALSE and are treated as "no correct answer set".

ALTER TABLE pdf_exercise_fields
    ADD COLUMN correct_answers TEXT,
    ADD COLUMN case_sensitive BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN exact_match BOOLEAN NOT NULL DEFAULT FALSE;

-- Normalize legacy defaults (already set via DEFAULT, but ensure explicit)
UPDATE pdf_exercise_fields
SET case_sensitive = FALSE
WHERE case_sensitive IS NULL;

UPDATE pdf_exercise_fields
SET exact_match = FALSE
WHERE exact_match IS NULL;

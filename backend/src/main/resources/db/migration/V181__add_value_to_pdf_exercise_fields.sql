-- Persist authoring Fill values for PDF exercise fields (TEXT / CHECKBOX).
-- Previously pdf_exercise_fields was authoring-only without value column.
ALTER TABLE pdf_exercise_fields ADD COLUMN value VARCHAR(4000);

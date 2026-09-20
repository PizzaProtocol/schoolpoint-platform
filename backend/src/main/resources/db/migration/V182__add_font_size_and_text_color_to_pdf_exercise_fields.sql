-- Add font size and text color for PDF TEXT fields
ALTER TABLE pdf_exercise_fields ADD COLUMN font_size INTEGER;
ALTER TABLE pdf_exercise_fields ADD COLUMN text_color VARCHAR(7);

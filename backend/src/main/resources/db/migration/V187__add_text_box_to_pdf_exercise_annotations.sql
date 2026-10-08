-- PDF Exercise Text-Box annotations: free-text blocks placed over pages/images.
-- Position reuses points (single PDF point); content + font size are new columns.
-- Existing rows (PENCIL/BRUSH/HIGHLIGHT) keep NULL text columns.

ALTER TABLE pdf_exercise_annotations
    ADD COLUMN text_content TEXT,
    ADD COLUMN font_size DOUBLE PRECISION;

ALTER TABLE pdf_exercise_annotations
    DROP CONSTRAINT chk_pdf_exercise_annotations_type;

ALTER TABLE pdf_exercise_annotations
    ADD CONSTRAINT chk_pdf_exercise_annotations_type
        CHECK (type IN ('PENCIL', 'BRUSH', 'HIGHLIGHT', 'TEXT_BOX'));

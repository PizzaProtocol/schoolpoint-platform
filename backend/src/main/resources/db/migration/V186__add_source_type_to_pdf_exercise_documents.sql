-- Interactive Image (Phase 9 M1): extend PDF exercise documents with a source type.
-- Hierarchy stays Exercise (1:N) PdfExerciseDocument (1:N) PdfExerciseField(/Annotations).
-- IMAGE documents represent a single image (page_count = 1, page_index = 0 everywhere);
-- the binary is stored via the MediaAsset subsystem (IMAGE asset, magic-bytes verified).
-- Field/annotation tables are reused unchanged (rects in original image pixels for IMAGE).

ALTER TABLE pdf_exercise_documents
    ADD COLUMN source_type VARCHAR(10) NOT NULL DEFAULT 'PDF',
    ADD COLUMN image_width INTEGER,
    ADD COLUMN image_height INTEGER;

ALTER TABLE pdf_exercise_documents
    ADD CONSTRAINT chk_pdf_exercise_documents_source_type
        CHECK (source_type IN ('PDF', 'IMAGE')),
    ADD CONSTRAINT chk_pdf_exercise_documents_image_dims
        CHECK (
            (source_type = 'PDF' AND image_width IS NULL AND image_height IS NULL)
            OR (source_type = 'IMAGE' AND image_width > 0 AND image_height > 0)
        );

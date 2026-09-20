-- V183: Add display title to pdf_exercise_documents.
-- Source of truth for Interactive PDF display name (separate from QuestionVersion.title and MediaAsset.originalName).
-- Physical file (MediaAsset) is never renamed.
-- Backfill with MediaAsset.original_name to avoid copying UI prefix "Интерактивный PDF: " from QuestionVersion.title.

ALTER TABLE pdf_exercise_documents
    ADD COLUMN title VARCHAR(255);

-- Backfill from physical file name (fallback for legacy/NULL)
UPDATE pdf_exercise_documents d
SET title = ma.original_name
FROM media_asset ma
WHERE ma.id = d.media_asset_id
  AND d.title IS NULL;

-- Safety fallback if media_asset missing (should not happen)
UPDATE pdf_exercise_documents
SET title = 'Интерактивный PDF'
WHERE title IS NULL;

ALTER TABLE pdf_exercise_documents
    ALTER COLUMN title SET NOT NULL;

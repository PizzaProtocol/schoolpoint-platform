-- E1.2: store per-source-page PDF geometry (CropBox, dimensions, rotation).
-- NULL is a valid legacy fallback (server validates against A4 595x842).
-- Fields/annotations coordinates remain in unrotated PDF user space (bottom-left origin).

ALTER TABLE pdf_exercise_documents
    ADD COLUMN page_geometry JSONB;

COMMENT ON COLUMN pdf_exercise_documents.page_geometry IS
    'Optional per-source-page PDF geometry array: [{pageIndex, widthPt, heightPt, rotation, cropBoxX, cropBoxY, cropBoxWidth, cropBoxHeight}]. NULL = legacy A4 fallback.';

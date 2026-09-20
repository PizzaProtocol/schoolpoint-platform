-- Add source_page_indices to pdf_exercise_documents for page deletion support.
-- Stores the ordered list of original PDF page indices (0-based) that belong to
-- this exercise. NULL means "all pages" (backward-compatible default).
-- Example: [0, 2, 3, 4] means original pages 1, 3, 4, 5 are included.

ALTER TABLE pdf_exercise_documents
    ADD COLUMN source_page_indices TEXT;

-- Backward-compatible default: existing exercises include all pages.
-- NULL is treated as "all pages" by the application layer.

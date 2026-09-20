-- V180: Link PDF exercise documents to Questions.
-- Goal: Interactive PDF must be a Question (type INTERACTIVE_PDF) -> PdfExerciseDocument.
-- Keep exercise_id for backward compat, add nullable question_id FK (one doc per question).
-- Existing rows keep question_id = NULL (orphan legacy materials).

ALTER TABLE pdf_exercise_documents
    ADD COLUMN question_id UUID;

ALTER TABLE pdf_exercise_documents
    ADD CONSTRAINT fk_pdf_exercise_documents_question
        FOREIGN KEY (question_id) REFERENCES question (id) ON DELETE SET NULL;

-- One active document per question (partial unique index)
CREATE UNIQUE INDEX idx_pdf_exercise_documents_question_unique
    ON pdf_exercise_documents (question_id)
    WHERE question_id IS NOT NULL AND is_deleted = FALSE;

CREATE INDEX idx_pdf_exercise_documents_question
    ON pdf_exercise_documents (question_id)
    WHERE is_deleted = FALSE;

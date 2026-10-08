-- V188: Student attempts on interactive PDF/IMAGE exercise documents.
--
-- Stores one row per submit: the student's raw answers (answer_json, keyed by
-- pdf_exercise_fields.id as string) plus a grading snapshot (snapshot_json)
-- with the reference answers and flags at submit time, so later authoring
-- edits never rewrite history. Mirrors question_attempt semantics, except
-- correct / earned_points are NULLABLE: fields without reference answers
-- (empty correct_answers) are NOT_EVALUATED instead of failed.

CREATE TABLE pdf_exercise_attempt (
    id UUID PRIMARY KEY,
    student_id BIGINT NOT NULL,
    pdf_document_id UUID NOT NULL,
    answer_json JSONB NOT NULL,
    snapshot_json JSONB NOT NULL,
    correct BOOLEAN,
    earned_points INT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT fk_pdf_exercise_attempt_student FOREIGN KEY (student_id) REFERENCES users (id),
    CONSTRAINT fk_pdf_exercise_attempt_document FOREIGN KEY (pdf_document_id) REFERENCES pdf_exercise_documents (id)
);

CREATE INDEX idx_pdf_exercise_attempt_student ON pdf_exercise_attempt (student_id);
CREATE INDEX idx_pdf_exercise_attempt_document ON pdf_exercise_attempt (pdf_document_id);

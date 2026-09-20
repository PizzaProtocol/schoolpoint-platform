-- PDF Exercise Persistence (Phase 1): Authoring model for PDF-based exercises.
-- Hierarchy: Exercise (1:N) PdfExerciseDocument (1:N) PdfExerciseField.
-- The binary PDF is handled by the MediaAsset subsystem; tables below hold
-- only a media_asset_id reference (no duplicated filename/mime/size metadata).
-- PDF points are stored as DOUBLE PRECISION (not FLOAT/REAL).
-- No student data: PdfExerciseField has NO `value` column (Authoring model).

-- Make MediaAsset reusable outside the Lesson domain: PDFs for exercises are
-- uploaded via the MediaAsset subsystem but are NOT owned by any lesson.
ALTER TABLE media_asset
    ALTER COLUMN lesson_id DROP NOT NULL;

CREATE TABLE pdf_exercise_documents (
    id             UUID         NOT NULL,
    exercise_id    BIGINT       NOT NULL,
    media_asset_id BIGINT       NOT NULL,
    page_count     INTEGER      NOT NULL,
    version        BIGINT       NOT NULL DEFAULT 0,
    created_by     BIGINT       NOT NULL,
    updated_by     BIGINT       NOT NULL,
    created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at     TIMESTAMP,
    is_deleted     BOOLEAN      NOT NULL DEFAULT FALSE,
    CONSTRAINT pk_pdf_exercise_documents PRIMARY KEY (id),
    CONSTRAINT fk_pdf_exercise_documents_exercise
        FOREIGN KEY (exercise_id) REFERENCES exercise (id),
    CONSTRAINT fk_pdf_exercise_documents_media_asset
        FOREIGN KEY (media_asset_id) REFERENCES media_asset (id)
);

CREATE INDEX idx_pdf_exercise_documents_exercise
    ON pdf_exercise_documents (exercise_id)
    WHERE is_deleted = FALSE;

CREATE TABLE pdf_exercise_fields (
    id              UUID           NOT NULL,
    pdf_document_id UUID           NOT NULL,
    page_index      INTEGER        NOT NULL,
    sort_order      INTEGER        NOT NULL,
    x               DOUBLE PRECISION NOT NULL,
    y               DOUBLE PRECISION NOT NULL,
    width           DOUBLE PRECISION NOT NULL,
    height          DOUBLE PRECISION NOT NULL,
    field_type      VARCHAR(50)    NOT NULL,
    name            VARCHAR(255),
    required        BOOLEAN        NOT NULL DEFAULT FALSE,
    read_only       BOOLEAN        NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_pdf_exercise_fields PRIMARY KEY (id),
    CONSTRAINT fk_pdf_exercise_fields_document
        FOREIGN KEY (pdf_document_id) REFERENCES pdf_exercise_documents (id)
);

CREATE INDEX idx_pdf_exercise_fields_document_page_order
    ON pdf_exercise_fields (pdf_document_id, page_index, sort_order);
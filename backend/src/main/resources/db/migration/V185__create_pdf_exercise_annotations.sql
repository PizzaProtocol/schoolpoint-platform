-- PDF Exercise Annotations (Phase 7.1): persistent strokes for embedded + fullscreen PDF
-- Same FK as pdf_exercise_fields -> pdf_exercise_documents
-- Points/rects stored as JSON TEXT (PDF coordinates, bottom-left origin, points)
-- width/opacity/color are immutable per annotation; tool preferences are NOT persisted here.

CREATE TABLE pdf_exercise_annotations (
    id              UUID             NOT NULL,
    pdf_document_id UUID             NOT NULL,
    page_index      INTEGER          NOT NULL,
    sort_order      INTEGER          NOT NULL,
    type            VARCHAR(20)      NOT NULL,
    color           VARCHAR(20)      NOT NULL,
    opacity         DOUBLE PRECISION NOT NULL,
    width           DOUBLE PRECISION,
    points          TEXT,
    rects           TEXT,
    created_at      TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_pdf_exercise_annotations PRIMARY KEY (id),
    CONSTRAINT fk_pdf_exercise_annotations_document
        FOREIGN KEY (pdf_document_id) REFERENCES pdf_exercise_documents (id) ON DELETE CASCADE,
    CONSTRAINT chk_pdf_exercise_annotations_type
        CHECK (type IN ('PENCIL', 'BRUSH', 'HIGHLIGHT'))
);

CREATE INDEX idx_pdf_exercise_annotations_document_page_order
    ON pdf_exercise_annotations (pdf_document_id, page_index, sort_order);

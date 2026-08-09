-- RFC: docs/LESSON_DOCUMENT_RFC.md
-- LessonDocument: версионированный структурированный документ урока.
-- - document_version: версия содержимого (инкремент на каждый save draft)
-- - lock_version: optimistic locking (JPA @Version через @AttributeOverride)
-- - schema_version: версия формата документа (v1 = SchoolPoint Text AST)
-- - status: DRAFT (mutable, одна активная строка на урок) | PUBLISHED (immutable снапшоты)

CREATE TABLE lesson_document (
    id               BIGINT       GENERATED ALWAYS AS IDENTITY,
    lesson_id        BIGINT       NOT NULL,
    document_version INTEGER      NOT NULL,
    lock_version     BIGINT       NOT NULL DEFAULT 0,
    schema_version   INTEGER      NOT NULL DEFAULT 1,
    status           VARCHAR(20)  NOT NULL DEFAULT 'DRAFT',
    content          JSONB        NOT NULL,
    created_by       BIGINT       NOT NULL,
    updated_by       BIGINT       NOT NULL,
    created_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at       TIMESTAMP,
    is_deleted       BOOLEAN      NOT NULL DEFAULT FALSE,
    CONSTRAINT pk_lesson_document PRIMARY KEY (id),
    CONSTRAINT fk_lesson_document_lesson FOREIGN KEY (lesson_id) REFERENCES lesson(id)
);

-- Draft: ровно одна активная mutable-строка на урок.
CREATE UNIQUE INDEX uq_lesson_document_active_draft
    ON lesson_document (lesson_id)
    WHERE status = 'DRAFT' AND is_deleted = FALSE;

-- Published снапшоты: immutable, документная версия не повторяется на урок.
CREATE UNIQUE INDEX uq_lesson_document_published_version
    ON lesson_document (lesson_id, document_version)
    WHERE status = 'PUBLISHED' AND is_deleted = FALSE;

-- Основной индекс выборки строк урока (draft + published head).
CREATE INDEX idx_lesson_document_lesson_status
    ON lesson_document (lesson_id, status)
    WHERE is_deleted = FALSE;
-- RFC: docs/LESSON_DOCUMENT_RFC.md — R2 (минимальный Assets Module).
-- media_asset: файл-актив урока. Хранится в MediaStorage (local/S3),
-- в БД — только метаданные + unique storage_key.
-- asset_type: IMAGE | FILE | VIDEO (AUDIO в V1 не добавляем).

CREATE TABLE media_asset (
    id            BIGINT       GENERATED ALWAYS AS IDENTITY,
    lesson_id     BIGINT       NOT NULL,
    asset_type    VARCHAR(20)  NOT NULL,
    original_name VARCHAR(255) NOT NULL,
    storage_key   VARCHAR(255) NOT NULL,
    mime_type     VARCHAR(127) NOT NULL,
    size_bytes    BIGINT       NOT NULL,
    sha256        VARCHAR(64)  NOT NULL,
    version       BIGINT       NOT NULL DEFAULT 0,
    created_by    BIGINT       NOT NULL,
    updated_by    BIGINT       NOT NULL,
    created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at    TIMESTAMP,
    is_deleted    BOOLEAN      NOT NULL DEFAULT FALSE,
    CONSTRAINT pk_media_asset PRIMARY KEY (id),
    CONSTRAINT fk_media_asset_lesson FOREIGN KEY (lesson_id) REFERENCES lesson (id)
);

-- storage_key server-generated (UUID): уникален для активных активов.
CREATE UNIQUE INDEX uq_media_asset_storage_key
    ON media_asset (storage_key)
    WHERE is_deleted = FALSE;

-- Основной индекс выборки активов урока.
CREATE INDEX idx_media_asset_lesson
    ON media_asset (lesson_id)
    WHERE is_deleted = FALSE;
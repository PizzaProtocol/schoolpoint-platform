-- =============================================================================
-- V68: Create learning_area table and add FK to subject tables
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Create learning_area table
-- ---------------------------------------------------------------------------
CREATE TABLE learning_area (
    id              BIGSERIAL PRIMARY KEY,
    code            VARCHAR(50)  NOT NULL,
    name            VARCHAR(100) NOT NULL,
    name_key        VARCHAR(255) NOT NULL,
    description_key VARCHAR(255),
    icon            VARCHAR(50),
    color           VARCHAR(20),
    sort_order      INT          NOT NULL,
    is_active       BOOLEAN      NOT NULL DEFAULT true,
    created_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    version         BIGINT       NOT NULL DEFAULT 0,
    created_by      BIGINT       NOT NULL,
    updated_by      BIGINT       NOT NULL,
    deleted_at      TIMESTAMP,
    is_deleted      BOOLEAN      NOT NULL DEFAULT false,
    CONSTRAINT uk_learning_area_code UNIQUE (code)
);

CREATE INDEX idx_learning_area_active ON learning_area(is_active);
CREATE INDEX idx_learning_area_sort   ON learning_area(sort_order);

-- ---------------------------------------------------------------------------
-- 2. Add FK to subject (new dictionary entity)
-- ---------------------------------------------------------------------------
ALTER TABLE subject
    ADD COLUMN learning_area_id BIGINT,
    ADD CONSTRAINT fk_s_learning_area
        FOREIGN KEY (learning_area_id) REFERENCES learning_area(id);

CREATE INDEX idx_subject_learning_area ON subject(learning_area_id);

-- ---------------------------------------------------------------------------
-- 3. Add FK to subject_dictionary (legacy dictionary entity)
-- ---------------------------------------------------------------------------
ALTER TABLE subject_dictionary
    ADD COLUMN learning_area_id BIGINT,
    ADD CONSTRAINT fk_sd_learning_area
        FOREIGN KEY (learning_area_id) REFERENCES learning_area(id);

CREATE INDEX idx_subject_dictionary_learning_area ON subject_dictionary(learning_area_id);

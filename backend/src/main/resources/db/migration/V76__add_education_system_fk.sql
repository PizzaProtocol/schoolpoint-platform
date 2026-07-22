-- =============================================================================
-- V76: Add education_system_id to learning_area and subject_type
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Add FK to learning_area
-- ---------------------------------------------------------------------------
ALTER TABLE learning_area
    ADD COLUMN education_system_id BIGINT,
    ADD CONSTRAINT fk_la_education_system
        FOREIGN KEY (education_system_id) REFERENCES education_system(id)
        ON DELETE RESTRICT;

CREATE INDEX idx_learning_area_education_system ON learning_area(education_system_id);

-- ---------------------------------------------------------------------------
-- 2. Add FK to subject_type
-- ---------------------------------------------------------------------------
ALTER TABLE subject_type
    ADD COLUMN education_system_id BIGINT,
    ADD CONSTRAINT fk_st_education_system
        FOREIGN KEY (education_system_id) REFERENCES education_system(id)
        ON DELETE RESTRICT;

CREATE INDEX idx_subject_type_education_system ON subject_type(education_system_id);

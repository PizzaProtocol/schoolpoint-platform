-- =============================================================================
-- V89: Add school_id and education_system_id to school_classes
-- =============================================================================
-- Links each school class to its owning school (required for AcademicContext)
-- and adds optional education system override per class.
-- =============================================================================

ALTER TABLE school_classes
    ADD COLUMN school_id BIGINT,
    ADD COLUMN education_system_id BIGINT,
    ADD CONSTRAINT fk_sc_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE RESTRICT,
    ADD CONSTRAINT fk_sc_education_system FOREIGN KEY (education_system_id) REFERENCES education_system(id) ON DELETE RESTRICT;

CREATE INDEX idx_school_classes_school ON school_classes(school_id);
CREATE INDEX idx_school_classes_education_system ON school_classes(education_system_id);

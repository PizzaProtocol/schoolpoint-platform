-- =============================================================================
-- V86: Add school_id to profiles
-- =============================================================================
-- Teachers, students, and parents are now linked to their school.
-- School is the primary context for all educational activities.
-- school_id is nullable initially for existing profiles; backfilled in V87.
-- =============================================================================

ALTER TABLE teacher_profiles
    ADD COLUMN school_id BIGINT,
    ADD CONSTRAINT fk_tp_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE RESTRICT;

ALTER TABLE student_profiles
    ADD COLUMN school_id BIGINT,
    ADD CONSTRAINT fk_sp_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE RESTRICT;

ALTER TABLE parent_profiles
    ADD COLUMN school_id BIGINT,
    ADD CONSTRAINT fk_pp_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE RESTRICT;

CREATE INDEX idx_teacher_profiles_school ON teacher_profiles(school_id);
CREATE INDEX idx_student_profiles_school ON student_profiles(school_id);
CREATE INDEX idx_parent_profiles_school ON parent_profiles(school_id);

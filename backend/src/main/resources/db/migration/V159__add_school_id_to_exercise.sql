-- Add school_id to exercise for multi-tenancy support.
-- Existing exercises are set to NULL (cross-school/system-level).
ALTER TABLE exercise ADD COLUMN school_id BIGINT;

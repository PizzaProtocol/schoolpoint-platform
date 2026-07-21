-- ============================================================
-- V53: Add target_code to audit_events
-- ============================================================

ALTER TABLE audit_events ADD COLUMN target_code VARCHAR(255);

COMMENT ON COLUMN audit_events.target_code IS 'Стабильный бизнес-идентификатор цели (например ADMINISTRATOR для роли, jdoe для пользователя)';

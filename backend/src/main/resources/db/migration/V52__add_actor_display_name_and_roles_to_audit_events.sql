-- ============================================================
-- V52: Add actor_display_name, actor_roles to audit_events
-- ============================================================

ALTER TABLE audit_events ADD COLUMN actor_display_name VARCHAR(255);

ALTER TABLE audit_events ADD COLUMN actor_roles JSONB;

COMMENT ON COLUMN audit_events.actor_display_name IS 'Отображаемое имя пользователя на момент события';
COMMENT ON COLUMN audit_events.actor_roles IS 'Роли пользователя на момент события (JSONB-массив строк)';

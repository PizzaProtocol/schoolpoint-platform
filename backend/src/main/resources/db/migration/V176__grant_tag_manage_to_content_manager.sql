-- =============================================================================
-- V176: Grant TAG_MANAGE to CONTENT_MANAGER for Exercise Editor tag creation
-- =============================================================================
-- The Tags reference page requires create/delete capability. TAG_MANAGE was
-- previously only assigned to ADMINISTRATOR (V44). Content Manager needs
-- this permission to manage tags used by the Exercise Editor.
--
-- Idempotent: uses ON CONFLICT DO NOTHING.
-- =============================================================================

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.code = 'CONTENT_MANAGER'
  AND p.code = 'TAG_MANAGE'
ON CONFLICT DO NOTHING;

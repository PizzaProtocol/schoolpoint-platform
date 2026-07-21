-- =============================================================================
-- V14: Remove SYSTEM_ADMIN entries from role_permissions
-- =============================================================================
-- Per the simplified RBAC model:
--   * SYSTEM_ADMIN always has all active permissions
--   * No rows for SYSTEM_ADMIN are allowed in role_permissions
--   * Permissions are resolved for SYSTEM_ADMIN at runtime via
--     permissionRepository.findByActiveTrue()
--
-- This migration is idempotent and safe to re-run.
-- It does NOT touch the `permissions` table.
-- =============================================================================

DELETE FROM role_permissions
WHERE role_id = (
    SELECT id FROM roles WHERE code = 'SYSTEM_ADMIN'
);

-- =============================================================================
-- V41: Add trigger to bump navigation_version when role_permissions change
-- =============================================================================
-- NavigationService filters menu items based on effective permissions.
-- When role_permissions are modified (SYSTEM_ADMIN changes role permissions),
-- the navigation tree may differ because ScreenPermissionFilter checks
-- effective permissions.
--
-- Without this trigger, GET /api/navigation returns 304 Not Modified
-- (stale ETag) because navigation_version is not updated. The sidebar
-- continues to show the old menu structure.
--
-- The bump_navigation_version() function (V30) already handles INSERT
-- and DELETE operations for any table (no TG_TABLE_NAME filter in those
-- branches). Only a trigger on role_permissions was missing.
-- =============================================================================

DROP TRIGGER IF EXISTS trg_role_permissions_nav_version ON role_permissions;

CREATE TRIGGER trg_role_permissions_nav_version
    AFTER INSERT OR UPDATE OR DELETE
    ON role_permissions
    FOR EACH ROW
    EXECUTE FUNCTION bump_navigation_version();

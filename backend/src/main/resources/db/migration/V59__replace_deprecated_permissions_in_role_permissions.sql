-- =============================================================================
-- V59: Replace deprecated permissions with their replacements in role_permissions
-- =============================================================================
-- Each deprecated permission that is currently assigned to a role is replaced
-- by its replacement permission. The replacement is added if not already
-- present, then the deprecated one is removed.
--
-- This ensures that after V59, no role has deprecated permissions assigned.
-- Combined with the backend filtering in PermissionCatalogService and
-- RolePermissionService, deprecated permissions are completely invisible
-- to the frontend.
--
-- Design:
--   * Generalized — handles ANY role that has deprecated permissions,
--     not just ADMINISTRATOR
--   * Fully idempotent — safe to re-run
--   * Uses code-based lookup (no magic IDs)
--   * If replacement already exists for the role → just removes deprecated
--   * If deprecated has no replacement → only removes it
-- =============================================================================

WITH deprecated_permissions AS (
    SELECT p.code AS deprecated_code, p.replacement_permission_code
    FROM permissions p
    WHERE p.deprecated = TRUE
      AND p.replacement_permission_code IS NOT NULL
),
deprecated_without_replacement AS (
    SELECT p.code AS deprecated_code
    FROM permissions p
    WHERE p.deprecated = TRUE
      AND p.replacement_permission_code IS NULL
),
assignments_to_replace AS (
    SELECT rp.role_id, dp.deprecated_code, dp.replacement_permission_code
    FROM role_permissions rp
    INNER JOIN permissions p ON rp.permission_id = p.id
    INNER JOIN deprecated_permissions dp ON p.code = dp.deprecated_code
),
assignments_to_remove_without_replacement AS (
    SELECT rp.role_id, dwr.deprecated_code
    FROM role_permissions rp
    INNER JOIN permissions p ON rp.permission_id = p.id
    INNER JOIN deprecated_without_replacement dwr ON p.code = dwr.deprecated_code
)
-- Step 1: Add replacement permissions where missing
INSERT INTO role_permissions (role_id, permission_id)
SELECT DISTINCT atr.role_id, repl.id
FROM assignments_to_replace atr
INNER JOIN permissions repl ON repl.code = atr.replacement_permission_code
WHERE NOT EXISTS (
    SELECT 1 FROM role_permissions rp
    INNER JOIN permissions p ON rp.permission_id = p.id
    WHERE rp.role_id = atr.role_id
      AND p.code = atr.replacement_permission_code
);

-- Step 2: Remove deprecated permissions (with replacement)
DELETE FROM role_permissions rp
USING permissions p
WHERE rp.permission_id = p.id
  AND p.deprecated = TRUE
  AND p.replacement_permission_code IS NOT NULL;

-- Step 3: Remove deprecated permissions without replacement (edge case)
DELETE FROM role_permissions rp
USING permissions p
WHERE rp.permission_id = p.id
  AND p.deprecated = TRUE
  AND p.replacement_permission_code IS NULL;

-- =============================================================================
-- Validation
-- =============================================================================
DO $$
DECLARE
    v_remaining BIGINT;
BEGIN
    SELECT COUNT(*) INTO v_remaining
    FROM role_permissions rp
    INNER JOIN permissions p ON rp.permission_id = p.id
    WHERE p.deprecated = TRUE;

    IF v_remaining > 0 THEN
        RAISE WARNING 'V59: % deprecated permission(s) remain in role_permissions after migration', v_remaining;
    END IF;
END $$;

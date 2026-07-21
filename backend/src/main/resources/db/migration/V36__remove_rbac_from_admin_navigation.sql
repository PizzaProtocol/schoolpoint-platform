-- =============================================================================
-- V36: Remove RBAC navigation entities from ADMIN workspace
-- =============================================================================
-- ROLE_MANAGEMENT, ROLES, PERMISSION_CATALOG and ROLE_ASSIGNMENT were created
-- in V25 and classified as ADMIN workspace in V29.  RBAC management is a
-- system administration function that belongs exclusively to SYSTEM_ADMIN
-- in the SYSTEM workspace.  These items must not exist in ADMIN workspace
-- at all -- not even as hidden records.
--
-- V35 created a SYSTEM workspace ROLES item under SYS_ADMINISTRATION for
-- SYSTEM_ADMIN.  This migration completely removes the ADMIN workspace
-- counterparts and the orphaned ROLE_MANAGEMENT navigation_module.
-- =============================================================================

-- =============================================================================
-- 1. Delete permission rules for ADMIN RBAC items
-- =============================================================================
DELETE FROM navigation_rule_permission rp
USING navigation_rule r, navigation_items ni
WHERE rp.rule_id = r.id
  AND r.navigation_item_id = ni.id
  AND ni.code IN ('ROLES', 'PERMISSION_CATALOG', 'ROLE_ASSIGNMENT')
  AND ni.workspace = 'ADMIN';

-- =============================================================================
-- 2. Delete role rules for ADMIN RBAC items
-- =============================================================================
DELETE FROM navigation_rule_role rr
USING navigation_rule r, navigation_items ni
WHERE rr.rule_id = r.id
  AND r.navigation_item_id = ni.id
  AND ni.code IN ('ROLES', 'PERMISSION_CATALOG', 'ROLE_ASSIGNMENT')
  AND ni.workspace = 'ADMIN';

-- =============================================================================
-- 3. Delete the rules themselves
-- =============================================================================
DELETE FROM navigation_rule r
USING navigation_items ni
WHERE r.navigation_item_id = ni.id
  AND ni.code IN ('ROLES', 'PERMISSION_CATALOG', 'ROLE_ASSIGNMENT')
  AND ni.workspace = 'ADMIN';

-- =============================================================================
-- 4. Soft-delete ADMIN workspace child items (children before parent)
-- =============================================================================
UPDATE navigation_items
SET is_deleted = true, deleted_at = NOW()
WHERE code IN ('ROLES', 'PERMISSION_CATALOG', 'ROLE_ASSIGNMENT')
  AND workspace = 'ADMIN'
  AND is_deleted = false;

-- =============================================================================
-- 5. Soft-delete ADMIN workspace ROLE_MANAGEMENT (parent GROUP)
-- =============================================================================
UPDATE navigation_items
SET is_deleted = true, deleted_at = NOW()
WHERE code = 'ROLE_MANAGEMENT'
  AND workspace = 'ADMIN'
  AND is_deleted = false;

-- =============================================================================
-- 6. Soft-delete ROLE_MANAGEMENT navigation_module (orphaned without items)
-- =============================================================================
UPDATE navigation_module
SET is_deleted = true, updated_at = NOW()
WHERE code = 'ROLE_MANAGEMENT'
  AND workspace = 'ADMIN'
  AND is_deleted = false;

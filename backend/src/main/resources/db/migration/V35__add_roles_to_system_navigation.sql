-- =============================================================================
-- V35: Add ROLES navigation item to SYSTEM workspace under SYS_ADMINISTRATION
-- =============================================================================
-- ROLES was originally created in V25 and classified as ADMIN workspace in V29.
-- SYSTEM_ADMIN users never see it because their navigation is filtered to
-- SYSTEM workspace only.  This migration makes code unique per workspace and
-- adds a SYSTEM workspace ROLES item alongside USERS, AUDIT_LOG, SYSTEM_CONFIG.
-- =============================================================================

-- =============================================================================
-- 1. Replace global UNIQUE(code) with composite UNIQUE(code, workspace)
--    so that the same screen can exist in different workspaces.
-- =============================================================================
ALTER TABLE navigation_items DROP CONSTRAINT IF EXISTS navigation_items_code_key;

-- Partial unique index: only active (non-deleted) items are constrained,
-- allowing soft-deleted rows with the same (code, workspace) to coexist.
CREATE UNIQUE INDEX IF NOT EXISTS uq_ni_code_workspace
    ON navigation_items (code, workspace)
    WHERE is_deleted = false;

-- =============================================================================
-- 2. Add SYSTEM workspace ROLES under SYS_ADMINISTRATION
-- =============================================================================
INSERT INTO navigation_items (code, parent_id, title_key, icon, type, screen_code, sort_order, default_state, workspace, enabled)
SELECT 'ROLES',
       (SELECT id FROM navigation_items WHERE code = 'SYS_ADMINISTRATION'),
       'menu.roles', 'shield', 'MENU', 'ROLES',
       (SELECT COALESCE(MAX(sort_order), 0) + 1
        FROM navigation_items
        WHERE parent_id = (SELECT id FROM navigation_items WHERE code = 'SYS_ADMINISTRATION')),
       'VISIBLE', 'SYSTEM', true
WHERE NOT EXISTS (SELECT 1 FROM navigation_items WHERE code = 'ROLES' AND workspace = 'SYSTEM');

-- =============================================================================
-- 3. Set module_id to SYS_ADMINISTRATION module (following V30 step 7 pattern)
-- =============================================================================
UPDATE navigation_items ni
SET module_id = nm.id
FROM navigation_items parent_ni
JOIN navigation_module nm ON nm.code = parent_ni.code
WHERE ni.code = 'ROLES'
  AND ni.workspace = 'SYSTEM'
  AND ni.parent_id = parent_ni.id
  AND parent_ni.type = 'GROUP'
  AND parent_ni.parent_id IS NULL
  AND ni.module_id IS NULL;

-- =============================================================================
-- 4. Create ALLOW rule for ROLES (permission-based, like USERS/AUDIT_LOG)
-- =============================================================================
INSERT INTO navigation_rule (navigation_item_id, effect, priority)
SELECT ni.id, 'ALLOW', 10
FROM navigation_items ni
WHERE ni.code = 'ROLES' AND ni.workspace = 'SYSTEM'
  AND NOT EXISTS (SELECT 1 FROM navigation_rule r WHERE r.navigation_item_id = ni.id);

-- =============================================================================
-- 5. Add ROLE_VIEW permission to the rule
-- =============================================================================
INSERT INTO navigation_rule_permission (rule_id, permission_id)
SELECT r.id, p.id
FROM navigation_rule r
JOIN navigation_items ni ON r.navigation_item_id = ni.id
JOIN permissions p ON p.code = 'ROLE_VIEW'
WHERE ni.code = 'ROLES' AND ni.workspace = 'SYSTEM'
  AND NOT EXISTS (SELECT 1 FROM navigation_rule_permission rp WHERE rp.rule_id = r.id AND rp.permission_id = p.id);

-- =============================================================================
-- V29: Separate navigation by workspace
-- =============================================================================
-- Adds a workspace column to navigation_items so that each workspace
-- (SYSTEM, ADMIN, CONTENT, TEACHER, STUDENT, PARENT) can have its own
-- navigation tree.  SYSTEM_ADMIN no longer sees ADMIN items; the
-- navigation tree is now selected via WorkspacePolicy.
-- =============================================================================

-- =============================================================================
-- 1. Add workspace column (nullable — shared items remain NULL)
-- =============================================================================
ALTER TABLE navigation_items ADD COLUMN IF NOT EXISTS workspace VARCHAR(20);

-- =============================================================================
-- 2. Classify existing items as ADMIN workspace
-- =============================================================================
UPDATE navigation_items SET workspace = 'ADMIN'
WHERE workspace IS NULL
  AND code IN (
    'DASHBOARD',
    'MY_DASHBOARD',
    'ROLE_MANAGEMENT',
    'ROLES',
    'PERMISSION_CATALOG',
    'ROLE_ASSIGNMENT',
    'DICTIONARIES',
    'SUBJECTS',
    'SCHOOLS',
    'GRADES'
);

-- =============================================================================
-- 3. Remove SYSTEM_ADMIN from ADMIN navigation_rule_role entries
--    ADMIN items only need ADMINISTRATOR role — workspace filtering
--    already prevents SYSTEM_ADMIN from seeing them.
-- =============================================================================
DELETE FROM navigation_rule_role
WHERE role_id = (SELECT id FROM roles WHERE code = 'SYSTEM_ADMIN')
  AND rule_id IN (
    SELECT r.id FROM navigation_rule r
    JOIN navigation_items ni ON r.navigation_item_id = ni.id
    WHERE ni.workspace = 'ADMIN'
  );

-- =============================================================================
-- 4. Create SYSTEM workspace navigation items
-- =============================================================================

-- 4a. System Dashboard group
INSERT INTO navigation_items (code, title_key, icon, type, sort_order, default_state, workspace, enabled)
SELECT 'SYS_DASHBOARD', 'menu.sys_dashboard', 'dashboard', 'GROUP', 1, 'VISIBLE', 'SYSTEM', true
WHERE NOT EXISTS (SELECT 1 FROM navigation_items WHERE code = 'SYS_DASHBOARD');

INSERT INTO navigation_items (code, parent_id, title_key, icon, type, screen_code, sort_order, default_state, workspace, enabled)
SELECT 'SYS_OVERVIEW',
       (SELECT id FROM navigation_items WHERE code = 'SYS_DASHBOARD'),
       'menu.sys_overview', 'dashboard', 'MENU', 'SYS_DASHBOARD', 1, 'VISIBLE', 'SYSTEM', true
WHERE NOT EXISTS (SELECT 1 FROM navigation_items WHERE code = 'SYS_OVERVIEW');

-- 4b. System Administration group
INSERT INTO navigation_items (code, title_key, icon, type, sort_order, default_state, workspace, enabled)
SELECT 'SYS_ADMINISTRATION', 'menu.sys_administration', 'admin_panel_settings', 'GROUP', 10, 'VISIBLE', 'SYSTEM', true
WHERE NOT EXISTS (SELECT 1 FROM navigation_items WHERE code = 'SYS_ADMINISTRATION');

INSERT INTO navigation_items (code, parent_id, title_key, icon, type, screen_code, sort_order, default_state, workspace, enabled)
SELECT 'USERS',
       (SELECT id FROM navigation_items WHERE code = 'SYS_ADMINISTRATION'),
       'menu.users', 'people', 'MENU', 'USERS', 1, 'VISIBLE', 'SYSTEM', true
WHERE NOT EXISTS (SELECT 1 FROM navigation_items WHERE code = 'USERS');

INSERT INTO navigation_items (code, parent_id, title_key, icon, type, screen_code, sort_order, default_state, workspace, enabled)
SELECT 'AUDIT_LOG',
       (SELECT id FROM navigation_items WHERE code = 'SYS_ADMINISTRATION'),
       'menu.audit_log', 'history', 'MENU', 'AUDIT', 2, 'VISIBLE', 'SYSTEM', true
WHERE NOT EXISTS (SELECT 1 FROM navigation_items WHERE code = 'AUDIT_LOG');

INSERT INTO navigation_items (code, parent_id, title_key, icon, type, screen_code, sort_order, default_state, workspace, enabled)
SELECT 'SYSTEM_CONFIG',
       (SELECT id FROM navigation_items WHERE code = 'SYS_ADMINISTRATION'),
       'menu.system_config', 'settings', 'MENU', 'SETTINGS', 3, 'VISIBLE', 'SYSTEM', true
WHERE NOT EXISTS (SELECT 1 FROM navigation_items WHERE code = 'SYSTEM_CONFIG');

-- =============================================================================
-- 5. Create rules for SYSTEM items
-- =============================================================================

-- 5a. SYS_DASHBOARD group — role-based (SYSTEM_ADMIN), no permission check
INSERT INTO navigation_rule (navigation_item_id, effect, priority)
SELECT ni.id, 'ALLOW', 10
FROM navigation_items ni
WHERE ni.code = 'SYS_DASHBOARD'
  AND NOT EXISTS (SELECT 1 FROM navigation_rule r WHERE r.navigation_item_id = ni.id);

INSERT INTO navigation_rule_role (rule_id, role_id)
SELECT r.id, ro.id
FROM navigation_rule r
JOIN navigation_items ni ON r.navigation_item_id = ni.id
CROSS JOIN roles ro
WHERE ni.code = 'SYS_DASHBOARD' AND ro.code = 'SYSTEM_ADMIN'
  AND NOT EXISTS (SELECT 1 FROM navigation_rule_role rr WHERE rr.rule_id = r.id AND rr.role_id = ro.id);

-- 5b. SYS_OVERVIEW — permission-based (DASHBOARD_VIEW)
INSERT INTO navigation_rule (navigation_item_id, effect, priority)
SELECT ni.id, 'ALLOW', 10
FROM navigation_items ni
WHERE ni.code = 'SYS_OVERVIEW'
  AND NOT EXISTS (SELECT 1 FROM navigation_rule r WHERE r.navigation_item_id = ni.id);

INSERT INTO navigation_rule_permission (rule_id, permission_id)
SELECT r.id, p.id
FROM navigation_rule r
JOIN navigation_items ni ON r.navigation_item_id = ni.id
JOIN permissions p ON p.code = 'DASHBOARD_VIEW'
WHERE ni.code = 'SYS_OVERVIEW'
  AND NOT EXISTS (SELECT 1 FROM navigation_rule_permission rp WHERE rp.rule_id = r.id AND rp.permission_id = p.id);

-- 5c. SYS_ADMINISTRATION group — role-based (SYSTEM_ADMIN), no permission check
INSERT INTO navigation_rule (navigation_item_id, effect, priority)
SELECT ni.id, 'ALLOW', 10
FROM navigation_items ni
WHERE ni.code = 'SYS_ADMINISTRATION'
  AND NOT EXISTS (SELECT 1 FROM navigation_rule r WHERE r.navigation_item_id = ni.id);

INSERT INTO navigation_rule_role (rule_id, role_id)
SELECT r.id, ro.id
FROM navigation_rule r
JOIN navigation_items ni ON r.navigation_item_id = ni.id
CROSS JOIN roles ro
WHERE ni.code = 'SYS_ADMINISTRATION' AND ro.code = 'SYSTEM_ADMIN'
  AND NOT EXISTS (SELECT 1 FROM navigation_rule_role rr WHERE rr.rule_id = r.id AND rr.role_id = ro.id);

-- 5d. USERS — permission-based (USER_VIEW)
INSERT INTO navigation_rule (navigation_item_id, effect, priority)
SELECT ni.id, 'ALLOW', 10
FROM navigation_items ni
WHERE ni.code = 'USERS'
  AND NOT EXISTS (SELECT 1 FROM navigation_rule r WHERE r.navigation_item_id = ni.id);

INSERT INTO navigation_rule_permission (rule_id, permission_id)
SELECT r.id, p.id
FROM navigation_rule r
JOIN navigation_items ni ON r.navigation_item_id = ni.id
JOIN permissions p ON p.code = 'USER_VIEW'
WHERE ni.code = 'USERS'
  AND NOT EXISTS (SELECT 1 FROM navigation_rule_permission rp WHERE rp.rule_id = r.id AND rp.permission_id = p.id);

-- 5e. AUDIT_LOG — permission-based (AUDIT_VIEW)
INSERT INTO navigation_rule (navigation_item_id, effect, priority)
SELECT ni.id, 'ALLOW', 10
FROM navigation_items ni
WHERE ni.code = 'AUDIT_LOG'
  AND NOT EXISTS (SELECT 1 FROM navigation_rule r WHERE r.navigation_item_id = ni.id);

INSERT INTO navigation_rule_permission (rule_id, permission_id)
SELECT r.id, p.id
FROM navigation_rule r
JOIN navigation_items ni ON r.navigation_item_id = ni.id
JOIN permissions p ON p.code = 'AUDIT_VIEW'
WHERE ni.code = 'AUDIT_LOG'
  AND NOT EXISTS (SELECT 1 FROM navigation_rule_permission rp WHERE rp.rule_id = r.id AND rp.permission_id = p.id);

-- 5f. SYSTEM_CONFIG — permission-based (SETTINGS_VIEW)
INSERT INTO navigation_rule (navigation_item_id, effect, priority)
SELECT ni.id, 'ALLOW', 10
FROM navigation_items ni
WHERE ni.code = 'SYSTEM_CONFIG'
  AND NOT EXISTS (SELECT 1 FROM navigation_rule r WHERE r.navigation_item_id = ni.id);

INSERT INTO navigation_rule_permission (rule_id, permission_id)
SELECT r.id, p.id
FROM navigation_rule r
JOIN navigation_items ni ON r.navigation_item_id = ni.id
JOIN permissions p ON p.code = 'SETTINGS_VIEW'
WHERE ni.code = 'SYSTEM_CONFIG'
  AND NOT EXISTS (SELECT 1 FROM navigation_rule_permission rp WHERE rp.rule_id = r.id AND rp.permission_id = p.id);

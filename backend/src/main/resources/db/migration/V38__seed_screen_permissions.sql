-- =============================================================================
-- V38: Seed Screen Permissions
-- =============================================================================
-- Associates each screen with the VIEW-permission required to open it.
-- =============================================================================

INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'DASHBOARD' AND p.code = 'DASHBOARD_VIEW';

INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'MY_DASHBOARD' AND p.code = 'DASHBOARD_VIEW';

INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'SYS_DASHBOARD' AND p.code = 'DASHBOARD_VIEW';

INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'USERS' AND p.code = 'USER_VIEW';

INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'ROLES' AND p.code = 'ROLE_VIEW';

INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'ROLE_ASSIGNMENT' AND p.code = 'ROLE_VIEW';

INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'ROLE_ASSIGNMENT' AND p.code = 'ROLE_ASSIGN';

INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'PERMISSIONS' AND p.code = 'PERMISSION_VIEW';

INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'REFERENCE_SUBJECTS' AND p.code = 'SUBJECT_VIEW';

INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'REFERENCE_SCHOOLS' AND p.code = 'SCHOOL_VIEW';

INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'REFERENCE_GRADES' AND p.code = 'GRADE_LEVEL_VIEW';

INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'AUDIT' AND p.code = 'AUDIT_VIEW';

INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s, permissions p
WHERE s.code = 'SETTINGS' AND p.code = 'SETTINGS_VIEW';

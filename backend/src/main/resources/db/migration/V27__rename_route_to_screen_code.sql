-- =============================================================================
-- V27: Rename route to screen_code and migrate data
-- =============================================================================
-- Must be in its own migration (separate transaction) so that the old function
-- is permanently gone before V28 recreates it with the new column name.

DROP TRIGGER IF EXISTS trg_nav_items_version ON navigation_items;
DROP TRIGGER IF EXISTS trg_nav_rule_version ON navigation_rule;
DROP TRIGGER IF EXISTS trg_nav_rule_role_version ON navigation_rule_role;
DROP TRIGGER IF EXISTS trg_nav_rule_perm_version ON navigation_rule_permission;

DROP FUNCTION IF EXISTS bump_navigation_version();

ALTER TABLE navigation_items RENAME COLUMN route TO screen_code;

UPDATE navigation_items SET screen_code = 'MY_DASHBOARD'      WHERE screen_code = '/dashboard';
UPDATE navigation_items SET screen_code = 'ROLES'             WHERE screen_code = '/admin/roles';
UPDATE navigation_items SET screen_code = 'PERMISSIONS'       WHERE screen_code = '/admin/permissions';
UPDATE navigation_items SET screen_code = 'ROLE_ASSIGNMENT'   WHERE screen_code = '/admin/role-assignment';
UPDATE navigation_items SET screen_code = 'REFERENCE_SUBJECTS' WHERE screen_code = '/admin/subjects';
UPDATE navigation_items SET screen_code = 'REFERENCE_SCHOOLS'  WHERE screen_code = '/admin/schools';
UPDATE navigation_items SET screen_code = 'REFERENCE_GRADES'   WHERE screen_code = '/admin/grades';

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM navigation_items WHERE screen_code LIKE '/%') THEN
        RAISE EXCEPTION 'Navigation data migration failed: some items still have old URL-based screen_code values';
    END IF;
END;
$$;

ALTER TABLE navigation_items ALTER COLUMN screen_code TYPE VARCHAR(50);

ALTER TABLE navigation_items ADD CONSTRAINT chk_screen_code_not_url
    CHECK (screen_code IS NULL OR screen_code !~ '^/');

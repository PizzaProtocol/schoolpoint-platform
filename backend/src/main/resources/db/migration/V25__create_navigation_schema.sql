-- =============================================================================
-- V25: Create navigation schema
-- =============================================================================
CREATE TABLE IF NOT EXISTS navigation_items (
    id                  BIGSERIAL       PRIMARY KEY,
    code                VARCHAR(100)    NOT NULL UNIQUE,
    parent_id           BIGINT          REFERENCES navigation_items(id),
    title_key           VARCHAR(255)    NOT NULL,
    icon                VARCHAR(100),
    route               VARCHAR(500),
    type                VARCHAR(20)     NOT NULL DEFAULT 'MENU'
                        CHECK (type IN ('MENU', 'GROUP', 'LINK', 'DIVIDER')),
    sort_order          INTEGER         NOT NULL DEFAULT 0,
    visible             BOOLEAN         NOT NULL DEFAULT true,
    enabled             BOOLEAN         NOT NULL DEFAULT true,
    default_state       VARCHAR(20)     NOT NULL DEFAULT 'VISIBLE'
                        CHECK (default_state IN ('VISIBLE', 'HIDDEN', 'COLLAPSED')),
    is_deleted          BOOLEAN         NOT NULL DEFAULT false,
    created_by          BIGINT          REFERENCES users(id),
    updated_by          BIGINT          REFERENCES users(id),
    created_at          TIMESTAMP       NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMP       NOT NULL DEFAULT NOW(),
    deleted_at          TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ni_parent  ON navigation_items(parent_id);
CREATE INDEX IF NOT EXISTS idx_ni_deleted ON navigation_items(is_deleted) WHERE is_deleted = false;

CREATE TABLE IF NOT EXISTS navigation_rule (
    id                  BIGSERIAL   PRIMARY KEY,
    navigation_item_id  BIGINT      NOT NULL REFERENCES navigation_items(id) ON DELETE CASCADE,
    effect              VARCHAR(10) NOT NULL CHECK (effect IN ('ALLOW', 'DENY')),
    priority            INTEGER     NOT NULL DEFAULT 0,
    created_by          BIGINT      REFERENCES users(id),
    created_at          TIMESTAMP   NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_nr_item_priority UNIQUE (navigation_item_id, priority)
);

CREATE INDEX IF NOT EXISTS idx_nr_item ON navigation_rule(navigation_item_id);

CREATE TABLE IF NOT EXISTS navigation_rule_role (
    id          BIGSERIAL   PRIMARY KEY,
    rule_id     BIGINT      NOT NULL REFERENCES navigation_rule(id) ON DELETE CASCADE,
    role_id     BIGINT      NOT NULL REFERENCES roles(id),
    created_at  TIMESTAMP   NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_nrr_rule_role UNIQUE (rule_id, role_id)
);

CREATE INDEX IF NOT EXISTS idx_nrr_rule ON navigation_rule_role(rule_id);

CREATE TABLE IF NOT EXISTS navigation_rule_permission (
    id              BIGSERIAL   PRIMARY KEY,
    rule_id         BIGINT      NOT NULL REFERENCES navigation_rule(id) ON DELETE CASCADE,
    permission_id   BIGINT      NOT NULL REFERENCES permissions(id),
    created_at      TIMESTAMP   NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_nrp_rule_perm UNIQUE (rule_id, permission_id)
);

CREATE INDEX IF NOT EXISTS idx_nrp_rule ON navigation_rule_permission(rule_id);

CREATE TABLE IF NOT EXISTS navigation_version (
    single_row_id   BOOLEAN     PRIMARY KEY DEFAULT true CHECK (single_row_id),
    version         BIGINT      NOT NULL DEFAULT 1,
    updated_at      TIMESTAMP   NOT NULL DEFAULT NOW()
);

INSERT INTO navigation_version (version) VALUES (1)
ON CONFLICT (single_row_id) DO NOTHING;

CREATE OR REPLACE FUNCTION bump_navigation_version()
RETURNS TRIGGER AS $$
DECLARE
    meaningful boolean;
BEGIN
    IF TG_OP = 'DELETE' THEN
        UPDATE navigation_version SET version = version + 1, updated_at = NOW();
        RETURN OLD;
    END IF;
    IF TG_OP = 'INSERT' THEN
        UPDATE navigation_version SET version = version + 1, updated_at = NOW();
        RETURN NEW;
    END IF;
    IF TG_OP = 'UPDATE' AND TG_TABLE_NAME = 'navigation_items' THEN
        meaningful := (
            NEW.code          IS DISTINCT FROM OLD.code       OR
            NEW.parent_id     IS DISTINCT FROM OLD.parent_id  OR
            NEW.title_key     IS DISTINCT FROM OLD.title_key  OR
            NEW.icon          IS DISTINCT FROM OLD.icon       OR
            NEW.route         IS DISTINCT FROM OLD.route      OR
            NEW.type          IS DISTINCT FROM OLD.type       OR
            NEW.sort_order    IS DISTINCT FROM OLD.sort_order OR
            NEW.visible       IS DISTINCT FROM OLD.visible    OR
            NEW.enabled       IS DISTINCT FROM OLD.enabled    OR
            NEW.default_state IS DISTINCT FROM OLD.default_state OR
            NEW.is_deleted    IS DISTINCT FROM OLD.is_deleted
        );
        IF meaningful THEN
            UPDATE navigation_version SET version = version + 1, updated_at = NOW();
        END IF;
        RETURN NEW;
    END IF;
    IF TG_OP = 'UPDATE' AND TG_TABLE_NAME IN ('navigation_rule', 'navigation_rule_role', 'navigation_rule_permission') THEN
        UPDATE navigation_version SET version = version + 1, updated_at = NOW();
        RETURN NEW;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_nav_items_version ON navigation_items;
CREATE TRIGGER trg_nav_items_version
    AFTER INSERT OR UPDATE OR DELETE ON navigation_items
    FOR EACH ROW EXECUTE FUNCTION bump_navigation_version();

DROP TRIGGER IF EXISTS trg_nav_rule_version ON navigation_rule;
CREATE TRIGGER trg_nav_rule_version
    AFTER INSERT OR UPDATE OR DELETE ON navigation_rule
    FOR EACH STATEMENT EXECUTE FUNCTION bump_navigation_version();

DROP TRIGGER IF EXISTS trg_nav_rule_role_version ON navigation_rule_role;
CREATE TRIGGER trg_nav_rule_role_version
    AFTER INSERT OR UPDATE OR DELETE ON navigation_rule_role
    FOR EACH STATEMENT EXECUTE FUNCTION bump_navigation_version();

DROP TRIGGER IF EXISTS trg_nav_rule_perm_version ON navigation_rule_permission;
CREATE TRIGGER trg_nav_rule_perm_version
    AFTER INSERT OR UPDATE OR DELETE ON navigation_rule_permission
    FOR EACH STATEMENT EXECUTE FUNCTION bump_navigation_version();

-- =============================================================================
-- Seed data
-- =============================================================================

-- Dashboard
INSERT INTO navigation_items (code, title_key, icon, type, sort_order, default_state)
SELECT 'DASHBOARD', 'menu.dashboard', 'dashboard', 'GROUP', 1, 'VISIBLE'
WHERE NOT EXISTS (SELECT 1 FROM navigation_items WHERE code = 'DASHBOARD');

INSERT INTO navigation_items (code, parent_id, title_key, icon, type, route, sort_order, default_state)
SELECT 'MY_DASHBOARD',
       (SELECT id FROM navigation_items WHERE code = 'DASHBOARD'),
       'menu.my_dashboard', 'dashboard', 'MENU', '/dashboard', 1, 'VISIBLE'
WHERE NOT EXISTS (SELECT 1 FROM navigation_items WHERE code = 'MY_DASHBOARD');

INSERT INTO navigation_rule (navigation_item_id, effect, priority)
SELECT ni.id, 'ALLOW', 10
FROM navigation_items ni
WHERE ni.code = 'MY_DASHBOARD'
  AND NOT EXISTS (SELECT 1 FROM navigation_rule r WHERE r.navigation_item_id = ni.id);

INSERT INTO navigation_rule_permission (rule_id, permission_id)
SELECT r.id, p.id
FROM navigation_rule r
JOIN navigation_items ni ON r.navigation_item_id = ni.id
JOIN permissions p ON p.code = 'DASHBOARD_VIEW'
WHERE ni.code = 'MY_DASHBOARD'
  AND NOT EXISTS (SELECT 1 FROM navigation_rule_permission rp WHERE rp.rule_id = r.id AND rp.permission_id = p.id);

-- Role Management
INSERT INTO navigation_items (code, title_key, icon, type, sort_order, default_state)
SELECT 'ROLE_MANAGEMENT', 'menu.role_management', 'admin_panel_settings', 'GROUP', 10, 'VISIBLE'
WHERE NOT EXISTS (SELECT 1 FROM navigation_items WHERE code = 'ROLE_MANAGEMENT');

INSERT INTO navigation_items (code, parent_id, title_key, icon, type, route, sort_order, default_state)
SELECT 'ROLES',
       (SELECT id FROM navigation_items WHERE code = 'ROLE_MANAGEMENT'),
       'menu.roles', 'shield', 'MENU', '/admin/roles', 1, 'VISIBLE'
WHERE NOT EXISTS (SELECT 1 FROM navigation_items WHERE code = 'ROLES');

INSERT INTO navigation_rule (navigation_item_id, effect, priority)
SELECT ni.id, 'ALLOW', 10
FROM navigation_items ni
WHERE ni.code = 'ROLES'
  AND NOT EXISTS (SELECT 1 FROM navigation_rule r WHERE r.navigation_item_id = ni.id);

INSERT INTO navigation_rule_role (rule_id, role_id)
SELECT r.id, ro.id
FROM navigation_rule r
JOIN navigation_items ni ON r.navigation_item_id = ni.id
CROSS JOIN roles ro
WHERE ni.code = 'ROLES' AND ro.code IN ('SYSTEM_ADMIN', 'ADMINISTRATOR')
  AND NOT EXISTS (SELECT 1 FROM navigation_rule_role rr WHERE rr.rule_id = r.id AND rr.role_id = ro.id);

INSERT INTO navigation_rule_permission (rule_id, permission_id)
SELECT r.id, p.id
FROM navigation_rule r
JOIN navigation_items ni ON r.navigation_item_id = ni.id
JOIN permissions p ON p.code = 'ROLE_VIEW'
WHERE ni.code = 'ROLES'
  AND NOT EXISTS (SELECT 1 FROM navigation_rule_permission rp WHERE rp.rule_id = r.id AND rp.permission_id = p.id);

-- Permission Catalog
INSERT INTO navigation_items (code, parent_id, title_key, icon, type, route, sort_order, default_state)
SELECT 'PERMISSION_CATALOG',
       (SELECT id FROM navigation_items WHERE code = 'ROLE_MANAGEMENT'),
       'menu.permission_catalog', 'lock', 'MENU', '/admin/permissions', 2, 'VISIBLE'
WHERE NOT EXISTS (SELECT 1 FROM navigation_items WHERE code = 'PERMISSION_CATALOG');

INSERT INTO navigation_rule (navigation_item_id, effect, priority)
SELECT ni.id, 'ALLOW', 10
FROM navigation_items ni
WHERE ni.code = 'PERMISSION_CATALOG'
  AND NOT EXISTS (SELECT 1 FROM navigation_rule r WHERE r.navigation_item_id = ni.id);

INSERT INTO navigation_rule_role (rule_id, role_id)
SELECT r.id, ro.id
FROM navigation_rule r
JOIN navigation_items ni ON r.navigation_item_id = ni.id
CROSS JOIN roles ro
WHERE ni.code = 'PERMISSION_CATALOG' AND ro.code IN ('SYSTEM_ADMIN', 'ADMINISTRATOR')
  AND NOT EXISTS (SELECT 1 FROM navigation_rule_role rr WHERE rr.rule_id = r.id AND rr.role_id = ro.id);

INSERT INTO navigation_rule_permission (rule_id, permission_id)
SELECT r.id, p.id
FROM navigation_rule r
JOIN navigation_items ni ON r.navigation_item_id = ni.id
JOIN permissions p ON p.code = 'PERMISSION_VIEW'
WHERE ni.code = 'PERMISSION_CATALOG'
  AND NOT EXISTS (SELECT 1 FROM navigation_rule_permission rp WHERE rp.rule_id = r.id AND rp.permission_id = p.id);

-- Role Assignment
INSERT INTO navigation_items (code, parent_id, title_key, icon, type, route, sort_order, default_state)
SELECT 'ROLE_ASSIGNMENT',
       (SELECT id FROM navigation_items WHERE code = 'ROLE_MANAGEMENT'),
       'menu.role_assignment', 'assignment_ind', 'MENU', '/admin/role-assignment', 3, 'VISIBLE'
WHERE NOT EXISTS (SELECT 1 FROM navigation_items WHERE code = 'ROLE_ASSIGNMENT');

INSERT INTO navigation_rule (navigation_item_id, effect, priority)
SELECT ni.id, 'ALLOW', 10
FROM navigation_items ni
WHERE ni.code = 'ROLE_ASSIGNMENT'
  AND NOT EXISTS (SELECT 1 FROM navigation_rule r WHERE r.navigation_item_id = ni.id);

INSERT INTO navigation_rule_role (rule_id, role_id)
SELECT r.id, ro.id
FROM navigation_rule r
JOIN navigation_items ni ON r.navigation_item_id = ni.id
CROSS JOIN roles ro
WHERE ni.code = 'ROLE_ASSIGNMENT' AND ro.code IN ('SYSTEM_ADMIN', 'ADMINISTRATOR')
  AND NOT EXISTS (SELECT 1 FROM navigation_rule_role rr WHERE rr.rule_id = r.id AND rr.role_id = ro.id);

INSERT INTO navigation_rule_permission (rule_id, permission_id)
SELECT r.id, p.id
FROM navigation_rule r
JOIN navigation_items ni ON r.navigation_item_id = ni.id
JOIN permissions p ON p.code = 'ROLE_ASSIGN'
WHERE ni.code = 'ROLE_ASSIGNMENT'
  AND NOT EXISTS (SELECT 1 FROM navigation_rule_permission rp WHERE rp.rule_id = r.id AND rp.permission_id = p.id);

-- Dictionaries
INSERT INTO navigation_items (code, title_key, icon, type, sort_order, default_state)
SELECT 'DICTIONARIES', 'menu.dictionaries', 'dictionary', 'GROUP', 20, 'COLLAPSED'
WHERE NOT EXISTS (SELECT 1 FROM navigation_items WHERE code = 'DICTIONARIES');

INSERT INTO navigation_rule (navigation_item_id, effect, priority)
SELECT ni.id, 'ALLOW', 10
FROM navigation_items ni
WHERE ni.code = 'DICTIONARIES'
  AND NOT EXISTS (SELECT 1 FROM navigation_rule r WHERE r.navigation_item_id = ni.id);

INSERT INTO navigation_rule_role (rule_id, role_id)
SELECT r.id, ro.id
FROM navigation_rule r
JOIN navigation_items ni ON r.navigation_item_id = ni.id
CROSS JOIN roles ro
WHERE ni.code = 'DICTIONARIES' AND ro.code IN ('SYSTEM_ADMIN', 'ADMINISTRATOR')
  AND NOT EXISTS (SELECT 1 FROM navigation_rule_role rr WHERE rr.rule_id = r.id AND rr.role_id = ro.id);

-- Subjects
INSERT INTO navigation_items (code, parent_id, title_key, icon, type, route, sort_order, default_state)
SELECT 'SUBJECTS',
       (SELECT id FROM navigation_items WHERE code = 'DICTIONARIES'),
       'menu.subjects', 'book', 'MENU', '/admin/subjects', 1, 'VISIBLE'
WHERE NOT EXISTS (SELECT 1 FROM navigation_items WHERE code = 'SUBJECTS');

INSERT INTO navigation_rule (navigation_item_id, effect, priority)
SELECT ni.id, 'ALLOW', 10
FROM navigation_items ni
WHERE ni.code = 'SUBJECTS'
  AND NOT EXISTS (SELECT 1 FROM navigation_rule r WHERE r.navigation_item_id = ni.id);

INSERT INTO navigation_rule_role (rule_id, role_id)
SELECT r.id, ro.id
FROM navigation_rule r
JOIN navigation_items ni ON r.navigation_item_id = ni.id
CROSS JOIN roles ro
WHERE ni.code = 'SUBJECTS' AND ro.code IN ('SYSTEM_ADMIN', 'ADMINISTRATOR')
  AND NOT EXISTS (SELECT 1 FROM navigation_rule_role rr WHERE rr.rule_id = r.id AND rr.role_id = ro.id);

INSERT INTO navigation_rule_permission (rule_id, permission_id)
SELECT r.id, p.id
FROM navigation_rule r
JOIN navigation_items ni ON r.navigation_item_id = ni.id
JOIN permissions p ON p.code = 'SUBJECT_MANAGE'
WHERE ni.code = 'SUBJECTS'
  AND NOT EXISTS (SELECT 1 FROM navigation_rule_permission rp WHERE rp.rule_id = r.id AND rp.permission_id = p.id);

-- Schools
INSERT INTO navigation_items (code, parent_id, title_key, icon, type, route, sort_order, default_state)
SELECT 'SCHOOLS',
       (SELECT id FROM navigation_items WHERE code = 'DICTIONARIES'),
       'menu.schools', 'school', 'MENU', '/admin/schools', 2, 'VISIBLE'
WHERE NOT EXISTS (SELECT 1 FROM navigation_items WHERE code = 'SCHOOLS');

INSERT INTO navigation_rule (navigation_item_id, effect, priority)
SELECT ni.id, 'ALLOW', 10
FROM navigation_items ni
WHERE ni.code = 'SCHOOLS'
  AND NOT EXISTS (SELECT 1 FROM navigation_rule r WHERE r.navigation_item_id = ni.id);

INSERT INTO navigation_rule_role (rule_id, role_id)
SELECT r.id, ro.id
FROM navigation_rule r
JOIN navigation_items ni ON r.navigation_item_id = ni.id
CROSS JOIN roles ro
WHERE ni.code = 'SCHOOLS' AND ro.code IN ('SYSTEM_ADMIN', 'ADMINISTRATOR')
  AND NOT EXISTS (SELECT 1 FROM navigation_rule_role rr WHERE rr.rule_id = r.id AND rr.role_id = ro.id);

INSERT INTO navigation_rule_permission (rule_id, permission_id)
SELECT r.id, p.id
FROM navigation_rule r
JOIN navigation_items ni ON r.navigation_item_id = ni.id
JOIN permissions p ON p.code = 'SETTINGS_VIEW'
WHERE ni.code = 'SCHOOLS'
  AND NOT EXISTS (SELECT 1 FROM navigation_rule_permission rp WHERE rp.rule_id = r.id AND rp.permission_id = p.id);

-- Grades
INSERT INTO navigation_items (code, parent_id, title_key, icon, type, route, sort_order, default_state)
SELECT 'GRADES',
       (SELECT id FROM navigation_items WHERE code = 'DICTIONARIES'),
       'menu.grades', 'stairs', 'MENU', '/admin/grades', 3, 'VISIBLE'
WHERE NOT EXISTS (SELECT 1 FROM navigation_items WHERE code = 'GRADES');

INSERT INTO navigation_rule (navigation_item_id, effect, priority)
SELECT ni.id, 'ALLOW', 10
FROM navigation_items ni
WHERE ni.code = 'GRADES'
  AND NOT EXISTS (SELECT 1 FROM navigation_rule r WHERE r.navigation_item_id = ni.id);

INSERT INTO navigation_rule_role (rule_id, role_id)
SELECT r.id, ro.id
FROM navigation_rule r
JOIN navigation_items ni ON r.navigation_item_id = ni.id
CROSS JOIN roles ro
WHERE ni.code = 'GRADES' AND ro.code IN ('SYSTEM_ADMIN', 'ADMINISTRATOR')
  AND NOT EXISTS (SELECT 1 FROM navigation_rule_role rr WHERE rr.rule_id = r.id AND rr.role_id = ro.id);

INSERT INTO navigation_rule_permission (rule_id, permission_id)
SELECT r.id, p.id
FROM navigation_rule r
JOIN navigation_items ni ON r.navigation_item_id = ni.id
JOIN permissions p ON p.code = 'GRADE_LEVEL_MANAGE'
WHERE ni.code = 'GRADES'
  AND NOT EXISTS (SELECT 1 FROM navigation_rule_permission rp WHERE rp.rule_id = r.id AND rp.permission_id = p.id);

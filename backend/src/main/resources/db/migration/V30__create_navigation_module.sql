-- =============================================================================
-- V30: Create NavigationModule entity and migrate existing groups
-- =============================================================================
-- Introduces the NavigationModule concept as the top-level grouping of
-- navigation items. Existing root GROUP items are migrated to modules.
-- NavigationModule is an internal infrastructure entity — it does NOT appear
-- in the public REST API (navigation_items.type never uses 'MODULE').
-- =============================================================================

-- =============================================================================
-- 1. Extend navigation_items CHECK constraint with new types
-- =============================================================================
ALTER TABLE navigation_items DROP CONSTRAINT IF EXISTS navigation_items_type_check;
ALTER TABLE navigation_items ADD CONSTRAINT navigation_items_type_check
    CHECK (type IN ('MENU', 'GROUP', 'LINK', 'EXTERNAL', 'HEADER', 'DIVIDER'));

-- =============================================================================
-- 2. Create navigation_module table
-- =============================================================================
CREATE TABLE IF NOT EXISTS navigation_module (
    id                  BIGSERIAL       PRIMARY KEY,
    code                VARCHAR(100)    NOT NULL UNIQUE,
    workspace           VARCHAR(20)     NOT NULL,
    parent_id           BIGINT          REFERENCES navigation_module(id),
    title_key           VARCHAR(255)    NOT NULL,
    icon                VARCHAR(100),
    sort_order          INTEGER         NOT NULL DEFAULT 0,
    visible             BOOLEAN         NOT NULL DEFAULT true,
    active              BOOLEAN         NOT NULL DEFAULT true,
    description_key     VARCHAR(255),
    feature_code        VARCHAR(100),
    collapsible         BOOLEAN         NOT NULL DEFAULT true,
    expanded_by_default BOOLEAN         NOT NULL DEFAULT true,
    is_deleted          BOOLEAN         NOT NULL DEFAULT false,
    created_at          TIMESTAMP       NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMP       NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_nm_workspace ON navigation_module(workspace) WHERE is_deleted = false;
CREATE INDEX IF NOT EXISTS idx_nm_parent ON navigation_module(parent_id);

-- =============================================================================
-- 3. Add module_id to navigation_items
-- =============================================================================
ALTER TABLE navigation_items ADD COLUMN IF NOT EXISTS module_id BIGINT REFERENCES navigation_module(id);
CREATE INDEX IF NOT EXISTS idx_ni_module ON navigation_items(module_id);

-- =============================================================================
-- 4. Create modules from existing root GROUP items (ADMIN workspace)
-- =============================================================================
INSERT INTO navigation_module (code, workspace, title_key, icon, sort_order, visible, active, description_key, feature_code, collapsible, expanded_by_default)
SELECT code, 'ADMIN', title_key, icon, sort_order, true, true, NULL, NULL, true, true
FROM navigation_items
WHERE type = 'GROUP' AND parent_id IS NULL AND is_deleted = false AND workspace = 'ADMIN'
  AND NOT EXISTS (SELECT 1 FROM navigation_module nm WHERE nm.code = navigation_items.code);

-- =============================================================================
-- 5. Create modules from existing root GROUP items (SYSTEM workspace)
-- =============================================================================
INSERT INTO navigation_module (code, workspace, title_key, icon, sort_order, visible, active, description_key, feature_code, collapsible, expanded_by_default)
SELECT code, 'SYSTEM', title_key, icon, sort_order, true, true, NULL, NULL, true, true
FROM navigation_items
WHERE type = 'GROUP' AND parent_id IS NULL AND is_deleted = false AND workspace = 'SYSTEM'
  AND NOT EXISTS (SELECT 1 FROM navigation_module nm WHERE nm.code = navigation_items.code);

-- =============================================================================
-- 6. Set module_id on GROUP items themselves
-- =============================================================================
UPDATE navigation_items ni
SET module_id = nm.id
FROM navigation_module nm
WHERE nm.code = ni.code
  AND ni.type = 'GROUP'
  AND ni.parent_id IS NULL
  AND ni.module_id IS NULL;

-- =============================================================================
-- 7. Set module_id on child items (items whose parent is a root GROUP)
-- =============================================================================
UPDATE navigation_items ni
SET module_id = nm.id
FROM navigation_items parent_ni
JOIN navigation_module nm ON nm.code = parent_ni.code
WHERE ni.parent_id = parent_ni.id
  AND parent_ni.type = 'GROUP'
  AND parent_ni.parent_id IS NULL
  AND ni.module_id IS NULL;

-- =============================================================================
-- 8. Update bump_navigation_version function to watch navigation_module
-- =============================================================================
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
            NEW.module_id     IS DISTINCT FROM OLD.module_id  OR
            NEW.title_key     IS DISTINCT FROM OLD.title_key  OR
            NEW.icon          IS DISTINCT FROM OLD.icon       OR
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
    IF TG_OP = 'UPDATE' AND TG_TABLE_NAME IN ('navigation_rule', 'navigation_rule_role', 'navigation_rule_permission', 'navigation_module') THEN
        UPDATE navigation_version SET version = version + 1, updated_at = NOW();
        RETURN NEW;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- =============================================================================
-- 9. Add trigger for navigation_module
-- =============================================================================
DROP TRIGGER IF EXISTS trg_nav_module_version ON navigation_module;
CREATE TRIGGER trg_nav_module_version
    AFTER INSERT OR UPDATE OR DELETE ON navigation_module
    FOR EACH ROW EXECUTE FUNCTION bump_navigation_version();

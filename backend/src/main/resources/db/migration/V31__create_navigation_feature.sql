-- =============================================================================
-- V31: Create NavigationFeature entity and add feature_id to navigation_items
-- =============================================================================
-- NavigationFeature describes a functional capability of the platform.
-- It is independent of both Permission and NavigationItem — one Feature
-- can be linked to multiple NavigationItems.
-- Feature is NOT a Permission; it only describes WHAT exists, not WHO can use it.
-- =============================================================================

-- =============================================================================
-- 1. Create navigation_feature table
-- =============================================================================
CREATE TABLE IF NOT EXISTS navigation_feature (
    id                  BIGSERIAL       PRIMARY KEY,
    code                VARCHAR(100)    NOT NULL UNIQUE,
    title_key           VARCHAR(255)    NOT NULL,
    description_key     VARCHAR(255),
    icon                VARCHAR(100),
    feature_category    VARCHAR(100),
    display_order       INTEGER         NOT NULL DEFAULT 0,
    active              BOOLEAN         NOT NULL DEFAULT true,
    beta                BOOLEAN         NOT NULL DEFAULT false,
    deprecated          BOOLEAN         NOT NULL DEFAULT false,
    visibility          VARCHAR(20)     NOT NULL DEFAULT 'PUBLIC',
    is_deleted          BOOLEAN         NOT NULL DEFAULT false,
    created_at          TIMESTAMP       NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMP       NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_nf_active ON navigation_feature(active) WHERE is_deleted = false;

-- =============================================================================
-- 2. Add feature_id to navigation_items
-- =============================================================================
ALTER TABLE navigation_items ADD COLUMN IF NOT EXISTS feature_id BIGINT REFERENCES navigation_feature(id);
CREATE INDEX IF NOT EXISTS idx_ni_feature ON navigation_items(feature_id);

-- =============================================================================
-- 3. Update bump_navigation_version function to watch navigation_feature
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
            NEW.feature_id    IS DISTINCT FROM OLD.feature_id OR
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
    IF TG_OP = 'UPDATE' AND TG_TABLE_NAME IN ('navigation_rule', 'navigation_rule_role', 'navigation_rule_permission', 'navigation_module', 'navigation_feature') THEN
        UPDATE navigation_version SET version = version + 1, updated_at = NOW();
        RETURN NEW;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- =============================================================================
-- 4. Add trigger for navigation_feature
-- =============================================================================
DROP TRIGGER IF EXISTS trg_nav_feature_version ON navigation_feature;
CREATE TRIGGER trg_nav_feature_version
    AFTER INSERT OR UPDATE OR DELETE ON navigation_feature
    FOR EACH ROW EXECUTE FUNCTION bump_navigation_version();

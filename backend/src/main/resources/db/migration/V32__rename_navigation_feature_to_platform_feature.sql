-- =============================================================================
-- V32: Rename navigation_feature → platform_feature and extend schema
-- =============================================================================
-- Transforms NavigationFeature (a navigation concept) into PlatformFeature
-- (the central functional capability catalog of the platform).
-- Feature becomes the Single Source of Truth for all subsystems.
-- =============================================================================

-- =============================================================================
-- 1. Rename the table (PostgreSQL auto-updates FK references)
-- =============================================================================
ALTER TABLE IF EXISTS navigation_feature RENAME TO platform_feature;

-- =============================================================================
-- 2. Add new columns for platform-level feature catalog
-- =============================================================================
ALTER TABLE platform_feature ADD COLUMN IF NOT EXISTS workspace VARCHAR(20);
ALTER TABLE platform_feature ADD COLUMN IF NOT EXISTS module_id BIGINT REFERENCES navigation_module(id);
ALTER TABLE platform_feature ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 1;
ALTER TABLE platform_feature ADD COLUMN IF NOT EXISTS introduced_in_version VARCHAR(50);
ALTER TABLE platform_feature ADD COLUMN IF NOT EXISTS deprecated_in_version VARCHAR(50);
ALTER TABLE platform_feature ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE platform_feature ADD COLUMN IF NOT EXISTS lifecycle_stage VARCHAR(30) NOT NULL DEFAULT 'GENERAL_AVAILABILITY';
ALTER TABLE platform_feature ADD COLUMN IF NOT EXISTS license_type VARCHAR(50);
ALTER TABLE platform_feature ADD COLUMN IF NOT EXISTS premium BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE platform_feature ADD COLUMN IF NOT EXISTS enterprise_only BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE platform_feature ADD COLUMN IF NOT EXISTS feature_flag_key VARCHAR(100);
ALTER TABLE platform_feature ADD COLUMN IF NOT EXISTS default_enabled BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE platform_feature ADD COLUMN IF NOT EXISTS documentation_url VARCHAR(500);
ALTER TABLE platform_feature ADD COLUMN IF NOT EXISTS help_url VARCHAR(500);
ALTER TABLE platform_feature ADD COLUMN IF NOT EXISTS api_reference_url VARCHAR(500);
ALTER TABLE platform_feature ADD COLUMN IF NOT EXISTS owner_team VARCHAR(100);
ALTER TABLE platform_feature ADD COLUMN IF NOT EXISTS owner_email VARCHAR(255);
ALTER TABLE platform_feature ADD COLUMN IF NOT EXISTS support_group VARCHAR(100);
ALTER TABLE platform_feature ADD COLUMN IF NOT EXISTS analytics_category VARCHAR(100);
ALTER TABLE platform_feature ADD COLUMN IF NOT EXISTS audit_category VARCHAR(100);
ALTER TABLE platform_feature ADD COLUMN IF NOT EXISTS usage_tracking_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE platform_feature ADD COLUMN IF NOT EXISTS audit_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE platform_feature ADD COLUMN IF NOT EXISTS telemetry_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE platform_feature ADD COLUMN IF NOT EXISTS search_weight INTEGER NOT NULL DEFAULT 0;
ALTER TABLE platform_feature ALTER COLUMN description_key TYPE VARCHAR(500);

-- =============================================================================
-- 3. Create tags and keywords collections
-- =============================================================================
CREATE TABLE IF NOT EXISTS platform_feature_tags (
    feature_id  BIGINT NOT NULL REFERENCES platform_feature(id) ON DELETE CASCADE,
    tag         VARCHAR(100) NOT NULL,
    PRIMARY KEY (feature_id, tag)
);

CREATE TABLE IF NOT EXISTS platform_feature_keywords (
    feature_id  BIGINT NOT NULL REFERENCES platform_feature(id) ON DELETE CASCADE,
    keyword     VARCHAR(100) NOT NULL,
    PRIMARY KEY (feature_id, keyword)
);

-- =============================================================================
-- 4. Add indexes for performance
-- =============================================================================
CREATE INDEX IF NOT EXISTS idx_pf_workspace ON platform_feature(workspace) WHERE is_deleted = false;
CREATE INDEX IF NOT EXISTS idx_pf_module ON platform_feature(module_id) WHERE is_deleted = false;
CREATE INDEX IF NOT EXISTS idx_pf_active ON platform_feature(active) WHERE is_deleted = false;
CREATE INDEX IF NOT EXISTS idx_pf_category ON platform_feature(feature_category) WHERE is_deleted = false;

-- =============================================================================
-- 5. Update bump_navigation_version to use the new table name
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
    IF TG_OP = 'UPDATE' AND TG_TABLE_NAME IN ('navigation_rule', 'navigation_rule_role', 'navigation_rule_permission', 'navigation_module', 'platform_feature') THEN
        UPDATE navigation_version SET version = version + 1, updated_at = NOW();
        RETURN NEW;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- =============================================================================
-- 6. Add trigger for platform_feature
-- =============================================================================
DROP TRIGGER IF EXISTS trg_nav_feature_version ON platform_feature;
CREATE TRIGGER trg_nav_feature_version
    AFTER INSERT OR UPDATE OR DELETE ON platform_feature
    FOR EACH ROW EXECUTE FUNCTION bump_navigation_version();

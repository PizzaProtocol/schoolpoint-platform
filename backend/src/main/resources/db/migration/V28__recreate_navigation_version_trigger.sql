-- =============================================================================
-- V28: Recreate bump_navigation_version() function and triggers
-- =============================================================================
-- Runs in a separate transaction after V27, so there is no old function
-- referencing NEW.route / OLD.route left in the catalog.

CREATE FUNCTION bump_navigation_version()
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
            NEW.screen_code   IS DISTINCT FROM OLD.screen_code OR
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

CREATE TRIGGER trg_nav_items_version
    AFTER INSERT OR UPDATE OR DELETE ON navigation_items
    FOR EACH ROW EXECUTE FUNCTION bump_navigation_version();

CREATE TRIGGER trg_nav_rule_version
    AFTER INSERT OR UPDATE OR DELETE ON navigation_rule
    FOR EACH STATEMENT EXECUTE FUNCTION bump_navigation_version();

CREATE TRIGGER trg_nav_rule_role_version
    AFTER INSERT OR UPDATE OR DELETE ON navigation_rule_role
    FOR EACH STATEMENT EXECUTE FUNCTION bump_navigation_version();

CREATE TRIGGER trg_nav_rule_perm_version
    AFTER INSERT OR UPDATE OR DELETE ON navigation_rule_permission
    FOR EACH STATEMENT EXECUTE FUNCTION bump_navigation_version();

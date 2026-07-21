-- =============================================================================
-- V26: Evolve navigation schema — add rule invariant with constraint triggers
-- =============================================================================
-- This migration adds a DEFERRABLE invariant check ensuring that every
-- navigation_rule has at least one role or one permission.
-- =============================================================================

-- =============================================================================
-- 1. Rule invariant: pure check for a single navigation_rule
-- =============================================================================
CREATE OR REPLACE FUNCTION check_navigation_rule(p_rule_id BIGINT)
RETURNS VOID AS $$
BEGIN
    IF p_rule_id IS NULL THEN
        RETURN;
    END IF;

    IF EXISTS (SELECT 1 FROM navigation_rule WHERE id = p_rule_id)
       AND NOT (EXISTS (SELECT 1 FROM navigation_rule_role WHERE rule_id = p_rule_id)
                OR EXISTS (SELECT 1 FROM navigation_rule_permission WHERE rule_id = p_rule_id))
    THEN
        RAISE EXCEPTION
            'Navigation rule % must have at least one role or permission', p_rule_id;
    END IF;
END;
$$ LANGUAGE plpgsql;

-- =============================================================================
-- 2. Trigger function: determines affected rule_ids and delegates check
-- =============================================================================
CREATE OR REPLACE FUNCTION check_navigation_rule_invariant()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_TABLE_NAME = 'navigation_rule' THEN
        IF TG_OP IN ('INSERT', 'UPDATE') THEN
            PERFORM check_navigation_rule(NEW.id);
        END IF;
        RETURN NULL;
    END IF;

    IF TG_TABLE_NAME NOT IN ('navigation_rule_role', 'navigation_rule_permission') THEN
        RAISE EXCEPTION 'Unexpected trigger table: %', TG_TABLE_NAME;
    END IF;

    IF TG_OP = 'DELETE' THEN
        PERFORM check_navigation_rule(OLD.rule_id);
        RETURN NULL;
    END IF;

    IF TG_OP = 'INSERT' THEN
        PERFORM check_navigation_rule(NEW.rule_id);
        RETURN NULL;
    END IF;

    IF OLD.rule_id IS DISTINCT FROM NEW.rule_id THEN
        PERFORM check_navigation_rule(OLD.rule_id);
        PERFORM check_navigation_rule(NEW.rule_id);
    ELSE
        PERFORM check_navigation_rule(OLD.rule_id);
    END IF;

    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- =============================================================================
-- 3. Constraint triggers (DEFERRABLE INITIALLY DEFERRED)
-- =============================================================================
DROP TRIGGER IF EXISTS trg_nav_rule_invariant ON navigation_rule;
CREATE CONSTRAINT TRIGGER trg_nav_rule_invariant
    AFTER INSERT OR UPDATE OR DELETE ON navigation_rule
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW
    EXECUTE FUNCTION check_navigation_rule_invariant();

DROP TRIGGER IF EXISTS trg_nav_rule_role_invariant ON navigation_rule_role;
CREATE CONSTRAINT TRIGGER trg_nav_rule_role_invariant
    AFTER INSERT OR UPDATE OR DELETE ON navigation_rule_role
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW
    EXECUTE FUNCTION check_navigation_rule_invariant();

DROP TRIGGER IF EXISTS trg_nav_rule_perm_invariant ON navigation_rule_permission;
CREATE CONSTRAINT TRIGGER trg_nav_rule_perm_invariant
    AFTER INSERT OR UPDATE OR DELETE ON navigation_rule_permission
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW
    EXECUTE FUNCTION check_navigation_rule_invariant();

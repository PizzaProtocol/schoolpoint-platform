-- =============================================================================
-- V45: Remove unused navigation_rule tables
-- =============================================================================
--
-- PROBLEM
--   В системе существовало два параллельных механизма определения
--   доступности пунктов меню:
--
--     1. Screen → ScreenPermission (используется NavigationFilterChain)
--     2. NavigationRule → NavigationRulePermission (НИГДЕ не используется)
--
--   Это приводило к двум источникам истины (Two Sources of Truth).
--   Например, для элемента SUBJECTS:
--     - screen_permissions требует SUBJECT_VIEW
--     - navigation_rule_permission требует SUBJECT_MANAGE
--
--   Механизм navigation_rule был создан в V25 как первая версия
--   permission-based навигации, но был вытеснен механизмом
--   screen_permissions (V37-V39) и никогда не был удалён.
--
--   Поиск по всему Java-коду (NavigationRule, navigation_rule,
--   NavigationRulePermission, NavigationRuleRole) — 0 результатов.
--   Таблицы не используются ни в runtime, ни в админ-панели.
--
-- РЕШЕНИЕ
--   1. Удалить таблицы navigation_rule_permission, navigation_rule_role,
--      navigation_rule (CASCADE автоматически удалит триггеры)
--   2. Обновить bump_navigation_version() — убрать ссылки на удалённые
--      таблицы из TG_TABLE_NAME check
--
-- После этой миграции в системе остаётся единственный источник истины
-- для определения видимости пунктов меню: screen_permissions.
-- =============================================================================

-- =============================================================================
-- 1. Drop triggers explicitly (cleaner before dropping tables)
-- =============================================================================
DROP TRIGGER IF EXISTS trg_nav_rule_version ON navigation_rule;
DROP TRIGGER IF EXISTS trg_nav_rule_role_version ON navigation_rule_role;
DROP TRIGGER IF EXISTS trg_nav_rule_perm_version ON navigation_rule_permission;

-- =============================================================================
-- 2. Drop unused tables (order: children first, then parent)
-- =============================================================================
DROP TABLE IF EXISTS navigation_rule_permission CASCADE;
DROP TABLE IF EXISTS navigation_rule_role CASCADE;
DROP TABLE IF EXISTS navigation_rule CASCADE;

-- =============================================================================
-- 3. Update bump_navigation_version() — remove references to deleted tables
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
    IF TG_OP = 'UPDATE' AND TG_TABLE_NAME IN ('navigation_module', 'platform_feature') THEN
        UPDATE navigation_version SET version = version + 1, updated_at = NOW();
        RETURN NEW;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

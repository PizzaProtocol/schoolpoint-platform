-- =============================================================================
-- V33: Assign minimal permissions to ADMINISTRATOR role
-- =============================================================================
-- Назначает минимально необходимый набор permissions для роли ADMINISTRATOR.
-- Набор определён путём аудита трёх источников:
--   1. Navigation Manifest ADMIN (V25) — обязателен для отображения меню
--   2. @PreAuthorize на admin-контроллерах — обязателен для вызова API
--   3. Логические пары (USER_CREATE + USER_VIEW) — архитектурная целостность
--
-- Исключены (с обоснованием):
--   AUDIT_VIEW  — StaffController методы возвращают 501 NOT_IMPLEMENTED
--   GRADE_SCALE_MANAGE — GET /api/v1/grade-scales не требует permission
--   ONBOARDING_VIEW — onboarding не является функцией администратора
--   COURSE_VIEW, GRADE_VIEW — не используются в admin-контроллерах
--
-- Design:
--   * Поиск роли по role.code = 'ADMINISTRATOR'
--   * Поиск permissions по permission.code
--   * INSERT ... SELECT ... WHERE NOT EXISTS
--   * Полная идемпотентность
-- =============================================================================

WITH admin_role AS (
    SELECT id FROM roles WHERE code = 'ADMINISTRATOR'
)
INSERT INTO role_permissions (role_id, permission_id)
SELECT ar.id, p.id
FROM admin_role ar
CROSS JOIN permissions p
WHERE p.code IN (

    -- =========================================================================
    -- Dashboard (Navigation: MY_DASHBOARD)
    -- =========================================================================
    'DASHBOARD_VIEW',

    -- =========================================================================
    -- Security (Navigation: ROLES, PERMISSION_CATALOG, ROLE_ASSIGNMENT)
    -- =========================================================================
    'ROLE_VIEW',
    'PERMISSION_VIEW',
    'ROLE_ASSIGN',

    -- =========================================================================
    -- Curriculum (Navigation: SUBJECTS, GRADES)
    -- =========================================================================
    'SUBJECT_MANAGE',
    'GRADE_LEVEL_MANAGE',

    -- =========================================================================
    -- Settings (Navigation: SCHOOLS, @PreAuthorize: admin controllers)
    -- =========================================================================
    'SETTINGS_VIEW',
    'SETTINGS_MANAGE',

    -- =========================================================================
    -- User management (@PreAuthorize, архитектурная пара с USER_VIEW)
    -- =========================================================================
    'USER_CREATE',
    'USER_VIEW'

)
AND NOT EXISTS (
    SELECT 1 FROM role_permissions rp
    WHERE rp.role_id = ar.id
      AND rp.permission_id = p.id
);

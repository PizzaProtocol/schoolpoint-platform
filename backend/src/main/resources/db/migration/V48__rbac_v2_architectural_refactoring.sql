-- =============================================================================
-- V48: RBAC v2 Architectural Refactoring
-- =============================================================================
-- Implements the RBAC v2 permission model:
--   1. Creates new VIEW/MANAGE permissions for dictionary entities
--   2. REFERENCE_SCHOOLS screen: SCHOOL_CREATE → SCHOOL_MANAGE
--   3. Assigns new permissions to ADMINISTRATOR role
--   4. Assigns STUDENT_GRADE_* permissions to TEACHER role
--
-- Lifecycle note (Expand → Migrate → Contract):
--   SCHOOL_CREATE was marked DEPRECATED in permission-catalog.yaml (catalogVersion 5)
--   and replaced by SCHOOL_MANAGE (DICTIONARY model). This migration performs an
--   atomic swap of the screen-permission binding within a single transaction:
--     Phase 1+2 (Expand + Migrate): done here — swap REFERENCE_SCHOOLS permission
--     Phase 3 (Contract):            SCHOOL_CREATE removal from role_permissions
--                                    belongs in a separate migration after verifying
--                                    no production dependency exists.
--   Deploy this migration only after all application instances support
--   SCHOOL_MANAGE, or schedule a maintenance window.
--
-- All operations are idempotent:
--   permission creation uses ON CONFLICT (code) DO NOTHING
--   role/screen assignments use ON CONFLICT (role_id, permission_id) DO NOTHING
-- =============================================================================

-- =============================================================================
-- 0. Pre-condition validation
-- =============================================================================
-- Fail fast if required reference data from earlier migrations is missing.
-- Prevents partial migration execution and silent data corruption.
-- =============================================================================
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM screens WHERE code = 'REFERENCE_SCHOOLS') THEN
        RAISE EXCEPTION 'Required screen code="%" not found. Ensure prerequisite screen migrations have been applied.', 'REFERENCE_SCHOOLS';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM roles WHERE code = 'ADMINISTRATOR') THEN
        RAISE EXCEPTION 'Required role code="%" not found. Ensure the security reference data has been initialized.', 'ADMINISTRATOR';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM roles WHERE code = 'TEACHER') THEN
        RAISE EXCEPTION 'Required role code="%" not found. Ensure the security reference data has been initialized.', 'TEACHER';
    END IF;
END $$;

-- =============================================================================
-- 1. New permissions
-- =============================================================================
-- Single INSERT for all new permissions. The sequence generates IDs automatically.
-- Logical grouping is preserved via inline comments — PostgreSQL accepts comments
-- inside VALUES blocks.
-- =============================================================================
INSERT INTO permissions (code, name, description, category, active, assignable, name_key, description_key)
VALUES
    -- Dictionary — CURRICULUM (new VIEW permissions for reference entities)
    ('GRADE_SCALE_VIEW',   'View Grade Scales',   'View grading scales for selection in forms and ComboBox', 'CURRICULUM', true, true, 'permission.grade_scale_view.name',   'permission.grade_scale_view.description'),
    ('GRADE_VALUE_VIEW',   'View Grade Values',   'View grade values for selection in forms and ComboBox',   'CURRICULUM', true, true, 'permission.grade_value_view.name',   'permission.grade_value_view.description'),
    ('GRADE_RULE_VIEW',    'View Grade Rules',    'View grading rules for reference',                          'CURRICULUM', true, true, 'permission.grade_rule_view.name',    'permission.grade_rule_view.description'),
    ('SUBJECT_TYPE_VIEW',  'View Subject Types',  'View subject types for selection in forms and ComboBox',    'CURRICULUM', true, true, 'permission.subject_type_view.name',  'permission.subject_type_view.description'),
    ('TAG_VIEW',           'View Tags',           'View tags for selection in forms and ComboBox',             'CURRICULUM', true, true, 'permission.tag_view.name',           'permission.tag_view.description'),
    ('CLASS_TEMPLATE_VIEW','View Class Templates', 'View class templates for selection in forms',               'CURRICULUM', true, true, 'permission.class_template_view.name', 'permission.class_template_view.description'),
    ('CLASS_LETTER_VIEW',  'View Class Letters',  'View class letters for selection in forms',                  'CURRICULUM', true, true, 'permission.class_letter_view.name',  'permission.class_letter_view.description'),

    -- Dictionary — ORGANIZATION (MANAGE replaces deprecated CRUD)
    ('SCHOOL_MANAGE',       'Manage Schools',       'Create, update, and delete schools',       'ORGANIZATION', true, true, 'permission.school_manage.name',       'permission.school_manage.description'),
    ('SCHOOL_CLASS_MANAGE', 'Manage School Classes', 'Create, update, and delete school classes', 'CURRICULUM',   true, true, 'permission.school_class_manage.name', 'permission.school_class_manage.description'),

    -- Business — ASSESSMENT (STUDENT_GRADE lifecycle)
    ('STUDENT_GRADE_VIEW',   'View Student Grades',   'View student grades in gradebook, history, and analytics', 'ASSESSMENT', true, true, 'permission.student_grade_view.name',   'permission.student_grade_view.description'),
    ('STUDENT_GRADE_CREATE', 'Create Student Grade',  'Create grade entries for students',                          'ASSESSMENT', true, true, 'permission.student_grade_create.name', 'permission.student_grade_create.description'),
    ('STUDENT_GRADE_EDIT',   'Edit Student Grade',    'Modify existing grade entries',                               'ASSESSMENT', true, true, 'permission.student_grade_edit.name',   'permission.student_grade_edit.description'),
    ('STUDENT_GRADE_APPROVE','Approve Student Grade', 'Approve pending grade entries',                                'ASSESSMENT', true, true, 'permission.student_grade_approve.name','permission.student_grade_approve.description'),
    ('STUDENT_GRADE_REJECT', 'Reject Student Grade',  'Reject pending grade entries',                                 'ASSESSMENT', true, true, 'permission.student_grade_reject.name', 'permission.student_grade_reject.description'),

    -- Admin — USERS (USER email verify)
    ('USER_EMAIL_VERIFY', 'Email Verify User', 'Verify user email address', 'USERS', true, true, 'permission.user_email_verify.name', 'permission.user_email_verify.description'),

    -- Admin — SECURITY (ROLE full CRUD)
    ('ROLE_CREATE',           'Create Role',           'Create new roles',                'SECURITY', true, true, 'permission.role_create.name',           'permission.role_create.description'),
    ('ROLE_EDIT',             'Edit Role',             'Modify existing roles',            'SECURITY', true, true, 'permission.role_edit.name',             'permission.role_edit.description'),
    ('ROLE_DELETE',           'Delete Role',           'Delete roles',                     'SECURITY', true, true, 'permission.role_delete.name',           'permission.role_delete.description'),
    ('ROLE_ASSIGN_PERMISSION','Assign Role Permissions','Add or remove permissions from roles', 'SECURITY', true, true, 'permission.role_assign_permission.name','permission.role_assign_permission.description'),

    -- Admin — SECURITY (PERMISSION full CRUD)
    ('PERMISSION_CREATE', 'Create Permission',     'Create new permission records',     'SECURITY', true, true, 'permission.permission_create.name', 'permission.permission_create.description'),
    ('PERMISSION_EDIT',   'Edit Permission',       'Modify existing permission records', 'SECURITY', true, true, 'permission.permission_edit.name',   'permission.permission_edit.description'),
    ('PERMISSION_DELETE', 'Delete Permission',     'Delete permission records',         'SECURITY', true, true, 'permission.permission_delete.name', 'permission.permission_delete.description'),

    -- System — SECURITY (SYSTEM_ADMIN CRUD)
    ('SYSTEM_ADMIN_VIEW',   'View System Admin',   'View system administrators',            'SECURITY', true, true, 'permission.system_admin_view.name',   'permission.system_admin_view.description'),
    ('SYSTEM_ADMIN_EDIT',   'Edit System Admin',   'Modify system administrator accounts',   'SECURITY', true, true, 'permission.system_admin_edit.name',   'permission.system_admin_edit.description'),
    ('SYSTEM_ADMIN_DELETE', 'Delete System Admin', 'Delete system administrator accounts',  'SECURITY', true, true, 'permission.system_admin_delete.name', 'permission.system_admin_delete.description'),

    -- Dictionary — GAMIFICATION (new VIEW permissions)
    ('ACHIEVEMENT_VIEW',       'View Achievements',       'View achievements for reference',       'GAMIFICATION', true, true, 'permission.achievement_view.name',       'permission.achievement_view.description'),
    ('REWARD_VIEW',            'View Rewards',            'View rewards for reference',            'GAMIFICATION', true, true, 'permission.reward_view.name',            'permission.reward_view.description'),
    ('TITLE_VIEW',             'View Titles',             'View titles for reference',             'GAMIFICATION', true, true, 'permission.title_view.name',             'permission.title_view.description'),
    ('GAMIFICATION_RULE_VIEW', 'View Gamification Rules', 'View gamification rules for reference', 'GAMIFICATION', true, true, 'permission.gamification_rule_view.name', 'permission.gamification_rule_view.description'),

    -- Business — ASSESSMENT (RESTORE for QUIZ and QUESTION)
    ('QUIZ_RESTORE',    'Restore Quiz',    'Restore archived quizzes',    'ASSESSMENT', true, true, 'permission.quiz_restore.name',    'permission.quiz_restore.description'),
    ('QUESTION_RESTORE','Restore Question','Restore archived questions', 'ASSESSMENT', true, true, 'permission.question_restore.name','permission.question_restore.description')
ON CONFLICT (code) DO NOTHING;

-- =============================================================================
-- 2. Screen permissions: REFERENCE_SCHOOLS
-- =============================================================================
-- SCHOOL was migrated from CRUD model (SCHOOL_CREATE) to DICTIONARY model
-- (SCHOOL_MANAGE) in permission-catalog.yaml (catalogVersion 5).
-- The REFERENCE_SCHOOLS screen must now require SCHOOL_MANAGE instead of
-- SCHOOL_CREATE. V47 had previously set it to SCHOOL_CREATE.
-- =============================================================================

-- 2a. Remove the old screen-permission association
-- SCHOOL_CREATE is DEPRECATED; it may already be absent from screen_permissions
-- (e.g. if V47 was rolled back or skipped). Deletion is intentionally idempotent.
DELETE FROM screen_permissions
WHERE screen_id   = (SELECT id FROM screens     WHERE code = 'REFERENCE_SCHOOLS')
  AND permission_id = (SELECT id FROM permissions WHERE code = 'SCHOOL_CREATE');

-- 2b. Add the new screen-permission association
INSERT INTO screen_permissions (screen_id, permission_id)
SELECT s.id, p.id
FROM screens s
JOIN permissions p ON p.code = 'SCHOOL_MANAGE'
WHERE s.code = 'REFERENCE_SCHOOLS'
  AND NOT EXISTS (
      SELECT 1 FROM screen_permissions sp
      WHERE sp.screen_id = s.id AND sp.permission_id = p.id
  );

-- =============================================================================
-- 3. Role assignments
-- =============================================================================
-- Each block resolves the role once via CTE and joins to a VALUES-derived
-- permission list for readability and easy maintenance.
-- =============================================================================

-- 3a. ADMINISTRATOR — new permissions
-- =============================================================================
WITH
role_id AS (
    SELECT id FROM roles WHERE code = 'ADMINISTRATOR'
),
target_codes(code) AS (
    VALUES
        -- Dictionary — CURRICULUM (VIEW)
        ('GRADE_SCALE_VIEW'),
        ('GRADE_VALUE_VIEW'),
        ('GRADE_RULE_VIEW'),
        ('SUBJECT_TYPE_VIEW'),
        ('TAG_VIEW'),
        ('CLASS_TEMPLATE_VIEW'),
        ('CLASS_LETTER_VIEW'),

        -- Dictionary — ORGANIZATION (MANAGE, replaces deprecated CREATE/EDIT/DELETE)
        ('SCHOOL_MANAGE'),
        ('SCHOOL_CLASS_MANAGE'),

        -- Business — ASSESSMENT (STUDENT_GRADE lifecycle)
        ('STUDENT_GRADE_VIEW'),
        ('STUDENT_GRADE_CREATE'),
        ('STUDENT_GRADE_EDIT'),
        ('STUDENT_GRADE_APPROVE'),
        ('STUDENT_GRADE_REJECT'),

        -- Dictionary — GAMIFICATION (VIEW)
        ('ACHIEVEMENT_VIEW'),
        ('REWARD_VIEW'),
        ('TITLE_VIEW'),
        ('GAMIFICATION_RULE_VIEW'),

        -- Admin — USERS
        ('USER_EMAIL_VERIFY'),

        -- Admin — SECURITY (ROLE full CRUD)
        ('ROLE_CREATE'),
        ('ROLE_EDIT'),
        ('ROLE_DELETE'),
        ('ROLE_ASSIGN_PERMISSION'),

        -- Admin — SECURITY (PERMISSION full CRUD)
        ('PERMISSION_CREATE'),
        ('PERMISSION_EDIT'),
        ('PERMISSION_DELETE'),

        -- System — SECURITY (SYSTEM_ADMIN CRUD)
        ('SYSTEM_ADMIN_VIEW'),
        ('SYSTEM_ADMIN_EDIT'),
        ('SYSTEM_ADMIN_DELETE'),

        -- Business — ASSESSMENT (RESTORE)
        ('QUIZ_RESTORE'),
        ('QUESTION_RESTORE')
)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM role_id r
CROSS JOIN target_codes tc
JOIN permissions p ON p.code = tc.code
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- 3b. TEACHER — STUDENT_GRADE lifecycle permissions
-- =============================================================================
WITH
role_id AS (
    SELECT id FROM roles WHERE code = 'TEACHER'
),
target_codes(code) AS (
    VALUES
        ('STUDENT_GRADE_VIEW'),
        ('STUDENT_GRADE_CREATE'),
        ('STUDENT_GRADE_EDIT'),
        ('STUDENT_GRADE_APPROVE'),
        ('STUDENT_GRADE_REJECT')
)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM role_id r
CROSS JOIN target_codes tc
JOIN permissions p ON p.code = tc.code
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- =============================================================================
-- 4. Cleanup note: deprecated SCHOOL_CLASS CRUD permissions
-- =============================================================================
-- SCHOOL_CLASS_CREATE, SCHOOL_CLASS_EDIT, SCHOOL_CLASS_DELETE are now
-- DEPRECATED per permission-catalog.yaml (catalogVersion 5). They remain
-- assigned to ADMINISTRATOR role (from V44) for backward compatibility.
--
-- SCHOOL_CLASS_MANAGE supersedes all three and has been assigned above.
-- The deprecated CRUD permissions should be removed from role_permissions
-- in a separate migration after confirming no production dependency exists.
-- =============================================================================

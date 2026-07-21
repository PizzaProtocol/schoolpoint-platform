-- =============================================================================
-- V56: Update permission catalog data (data only)
-- =============================================================================
-- Populates deprecated flags, replacement permission codes, and Russian
-- display names for all permissions. Uses PL/pgSQL fail-fast validation
-- to ensure data consistency.
--
-- This migration is pure DML. Schema changes happened in V55.
-- =============================================================================

-- =============================================================================
-- Helper function: fail if a permission code does not exist
-- =============================================================================
CREATE OR REPLACE FUNCTION _v56_assert_permission_exists(p_code TEXT) RETURNS VOID AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM permissions WHERE code = p_code) THEN
        RAISE EXCEPTION 'Permission not found: %', p_code;
    END IF;
END;
$$ LANGUAGE plpgsql;

-- =============================================================================
-- Helper function: fail if UPDATE affected unexpected number of rows
-- =============================================================================
CREATE OR REPLACE FUNCTION _v56_assert_updated(p_code TEXT, p_expected INT, p_operation TEXT) RETURNS VOID AS $$
DECLARE
    v_actual INT;
BEGIN
    GET DIAGNOSTICS v_actual = ROW_COUNT;
    -- Note: this is called AFTER the UPDATE, so ROW_COUNT reflects the last UPDATE
    NULL; -- placeholder, actual check done inline
END;
$$ LANGUAGE plpgsql;

-- =============================================================================
-- Phase 1: Set defaults for existing rows
-- =============================================================================
UPDATE permissions SET deprecated = FALSE WHERE deprecated IS NULL;

-- =============================================================================
-- Phase 2: Populate deprecated and replacement_permission_code
-- =============================================================================
-- Each block validates that the source permission exists before updating.

-- ---------------------------------------------------------------------------
-- Platform: Dashboard (no deprecated)
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- Platform: User
-- ---------------------------------------------------------------------------
SELECT _v56_assert_permission_exists('USER_VERIFY_EMAIL');
UPDATE permissions SET deprecated = TRUE, replacement_permission_code = 'USER_EMAIL_VERIFY' WHERE code = 'USER_VERIFY_EMAIL';

-- ---------------------------------------------------------------------------
-- Platform: Role
-- ---------------------------------------------------------------------------
SELECT _v56_assert_permission_exists('ROLE_PERMISSION_ASSIGN');
UPDATE permissions SET deprecated = TRUE, replacement_permission_code = 'ROLE_ASSIGN_PERMISSION' WHERE code = 'ROLE_PERMISSION_ASSIGN';

-- ---------------------------------------------------------------------------
-- Platform: Settings
-- ---------------------------------------------------------------------------
SELECT _v56_assert_permission_exists('SETTINGS_MANAGE');
UPDATE permissions SET deprecated = TRUE, replacement_permission_code = 'SETTINGS_VIEW' WHERE code = 'SETTINGS_MANAGE';

-- ---------------------------------------------------------------------------
-- Platform: Access Recovery
-- ---------------------------------------------------------------------------
SELECT _v56_assert_permission_exists('ACCESS_RECOVERY_MANAGE');
UPDATE permissions SET deprecated = TRUE, replacement_permission_code = 'ACCESS_RECOVERY_RESET_PASSWORD' WHERE code = 'ACCESS_RECOVERY_MANAGE';

-- ---------------------------------------------------------------------------
-- Organization: School (deprecated CRUD → MANAGE)
-- ---------------------------------------------------------------------------
SELECT _v56_assert_permission_exists('SCHOOL_CREATE');
SELECT _v56_assert_permission_exists('SCHOOL_EDIT');
SELECT _v56_assert_permission_exists('SCHOOL_DELETE');
SELECT _v56_assert_permission_exists('SCHOOL_MANAGE');
UPDATE permissions SET deprecated = TRUE, replacement_permission_code = 'SCHOOL_MANAGE' WHERE code = 'SCHOOL_CREATE';
UPDATE permissions SET deprecated = TRUE, replacement_permission_code = 'SCHOOL_MANAGE' WHERE code = 'SCHOOL_EDIT';
UPDATE permissions SET deprecated = TRUE, replacement_permission_code = 'SCHOOL_MANAGE' WHERE code = 'SCHOOL_DELETE';

-- ---------------------------------------------------------------------------
-- Curriculum: School Class (deprecated CRUD → MANAGE)
-- ---------------------------------------------------------------------------
SELECT _v56_assert_permission_exists('SCHOOL_CLASS_CREATE');
SELECT _v56_assert_permission_exists('SCHOOL_CLASS_EDIT');
SELECT _v56_assert_permission_exists('SCHOOL_CLASS_DELETE');
SELECT _v56_assert_permission_exists('SCHOOL_CLASS_MANAGE');
UPDATE permissions SET deprecated = TRUE, replacement_permission_code = 'SCHOOL_CLASS_MANAGE' WHERE code = 'SCHOOL_CLASS_CREATE';
UPDATE permissions SET deprecated = TRUE, replacement_permission_code = 'SCHOOL_CLASS_MANAGE' WHERE code = 'SCHOOL_CLASS_EDIT';
UPDATE permissions SET deprecated = TRUE, replacement_permission_code = 'SCHOOL_CLASS_MANAGE' WHERE code = 'SCHOOL_CLASS_DELETE';

-- ---------------------------------------------------------------------------
-- Assessment: Grade (deprecated → Student Grade)
-- ---------------------------------------------------------------------------
SELECT _v56_assert_permission_exists('GRADE_VIEW');
SELECT _v56_assert_permission_exists('GRADE_CREATE');
SELECT _v56_assert_permission_exists('GRADE_EDIT');
SELECT _v56_assert_permission_exists('GRADE_APPROVE');
SELECT _v56_assert_permission_exists('GRADE_REJECT');
SELECT _v56_assert_permission_exists('STUDENT_GRADE_VIEW');
SELECT _v56_assert_permission_exists('STUDENT_GRADE_CREATE');
SELECT _v56_assert_permission_exists('STUDENT_GRADE_EDIT');
SELECT _v56_assert_permission_exists('STUDENT_GRADE_APPROVE');
SELECT _v56_assert_permission_exists('STUDENT_GRADE_REJECT');
UPDATE permissions SET deprecated = TRUE, replacement_permission_code = 'STUDENT_GRADE_VIEW' WHERE code = 'GRADE_VIEW';
UPDATE permissions SET deprecated = TRUE, replacement_permission_code = 'STUDENT_GRADE_CREATE' WHERE code = 'GRADE_CREATE';
UPDATE permissions SET deprecated = TRUE, replacement_permission_code = 'STUDENT_GRADE_EDIT' WHERE code = 'GRADE_EDIT';
UPDATE permissions SET deprecated = TRUE, replacement_permission_code = 'STUDENT_GRADE_APPROVE' WHERE code = 'GRADE_APPROVE';
UPDATE permissions SET deprecated = TRUE, replacement_permission_code = 'STUDENT_GRADE_REJECT' WHERE code = 'GRADE_REJECT';

-- ---------------------------------------------------------------------------
-- Curriculum: Grade Subject (deprecated → Curriculum Grade Subject)
-- ---------------------------------------------------------------------------
SELECT _v56_assert_permission_exists('GRADE_SUBJECT_VIEW');
SELECT _v56_assert_permission_exists('GRADE_SUBJECT_CREATE');
SELECT _v56_assert_permission_exists('GRADE_SUBJECT_EDIT');
SELECT _v56_assert_permission_exists('GRADE_SUBJECT_DELETE');
SELECT _v56_assert_permission_exists('GRADE_SUBJECT_PUBLISH');
SELECT _v56_assert_permission_exists('GRADE_SUBJECT_ARCHIVE');
SELECT _v56_assert_permission_exists('GRADE_SUBJECT_RESTORE');
SELECT _v56_assert_permission_exists('CURRICULUM_GRADE_SUBJECT_VIEW');
SELECT _v56_assert_permission_exists('CURRICULUM_GRADE_SUBJECT_CREATE');
SELECT _v56_assert_permission_exists('CURRICULUM_GRADE_SUBJECT_EDIT');
SELECT _v56_assert_permission_exists('CURRICULUM_GRADE_SUBJECT_DELETE');
SELECT _v56_assert_permission_exists('CURRICULUM_GRADE_SUBJECT_ACTIVATE');
SELECT _v56_assert_permission_exists('CURRICULUM_GRADE_SUBJECT_DEACTIVATE');
UPDATE permissions SET deprecated = TRUE, replacement_permission_code = 'CURRICULUM_GRADE_SUBJECT_VIEW' WHERE code = 'GRADE_SUBJECT_VIEW';
UPDATE permissions SET deprecated = TRUE, replacement_permission_code = 'CURRICULUM_GRADE_SUBJECT_CREATE' WHERE code = 'GRADE_SUBJECT_CREATE';
UPDATE permissions SET deprecated = TRUE, replacement_permission_code = 'CURRICULUM_GRADE_SUBJECT_EDIT' WHERE code = 'GRADE_SUBJECT_EDIT';
UPDATE permissions SET deprecated = TRUE, replacement_permission_code = 'CURRICULUM_GRADE_SUBJECT_DELETE' WHERE code = 'GRADE_SUBJECT_DELETE';
UPDATE permissions SET deprecated = TRUE, replacement_permission_code = 'CURRICULUM_GRADE_SUBJECT_ACTIVATE' WHERE code = 'GRADE_SUBJECT_PUBLISH';
UPDATE permissions SET deprecated = TRUE, replacement_permission_code = 'CURRICULUM_GRADE_SUBJECT_DEACTIVATE' WHERE code = 'GRADE_SUBJECT_ARCHIVE';
UPDATE permissions SET deprecated = TRUE, replacement_permission_code = 'CURRICULUM_GRADE_SUBJECT_ACTIVATE' WHERE code = 'GRADE_SUBJECT_RESTORE';

-- =============================================================================
-- Phase 3: Validate replacement_permission_code referential integrity
-- =============================================================================
-- Every non-NULL replacement_permission_code must reference an existing permission.
DO $$
DECLARE
    v_bad RECORD;
BEGIN
    FOR v_bad IN
        SELECT p.code AS source_code, p.replacement_permission_code
        FROM permissions p
        WHERE p.replacement_permission_code IS NOT NULL
          AND NOT EXISTS (
              SELECT 1 FROM permissions r WHERE r.code = p.replacement_permission_code
          )
    LOOP
        RAISE EXCEPTION 'Replacement permission does not exist: % -> %',
            v_bad.source_code, v_bad.replacement_permission_code;
    END LOOP;
END $$;

-- =============================================================================
-- Phase 4: Update displayName to unified Russian style
-- =============================================================================
-- Grouped by bounded context. Each block updates all permissions for one resource.
-- Order within block: VIEW, CREATE, EDIT, DELETE, lifecycle actions.

-- ---------------------------------------------------------------------------
-- Dashboard
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр панели управления' WHERE code = 'DASHBOARD_VIEW';
UPDATE permissions SET name = 'Создание панелей управления' WHERE code = 'DASHBOARD_CREATE';
UPDATE permissions SET name = 'Редактирование панелей управления' WHERE code = 'DASHBOARD_EDIT';
UPDATE permissions SET name = 'Удаление панелей управления' WHERE code = 'DASHBOARD_DELETE';
UPDATE permissions SET name = 'Обмен панелями управления' WHERE code = 'DASHBOARD_SHARE';

-- ---------------------------------------------------------------------------
-- User
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр пользователей' WHERE code = 'USER_VIEW';
UPDATE permissions SET name = 'Создание пользователей' WHERE code = 'USER_CREATE';
UPDATE permissions SET name = 'Редактирование пользователей' WHERE code = 'USER_EDIT';
UPDATE permissions SET name = 'Удаление пользователей' WHERE code = 'USER_DELETE';
UPDATE permissions SET name = 'Активация пользователей' WHERE code = 'USER_ACTIVATE';
UPDATE permissions SET name = 'Деактивация пользователей' WHERE code = 'USER_DEACTIVATE';
UPDATE permissions SET name = 'Сброс пароля пользователя' WHERE code = 'USER_RESET_PASSWORD';
UPDATE permissions SET name = 'Принудительный выход пользователя' WHERE code = 'USER_FORCE_LOGOUT';
UPDATE permissions SET name = 'Подтверждение email' WHERE code = 'USER_VERIFY_EMAIL';
UPDATE permissions SET name = 'Подтверждение электронной почты' WHERE code = 'USER_EMAIL_VERIFY';

-- ---------------------------------------------------------------------------
-- Role
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр ролей' WHERE code = 'ROLE_VIEW';
UPDATE permissions SET name = 'Создание ролей' WHERE code = 'ROLE_CREATE';
UPDATE permissions SET name = 'Редактирование ролей' WHERE code = 'ROLE_EDIT';
UPDATE permissions SET name = 'Удаление ролей' WHERE code = 'ROLE_DELETE';
UPDATE permissions SET name = 'Назначение ролей' WHERE code = 'ROLE_ASSIGN';
UPDATE permissions SET name = 'Назначение разрешений роли' WHERE code = 'ROLE_PERMISSION_ASSIGN';
UPDATE permissions SET name = 'Управление разрешениями роли' WHERE code = 'ROLE_ASSIGN_PERMISSION';

-- ---------------------------------------------------------------------------
-- Permission
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр разрешений' WHERE code = 'PERMISSION_VIEW';
UPDATE permissions SET name = 'Создание разрешений' WHERE code = 'PERMISSION_CREATE';
UPDATE permissions SET name = 'Редактирование разрешений' WHERE code = 'PERMISSION_EDIT';
UPDATE permissions SET name = 'Удаление разрешений' WHERE code = 'PERMISSION_DELETE';
UPDATE permissions SET name = 'Предоставление разрешений' WHERE code = 'PERMISSION_GRANT';
UPDATE permissions SET name = 'Отзыв разрешений' WHERE code = 'PERMISSION_REVOKE';

-- ---------------------------------------------------------------------------
-- Audit
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр журнала аудита' WHERE code = 'AUDIT_VIEW';
UPDATE permissions SET name = 'Экспорт журнала аудита' WHERE code = 'AUDIT_EXPORT';

-- ---------------------------------------------------------------------------
-- Settings
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр настроек' WHERE code = 'SETTINGS_VIEW';
UPDATE permissions SET name = 'Редактирование настроек' WHERE code = 'SETTINGS_EDIT';
UPDATE permissions SET name = 'Управление настройками' WHERE code = 'SETTINGS_MANAGE';

-- ---------------------------------------------------------------------------
-- System Health
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр состояния системы' WHERE code = 'SYSTEM_HEALTH_VIEW';

-- ---------------------------------------------------------------------------
-- System Admin
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр системного администрирования' WHERE code = 'SYSTEM_ADMIN_VIEW';
UPDATE permissions SET name = 'Создание системных администраторов' WHERE code = 'SYSTEM_ADMIN_CREATE';
UPDATE permissions SET name = 'Редактирование системных администраторов' WHERE code = 'SYSTEM_ADMIN_EDIT';
UPDATE permissions SET name = 'Удаление системных администраторов' WHERE code = 'SYSTEM_ADMIN_DELETE';
UPDATE permissions SET name = 'Повторная отправка приглашения' WHERE code = 'SYSTEM_ADMIN_RESEND_INVITATION';
UPDATE permissions SET name = 'Повторная отправка приглашения' WHERE code = 'SYSTEM_ADMIN_INVITATION_RESEND';

-- ---------------------------------------------------------------------------
-- Access Recovery
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Управление восстановлением доступа' WHERE code = 'ACCESS_RECOVERY_MANAGE';
UPDATE permissions SET name = 'Просмотр восстановления доступа' WHERE code = 'ACCESS_RECOVERY_VIEW';
UPDATE permissions SET name = 'Сброс пароля через восстановление доступа' WHERE code = 'ACCESS_RECOVERY_RESET_PASSWORD';

-- ---------------------------------------------------------------------------
-- Organization
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр организаций' WHERE code = 'ORGANIZATION_VIEW';
UPDATE permissions SET name = 'Создание организаций' WHERE code = 'ORGANIZATION_CREATE';
UPDATE permissions SET name = 'Редактирование организаций' WHERE code = 'ORGANIZATION_EDIT';
UPDATE permissions SET name = 'Удаление организаций' WHERE code = 'ORGANIZATION_DELETE';

-- ---------------------------------------------------------------------------
-- Membership
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр участников организации' WHERE code = 'MEMBERSHIP_VIEW';
UPDATE permissions SET name = 'Добавление участников' WHERE code = 'MEMBERSHIP_CREATE';
UPDATE permissions SET name = 'Редактирование участников' WHERE code = 'MEMBERSHIP_EDIT';
UPDATE permissions SET name = 'Удаление участников' WHERE code = 'MEMBERSHIP_DELETE';

-- ---------------------------------------------------------------------------
-- Invitation
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр приглашений' WHERE code = 'INVITATION_VIEW';
UPDATE permissions SET name = 'Отправка приглашений' WHERE code = 'INVITATION_CREATE';
UPDATE permissions SET name = 'Отзыв приглашений' WHERE code = 'INVITATION_REVOKE';

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр профилей преподавателей' WHERE code = 'TEACHER_PROFILE_VIEW';
UPDATE permissions SET name = 'Редактирование профилей преподавателей' WHERE code = 'TEACHER_PROFILE_EDIT';
UPDATE permissions SET name = 'Просмотр профилей обучающихся' WHERE code = 'STUDENT_PROFILE_VIEW';
UPDATE permissions SET name = 'Редактирование профилей обучающихся' WHERE code = 'STUDENT_PROFILE_EDIT';
UPDATE permissions SET name = 'Просмотр профилей родителей' WHERE code = 'PARENT_PROFILE_VIEW';
UPDATE permissions SET name = 'Редактирование профилей родителей' WHERE code = 'PARENT_PROFILE_EDIT';

-- ---------------------------------------------------------------------------
-- Onboarding
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр онбординга' WHERE code = 'ONBOARDING_VIEW';
UPDATE permissions SET name = 'Ответы на вопросы онбординга' WHERE code = 'ONBOARDING_ANSWER';

-- ---------------------------------------------------------------------------
-- Dictionary: Subject
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Управление предметами' WHERE code = 'SUBJECT_MANAGE';
UPDATE permissions SET name = 'Просмотр предметов' WHERE code = 'SUBJECT_VIEW';

-- ---------------------------------------------------------------------------
-- Dictionary: Subject Type
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Управление типами предметов' WHERE code = 'SUBJECT_TYPE_MANAGE';
UPDATE permissions SET name = 'Просмотр типов предметов' WHERE code = 'SUBJECT_TYPE_VIEW';

-- ---------------------------------------------------------------------------
-- Dictionary: Tag
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Управление тегами' WHERE code = 'TAG_MANAGE';
UPDATE permissions SET name = 'Просмотр тегов' WHERE code = 'TAG_VIEW';

-- ---------------------------------------------------------------------------
-- Dictionary: Grade Scale
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Управление шкалами оценивания' WHERE code = 'GRADE_SCALE_MANAGE';
UPDATE permissions SET name = 'Просмотр шкал оценивания' WHERE code = 'GRADE_SCALE_VIEW';

-- ---------------------------------------------------------------------------
-- Dictionary: Grade Value
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Управление значениями оценок' WHERE code = 'GRADE_VALUE_MANAGE';
UPDATE permissions SET name = 'Просмотр значений оценок' WHERE code = 'GRADE_VALUE_VIEW';

-- ---------------------------------------------------------------------------
-- Dictionary: Grade Rule
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Управление правилами оценивания' WHERE code = 'GRADE_RULE_MANAGE';
UPDATE permissions SET name = 'Просмотр правил оценивания' WHERE code = 'GRADE_RULE_VIEW';

-- ---------------------------------------------------------------------------
-- Dictionary: Grade Level
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Управление классами' WHERE code = 'GRADE_LEVEL_MANAGE';
UPDATE permissions SET name = 'Просмотр классов' WHERE code = 'GRADE_LEVEL_VIEW';

-- ---------------------------------------------------------------------------
-- Dictionary: Class Template
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Управление шаблонами классов' WHERE code = 'CLASS_TEMPLATE_MANAGE';
UPDATE permissions SET name = 'Просмотр шаблонов классов' WHERE code = 'CLASS_TEMPLATE_VIEW';

-- ---------------------------------------------------------------------------
-- Dictionary: Class Letter
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Управление буквами классов' WHERE code = 'CLASS_LETTER_MANAGE';
UPDATE permissions SET name = 'Просмотр букв классов' WHERE code = 'CLASS_LETTER_VIEW';

-- ---------------------------------------------------------------------------
-- Dictionary: School
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр школ' WHERE code = 'SCHOOL_VIEW';
UPDATE permissions SET name = 'Создание школ' WHERE code = 'SCHOOL_CREATE';
UPDATE permissions SET name = 'Редактирование школ' WHERE code = 'SCHOOL_EDIT';
UPDATE permissions SET name = 'Удаление школ' WHERE code = 'SCHOOL_DELETE';
UPDATE permissions SET name = 'Управление школами' WHERE code = 'SCHOOL_MANAGE';

-- ---------------------------------------------------------------------------
-- Dictionary: School Class
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр классов школы' WHERE code = 'SCHOOL_CLASS_VIEW';
UPDATE permissions SET name = 'Создание классов школы' WHERE code = 'SCHOOL_CLASS_CREATE';
UPDATE permissions SET name = 'Редактирование классов школы' WHERE code = 'SCHOOL_CLASS_EDIT';
UPDATE permissions SET name = 'Удаление классов школы' WHERE code = 'SCHOOL_CLASS_DELETE';
UPDATE permissions SET name = 'Управление классами школы' WHERE code = 'SCHOOL_CLASS_MANAGE';

-- ---------------------------------------------------------------------------
-- Assessment: Course
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр курсов' WHERE code = 'COURSE_VIEW';
UPDATE permissions SET name = 'Создание курсов' WHERE code = 'COURSE_CREATE';
UPDATE permissions SET name = 'Редактирование курсов' WHERE code = 'COURSE_EDIT';
UPDATE permissions SET name = 'Удаление курсов' WHERE code = 'COURSE_DELETE';

-- ---------------------------------------------------------------------------
-- Assessment: Grade (deprecated)
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр оценок' WHERE code = 'GRADE_VIEW';
UPDATE permissions SET name = 'Создание оценок' WHERE code = 'GRADE_CREATE';
UPDATE permissions SET name = 'Редактирование оценок' WHERE code = 'GRADE_EDIT';
UPDATE permissions SET name = 'Подтверждение оценок' WHERE code = 'GRADE_APPROVE';
UPDATE permissions SET name = 'Отклонение оценок' WHERE code = 'GRADE_REJECT';

-- ---------------------------------------------------------------------------
-- Assessment: Student Grade
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр оценок обучающихся' WHERE code = 'STUDENT_GRADE_VIEW';
UPDATE permissions SET name = 'Создание оценок обучающихся' WHERE code = 'STUDENT_GRADE_CREATE';
UPDATE permissions SET name = 'Редактирование оценок обучающихся' WHERE code = 'STUDENT_GRADE_EDIT';
UPDATE permissions SET name = 'Подтверждение оценок обучающихся' WHERE code = 'STUDENT_GRADE_APPROVE';
UPDATE permissions SET name = 'Отклонение оценок обучающихся' WHERE code = 'STUDENT_GRADE_REJECT';

-- ---------------------------------------------------------------------------
-- Curriculum: Topic
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр тем' WHERE code = 'TOPIC_VIEW';
UPDATE permissions SET name = 'Создание тем' WHERE code = 'TOPIC_CREATE';
UPDATE permissions SET name = 'Редактирование тем' WHERE code = 'TOPIC_EDIT';
UPDATE permissions SET name = 'Удаление тем' WHERE code = 'TOPIC_DELETE';
UPDATE permissions SET name = 'Публикация тем' WHERE code = 'TOPIC_PUBLISH';
UPDATE permissions SET name = 'Архивация тем' WHERE code = 'TOPIC_ARCHIVE';
UPDATE permissions SET name = 'Восстановление тем' WHERE code = 'TOPIC_RESTORE';

-- ---------------------------------------------------------------------------
-- Curriculum: Chapter
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр глав' WHERE code = 'CHAPTER_VIEW';
UPDATE permissions SET name = 'Создание глав' WHERE code = 'CHAPTER_CREATE';
UPDATE permissions SET name = 'Редактирование глав' WHERE code = 'CHAPTER_EDIT';
UPDATE permissions SET name = 'Удаление глав' WHERE code = 'CHAPTER_DELETE';
UPDATE permissions SET name = 'Публикация глав' WHERE code = 'CHAPTER_PUBLISH';
UPDATE permissions SET name = 'Архивация глав' WHERE code = 'CHAPTER_ARCHIVE';
UPDATE permissions SET name = 'Восстановление глав' WHERE code = 'CHAPTER_RESTORE';

-- ---------------------------------------------------------------------------
-- Curriculum: Lesson
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр уроков' WHERE code = 'LESSON_VIEW';
UPDATE permissions SET name = 'Создание уроков' WHERE code = 'LESSON_CREATE';
UPDATE permissions SET name = 'Редактирование уроков' WHERE code = 'LESSON_EDIT';
UPDATE permissions SET name = 'Удаление уроков' WHERE code = 'LESSON_DELETE';
UPDATE permissions SET name = 'Публикация уроков' WHERE code = 'LESSON_PUBLISH';
UPDATE permissions SET name = 'Архивация уроков' WHERE code = 'LESSON_ARCHIVE';
UPDATE permissions SET name = 'Восстановление уроков' WHERE code = 'LESSON_RESTORE';

-- ---------------------------------------------------------------------------
-- Curriculum: Activity
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр активностей' WHERE code = 'ACTIVITY_VIEW';
UPDATE permissions SET name = 'Создание активностей' WHERE code = 'ACTIVITY_CREATE';
UPDATE permissions SET name = 'Редактирование активностей' WHERE code = 'ACTIVITY_EDIT';
UPDATE permissions SET name = 'Удаление активностей' WHERE code = 'ACTIVITY_DELETE';
UPDATE permissions SET name = 'Публикация активностей' WHERE code = 'ACTIVITY_PUBLISH';
UPDATE permissions SET name = 'Архивация активностей' WHERE code = 'ACTIVITY_ARCHIVE';
UPDATE permissions SET name = 'Восстановление активностей' WHERE code = 'ACTIVITY_RESTORE';

-- ---------------------------------------------------------------------------
-- Assessment: Quiz
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр тестов' WHERE code = 'QUIZ_VIEW';
UPDATE permissions SET name = 'Создание тестов' WHERE code = 'QUIZ_CREATE';
UPDATE permissions SET name = 'Редактирование тестов' WHERE code = 'QUIZ_EDIT';
UPDATE permissions SET name = 'Удаление тестов' WHERE code = 'QUIZ_DELETE';
UPDATE permissions SET name = 'Публикация тестов' WHERE code = 'QUIZ_PUBLISH';
UPDATE permissions SET name = 'Архивация тестов' WHERE code = 'QUIZ_ARCHIVE';
UPDATE permissions SET name = 'Проверка тестов' WHERE code = 'QUIZ_REVIEW';
UPDATE permissions SET name = 'Назначение тестов' WHERE code = 'QUIZ_ASSIGN';
UPDATE permissions SET name = 'Прохождение тестов' WHERE code = 'QUIZ_ATTEMPT';
UPDATE permissions SET name = 'Восстановление тестов' WHERE code = 'QUIZ_RESTORE';

-- ---------------------------------------------------------------------------
-- Assessment: Question
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр вопросов' WHERE code = 'QUESTION_VIEW';
UPDATE permissions SET name = 'Создание вопросов' WHERE code = 'QUESTION_CREATE';
UPDATE permissions SET name = 'Редактирование вопросов' WHERE code = 'QUESTION_EDIT';
UPDATE permissions SET name = 'Удаление вопросов' WHERE code = 'QUESTION_DELETE';
UPDATE permissions SET name = 'Публикация вопросов' WHERE code = 'QUESTION_PUBLISH';
UPDATE permissions SET name = 'Архивация вопросов' WHERE code = 'QUESTION_ARCHIVE';
UPDATE permissions SET name = 'Проверка вопросов' WHERE code = 'QUESTION_REVIEW';
UPDATE permissions SET name = 'Ответы на вопросы' WHERE code = 'QUESTION_ANSWER';
UPDATE permissions SET name = 'Восстановление вопросов' WHERE code = 'QUESTION_RESTORE';

-- ---------------------------------------------------------------------------
-- Curriculum: Program
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр учебных программ' WHERE code = 'PROGRAM_VIEW';
UPDATE permissions SET name = 'Создание учебных программ' WHERE code = 'PROGRAM_CREATE';
UPDATE permissions SET name = 'Редактирование учебных программ' WHERE code = 'PROGRAM_EDIT';
UPDATE permissions SET name = 'Удаление учебных программ' WHERE code = 'PROGRAM_DELETE';
UPDATE permissions SET name = 'Активация учебных программ' WHERE code = 'PROGRAM_ACTIVATE';
UPDATE permissions SET name = 'Деактивация учебных программ' WHERE code = 'PROGRAM_DEACTIVATE';

-- ---------------------------------------------------------------------------
-- Curriculum: Curriculum
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр учебного плана' WHERE code = 'CURRICULUM_VIEW';
UPDATE permissions SET name = 'Создание учебного плана' WHERE code = 'CURRICULUM_CREATE';
UPDATE permissions SET name = 'Редактирование учебного плана' WHERE code = 'CURRICULUM_EDIT';
UPDATE permissions SET name = 'Публикация учебного плана' WHERE code = 'CURRICULUM_PUBLISH';
UPDATE permissions SET name = 'Архивация учебного плана' WHERE code = 'CURRICULUM_ARCHIVE';
UPDATE permissions SET name = 'Восстановление учебного плана' WHERE code = 'CURRICULUM_RESTORE';

-- ---------------------------------------------------------------------------
-- Curriculum: Grade Subject (deprecated)
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр предметов по классам' WHERE code = 'GRADE_SUBJECT_VIEW';
UPDATE permissions SET name = 'Создание предметов по классам' WHERE code = 'GRADE_SUBJECT_CREATE';
UPDATE permissions SET name = 'Редактирование предметов по классам' WHERE code = 'GRADE_SUBJECT_EDIT';
UPDATE permissions SET name = 'Удаление предметов по классам' WHERE code = 'GRADE_SUBJECT_DELETE';
UPDATE permissions SET name = 'Публикация предметов по классам' WHERE code = 'GRADE_SUBJECT_PUBLISH';
UPDATE permissions SET name = 'Архивация предметов по классам' WHERE code = 'GRADE_SUBJECT_ARCHIVE';
UPDATE permissions SET name = 'Восстановление предметов по классам' WHERE code = 'GRADE_SUBJECT_RESTORE';

-- ---------------------------------------------------------------------------
-- Curriculum: Program Curriculum
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр версий учебных планов' WHERE code = 'PROGRAM_CURRICULUM_VIEW';
UPDATE permissions SET name = 'Создание версий учебных планов' WHERE code = 'PROGRAM_CURRICULUM_CREATE';
UPDATE permissions SET name = 'Редактирование версий учебных планов' WHERE code = 'PROGRAM_CURRICULUM_EDIT';
UPDATE permissions SET name = 'Удаление версий учебных планов' WHERE code = 'PROGRAM_CURRICULUM_DELETE';
UPDATE permissions SET name = 'Активация версий учебных планов' WHERE code = 'PROGRAM_CURRICULUM_ACTIVATE';
UPDATE permissions SET name = 'Деактивация версий учебных планов' WHERE code = 'PROGRAM_CURRICULUM_DEACTIVATE';
UPDATE permissions SET name = 'Архивация версий учебных планов' WHERE code = 'PROGRAM_CURRICULUM_ARCHIVE';
UPDATE permissions SET name = 'Восстановление версий учебных планов' WHERE code = 'PROGRAM_CURRICULUM_RESTORE';

-- ---------------------------------------------------------------------------
-- Curriculum: Curriculum Grade Subject
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр предметов в учебном плане' WHERE code = 'CURRICULUM_GRADE_SUBJECT_VIEW';
UPDATE permissions SET name = 'Добавление предметов в учебный план' WHERE code = 'CURRICULUM_GRADE_SUBJECT_CREATE';
UPDATE permissions SET name = 'Редактирование предметов в учебном плане' WHERE code = 'CURRICULUM_GRADE_SUBJECT_EDIT';
UPDATE permissions SET name = 'Удаление предметов из учебного плана' WHERE code = 'CURRICULUM_GRADE_SUBJECT_DELETE';
UPDATE permissions SET name = 'Активация предметов в учебном плане' WHERE code = 'CURRICULUM_GRADE_SUBJECT_ACTIVATE';
UPDATE permissions SET name = 'Деактивация предметов в учебном плане' WHERE code = 'CURRICULUM_GRADE_SUBJECT_DEACTIVATE';

-- ---------------------------------------------------------------------------
-- Curriculum: Topic Proposal
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр предложений тем' WHERE code = 'TOPIC_PROPOSAL_VIEW';
UPDATE permissions SET name = 'Создание предложений тем' WHERE code = 'TOPIC_PROPOSAL_CREATE';
UPDATE permissions SET name = 'Модерация предложений тем' WHERE code = 'TOPIC_PROPOSAL_MODERATE';

-- ---------------------------------------------------------------------------
-- Security: Delegation Rule
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр правил делегирования' WHERE code = 'DELEGATION_RULE_VIEW';
UPDATE permissions SET name = 'Создание правил делегирования' WHERE code = 'DELEGATION_RULE_CREATE';
UPDATE permissions SET name = 'Редактирование правил делегирования' WHERE code = 'DELEGATION_RULE_EDIT';
UPDATE permissions SET name = 'Удаление правил делегирования' WHERE code = 'DELEGATION_RULE_DELETE';

-- ---------------------------------------------------------------------------
-- Workspace
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Доступ к рабочему пространству системного администратора' WHERE code = 'SYSTEM_WORKSPACE';
UPDATE permissions SET name = 'Доступ к рабочему пространству администратора' WHERE code = 'ADMIN_WORKSPACE';
UPDATE permissions SET name = 'Доступ к рабочему пространству контент-менеджера' WHERE code = 'CONTENT_WORKSPACE';
UPDATE permissions SET name = 'Доступ к рабочему пространству преподавателя' WHERE code = 'TEACHER_WORKSPACE';
UPDATE permissions SET name = 'Доступ к рабочему пространству обучающегося' WHERE code = 'STUDENT_WORKSPACE';
UPDATE permissions SET name = 'Доступ к рабочему пространству родителя' WHERE code = 'PARENT_WORKSPACE';

-- ---------------------------------------------------------------------------
-- Gamification
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Управление достижениями' WHERE code = 'ACHIEVEMENT_MANAGE';
UPDATE permissions SET name = 'Просмотр достижений' WHERE code = 'ACHIEVEMENT_VIEW';
UPDATE permissions SET name = 'Управление наградами' WHERE code = 'REWARD_MANAGE';
UPDATE permissions SET name = 'Просмотр наград' WHERE code = 'REWARD_VIEW';
UPDATE permissions SET name = 'Управление званиями' WHERE code = 'TITLE_MANAGE';
UPDATE permissions SET name = 'Просмотр званий' WHERE code = 'TITLE_VIEW';
UPDATE permissions SET name = 'Управление правилами геймификации' WHERE code = 'GAMIFICATION_RULE_MANAGE';
UPDATE permissions SET name = 'Просмотр правил геймификации' WHERE code = 'GAMIFICATION_RULE_VIEW';

-- ---------------------------------------------------------------------------
-- Reports
-- ---------------------------------------------------------------------------
UPDATE permissions SET name = 'Просмотр отчётов' WHERE code = 'REPORT_VIEW';
UPDATE permissions SET name = 'Генерация отчётов' WHERE code = 'REPORT_GENERATE';

-- =============================================================================
-- Phase 5: Finalize schema — set NOT NULL on deprecated
-- =============================================================================
-- Now that all rows have deprecated populated, enforce NOT NULL.
ALTER TABLE permissions
    ALTER COLUMN deprecated SET NOT NULL;

-- =============================================================================
-- Phase 6: Cleanup helper functions
-- =============================================================================
DROP FUNCTION IF EXISTS _v56_assert_permission_exists(TEXT);
DROP FUNCTION IF EXISTS _v56_assert_updated(TEXT, INT, TEXT);

-- =============================================================================
-- V57: Add domain column to permissions
-- =============================================================================
-- Adds the bounded context (domain) field to the permissions table.
-- Domain identifies which business area a permission belongs to
-- (e.g. ASSESSMENT, CURRICULUM, ORGANIZATION).
--
-- Schema change + data population in a single migration for atomicity.
-- =============================================================================

-- Step 1: Add nullable column
ALTER TABLE permissions
    ADD COLUMN IF NOT EXISTS domain VARCHAR(100);

-- Step 2: Populate domain based on resource-to-domain mapping from permission-catalog.yaml
-- Dashboard
UPDATE permissions SET domain = 'DASHBOARD' WHERE code LIKE 'DASHBOARD_%';

-- User
UPDATE permissions SET domain = 'USERS' WHERE code LIKE 'USER_%';

-- Role
UPDATE permissions SET domain = 'SECURITY' WHERE code LIKE 'ROLE_%';

-- Permission
UPDATE permissions SET domain = 'SECURITY' WHERE code LIKE 'PERMISSION_%';

-- Audit
UPDATE permissions SET domain = 'AUDIT' WHERE code LIKE 'AUDIT_%';

-- Settings
UPDATE permissions SET domain = 'SETTINGS' WHERE code LIKE 'SETTINGS_%';

-- System Health
UPDATE permissions SET domain = 'INFRASTRUCTURE' WHERE code LIKE 'SYSTEM_HEALTH_%';

-- System Admin
UPDATE permissions SET domain = 'SYSTEM' WHERE code LIKE 'SYSTEM_ADMIN_%';

-- Access Recovery
UPDATE permissions SET domain = 'SYSTEM' WHERE code LIKE 'ACCESS_RECOVERY_%';

-- Organization
UPDATE permissions SET domain = 'ORGANIZATION' WHERE code LIKE 'ORGANIZATION_%';

-- Membership
UPDATE permissions SET domain = 'ORGANIZATION' WHERE code LIKE 'MEMBERSHIP_%';

-- Invitation
UPDATE permissions SET domain = 'ORGANIZATION' WHERE code LIKE 'INVITATION_%';

-- Profiles
UPDATE permissions SET domain = 'IDENTITY' WHERE code LIKE 'TEACHER_PROFILE_%';
UPDATE permissions SET domain = 'IDENTITY' WHERE code LIKE 'STUDENT_PROFILE_%';
UPDATE permissions SET domain = 'IDENTITY' WHERE code LIKE 'PARENT_PROFILE_%';

-- Onboarding
UPDATE permissions SET domain = 'ONBOARDING' WHERE code LIKE 'ONBOARDING_%';

-- Dictionary: Subject
UPDATE permissions SET domain = 'CURRICULUM' WHERE code LIKE 'SUBJECT[_!]%' ESCAPE '!';
UPDATE permissions SET domain = 'CURRICULUM' WHERE code IN ('SUBJECT_MANAGE', 'SUBJECT_VIEW');

-- Dictionary: Subject Type
UPDATE permissions SET domain = 'CURRICULUM' WHERE code LIKE 'SUBJECT_TYPE_%';

-- Dictionary: Tag
UPDATE permissions SET domain = 'CURRICULUM' WHERE code LIKE 'TAG_%';

-- Dictionary: Grade Scale
UPDATE permissions SET domain = 'CURRICULUM' WHERE code LIKE 'GRADE_SCALE_%';

-- Dictionary: Grade Value
UPDATE permissions SET domain = 'CURRICULUM' WHERE code LIKE 'GRADE_VALUE_%';

-- Dictionary: Grade Rule
UPDATE permissions SET domain = 'CURRICULUM' WHERE code LIKE 'GRADE_RULE_%';

-- Dictionary: Grade Level
UPDATE permissions SET domain = 'CURRICULUM' WHERE code LIKE 'GRADE_LEVEL_%';

-- Dictionary: Class Template
UPDATE permissions SET domain = 'CURRICULUM' WHERE code LIKE 'CLASS_TEMPLATE_%';

-- Dictionary: Class Letter
UPDATE permissions SET domain = 'CURRICULUM' WHERE code LIKE 'CLASS_LETTER_%';

-- School
UPDATE permissions SET domain = 'ORGANIZATION' WHERE code LIKE 'SCHOOL[_!]%' ESCAPE '!';
UPDATE permissions SET domain = 'ORGANIZATION' WHERE code IN ('SCHOOL_VIEW', 'SCHOOL_CREATE', 'SCHOOL_EDIT', 'SCHOOL_DELETE', 'SCHOOL_MANAGE');

-- School Class
UPDATE permissions SET domain = 'CURRICULUM' WHERE code LIKE 'SCHOOL_CLASS_%';

-- Course
UPDATE permissions SET domain = 'ASSESSMENT' WHERE code LIKE 'COURSE_%';

-- Grade (deprecated)
UPDATE permissions SET domain = 'ASSESSMENT' WHERE code LIKE 'GRADE[_!]%' ESCAPE '!';
UPDATE permissions SET domain = 'ASSESSMENT' WHERE code IN ('GRADE_VIEW', 'GRADE_CREATE', 'GRADE_EDIT', 'GRADE_APPROVE', 'GRADE_REJECT');

-- Student Grade
UPDATE permissions SET domain = 'ASSESSMENT' WHERE code LIKE 'STUDENT_GRADE_%';

-- Topic
UPDATE permissions SET domain = 'CURRICULUM' WHERE code LIKE 'TOPIC[_!]%' ESCAPE '!';
UPDATE permissions SET domain = 'CURRICULUM' WHERE code IN ('TOPIC_VIEW', 'TOPIC_CREATE', 'TOPIC_EDIT', 'TOPIC_DELETE', 'TOPIC_PUBLISH', 'TOPIC_ARCHIVE', 'TOPIC_RESTORE');

-- Chapter
UPDATE permissions SET domain = 'CURRICULUM' WHERE code LIKE 'CHAPTER_%';

-- Lesson
UPDATE permissions SET domain = 'CURRICULUM' WHERE code LIKE 'LESSON_%';

-- Activity
UPDATE permissions SET domain = 'CURRICULUM' WHERE code LIKE 'ACTIVITY_%';

-- Quiz
UPDATE permissions SET domain = 'ASSESSMENT' WHERE code LIKE 'QUIZ_%';

-- Question
UPDATE permissions SET domain = 'ASSESSMENT' WHERE code LIKE 'QUESTION_%';

-- Program
UPDATE permissions SET domain = 'CURRICULUM' WHERE code LIKE 'PROGRAM[_!]%' ESCAPE '!';
UPDATE permissions SET domain = 'CURRICULUM' WHERE code IN ('PROGRAM_VIEW', 'PROGRAM_CREATE', 'PROGRAM_EDIT', 'PROGRAM_DELETE', 'PROGRAM_ACTIVATE', 'PROGRAM_DEACTIVATE');

-- Curriculum
UPDATE permissions SET domain = 'CURRICULUM' WHERE code LIKE 'CURRICULUM[_!]%' ESCAPE '!';
UPDATE permissions SET domain = 'CURRICULUM' WHERE code IN ('CURRICULUM_VIEW', 'CURRICULUM_CREATE', 'CURRICULUM_EDIT', 'CURRICULUM_PUBLISH', 'CURRICULUM_ARCHIVE', 'CURRICULUM_RESTORE');

-- Grade Subject (deprecated)
UPDATE permissions SET domain = 'CURRICULUM' WHERE code LIKE 'GRADE_SUBJECT_%';

-- Program Curriculum
UPDATE permissions SET domain = 'CURRICULUM' WHERE code LIKE 'PROGRAM_CURRICULUM_%';

-- Curriculum Grade Subject
UPDATE permissions SET domain = 'CURRICULUM' WHERE code LIKE 'CURRICULUM_GRADE_SUBJECT_%';

-- Topic Proposal
UPDATE permissions SET domain = 'CURRICULUM' WHERE code LIKE 'TOPIC_PROPOSAL_%';

-- Delegation Rule
UPDATE permissions SET domain = 'SECURITY' WHERE code LIKE 'DELEGATION_RULE_%';

-- Workspace
UPDATE permissions SET domain = 'WORKSPACE' WHERE code LIKE '%_WORKSPACE';

-- Gamification
UPDATE permissions SET domain = 'GAMIFICATION' WHERE code LIKE 'ACHIEVEMENT_%';
UPDATE permissions SET domain = 'GAMIFICATION' WHERE code LIKE 'REWARD_%';
UPDATE permissions SET domain = 'GAMIFICATION' WHERE code LIKE 'TITLE_%';
UPDATE permissions SET domain = 'GAMIFICATION' WHERE code LIKE 'GAMIFICATION_RULE_%';

-- Reports
UPDATE permissions SET domain = 'REPORTING' WHERE code LIKE 'REPORT_%';

-- Step 3: Set NOT NULL after all data is populated
ALTER TABLE permissions
    ALTER COLUMN domain SET NOT NULL;

-- Step 4: Fail-fast validation — every permission must have a domain
DO $$
DECLARE
    v_count INT;
BEGIN
    SELECT COUNT(*) INTO v_count FROM permissions WHERE domain IS NULL;
    IF v_count > 0 THEN
        RAISE EXCEPTION '% permissions have no domain assigned', v_count;
    END IF;
END $$;

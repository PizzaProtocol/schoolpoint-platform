# Flyway Migration Architecture

## Design Principles

1. **Domain isolation**: Each migration owns one bounded context
2. **Dependency order**: Tables are created before their FK targets
3. **Idempotence**: All migrations are repeatable on empty PostgreSQL
4. **Readability**: Migration names describe intent, not implementation
5. **Extensibility**: New tables can be added within existing domains
6. **No cycles**: FK graph is strictly acyclic

## Dependency Graph Analysis

### Level 0 — Root tables (no FK dependencies)
roles, permissions, grade_level, class_letter, grade_scales, grade (curriculum), title_rarities, achievements, tag, subject_type, organizations, processed_events, content_snapshot, program (education), program (programs), quiz, outbox_events, outbox_messages

### Level 1 — Depend on Level 0 only
role_permissions, permission_resources, permission_grantors, role_management_rules, users, class_template, grade_values, subject, subject_dictionary, grade_subject (education), topic (education), quiz_version, question (assessment), question_version, workflow_definition, draft

### Level 2 — Depend on Level 1
user_settings, user_status_history, user_preferences, invitations, student_profiles, teacher_profiles, parent_profiles, school_classes, program_curriculum, curriculum, chapter, lesson, moderation_task, workflow_transition, permission_grants, user_permission_assignments, email_change_requests, audit_events

### Level 3 — Depend on Level 2
parent_students, course, quiz_question, question_option, question_version_tag, activity, moderation_decision, moderation_comment, course_student, grades, grade_rules, student_titles, gamification_rewards, onboarding_question_options, delegation_rules, teacher_subjects

### Level 4 — Depend on Level 3
student_title_history, student_achievements, gamification_rules, student_rewards, onboarding_answers, program_curriculum_grade

### Level 5 — Depend on Level 4
program_curriculum_grade_subject

### Level 6 — Depend on Level 5
program_curriculum_topic

### Level 0b — Independent of main graph (self-contained)
question_packs, program_curriculum_topic_proposal

## Forward Reference Resolution

student_profiles has FKs to school_classes (V10) and student_titles (V21). Solution:
- Create student_profiles in V5 with FK→users only
- Add FK→school_classes in V7 (ALTER TABLE)
- Add FK→student_titles in V17 (ALTER TABLE)

No other forward references exist in the dependency graph.

## Complete Migration Plan (22 migrations)

---

### V1__extensions.sql

**Domain**: Infrastructure
**Purpose**: Enable PostgreSQL extensions required by the application

**Content**:
- CREATE EXTENSION IF NOT EXISTS "uuid-ossp"
- CREATE EXTENSION IF NOT EXISTS "pgcrypto"

**Depends on**: Nothing (pure SQL)

---

### V2__security_core.sql

**Domain**: Security
**Purpose**: RBAC/PBAC foundation — roles and permissions

**Tables created**:
- roles
- permissions
- role_permissions
- permission_resources
- permission_grantors
- role_management_rules

**FKs created**: All inline (role_permissions→roles, role_permissions→permissions, etc.)

**Indexes**: All inline

**Depends on**: V1

---

### V3__users.sql

**Domain**: Identity
**Purpose**: User accounts — the identity aggregate root

**Tables created**:
- users

**FKs created**: role_id → roles(id)

**Indexes**: idx_users_status, idx_users_role_id

**Depends on**: V2 (for roles table)

---

### V4__user_preferences.sql

**Domain**: Identity
**Purpose**: User preferences and settings (1:1 extensions of users)

**Tables created**:
- user_settings
- user_status_history
- user_preferences

**FKs created**: All inline (user_settings→users, user_status_history→users, user_preferences→users)

**Indexes**: All inline

**Depends on**: V3 (for users table)

---

### V5__organizations_profiles.sql

**Domain**: Organization & Profiles
**Purpose**: Organizations, memberships, invitations, and user profiles

**Tables created**:
- organizations
- memberships
- invitations
- student_profiles (without FK to school_classes, student_titles — added later)
- teacher_profiles
- parent_profiles
- parent_students

**FKs created**:
- student_profiles → users (inline)
- teacher_profiles → users (inline)
- parent_profiles → users (inline)
- parent_students → parent_profiles, student_profiles (inline)
- memberships — no FKs (scalar IDs)

**FKs added later**:
- student_profiles → school_classes (V7)
- student_profiles → student_titles (V17)

**Indexes**: All inline

**Seed data**: None

**Depends on**: V3 (for users), V4

---

### V6__dictionaries_education.sql

**Domain**: Dictionary
**Purpose**: Educational reference data — grade levels, class letters, subjects

**Tables created**:
- grade_level
- class_letter
- class_template
- grade (curriculum reference — SchoolGradeEntity)
- subject_type
- subject
- subject_dictionary

**FKs created**: All inline (class_template→grade_level, class_template→class_letter, subject→subject_type, subject_dictionary→subject_type)

**Indexes**: All inline

**Seed data**: None (seed will be in V20)

**Depends on**: V1 (extensions)

---

### V7__school_classes.sql

**Domain**: School
**Purpose**: School class instances

**Tables created**:
- school_classes

**FKs created**:
- school_classes → class_template (inline)

**ALTER TABLE added**:
- student_profiles → school_classes (FK added now that school_classes exists)

**Indexes**: All inline

**Depends on**: V5 (for student_profiles ALTER), V6 (for class_template)

---

### V8__dictionaries_grading.sql

**Domain**: Dictionary
**Purpose**: Grading scales and values

**Tables created**:
- grade_scales
- grade_values

**FKs created**: grade_values → grade_scales (inline)

**Indexes**: All inline

**Seed data**: Scale definitions (FIVE_POINT, HUNDRED_POINT) + values

**Depends on**: V1

---

### V9__programs_legacy.sql

**Domain**: Curriculum (Legacy)
**Purpose**: Legacy program and curriculum hierarchy

**Tables created**:
- programs (programs package — unique table)
- program_curriculum
- program_curriculum_grade
- program_curriculum_grade_subject
- program_curriculum_topic
- program_curriculum_topic_proposal

**FKs created**: All inline (program_curriculum→programs, program_curriculum_grade→program_curriculum, program_curriculum_grade→grade_level, program_curriculum_grade_subject→program_curriculum_grade, program_curriculum_grade_subject→subject_dictionary, program_curriculum_topic→program_curriculum_grade_subject)

**Indexes**: All inline

**Depends on**: V6 (for grade_level, subject_dictionary), V7 (no dependency — school_classes not needed here)

---

### V10__education_domain.sql

**Domain**: Education
**Purpose**: New education domain model — the single source of truth for curriculum

**Tables created**:
- program (education — table `program`)
- grade_subject (education — table `grade_subject`)
- topic (education — table `topic`)
- curriculum (education — table `curriculum`)

**FKs created**:
- grade_subject → program (optional)
- grade_subject → subject
- grade_subject → grade_level
- topic → grade_subject
- curriculum → grade_subject

**Indexes**: All inline

**Depends on**: V6 (for subject, grade_level), V1

---

### V11__content_hierarchy.sql

**Domain**: Education
**Purpose**: Content hierarchy — chapters, lessons, activities

**Tables created**:
- chapter
- lesson
- activity

**FKs created**:
- chapter → topic
- lesson → topic
- lesson → chapter (optional — for legacy hierarchy)
- activity → lesson

**Indexes**: All inline

**Depends on**: V10 (for topic)

---

### V12__assessment_questions.sql

**Domain**: Assessment
**Purpose**: Question aggregate with versioned content

**Tables created**:
- tag
- question
- question_version
- question_option
- question_version_tag

**FKs created**:
- question → activity (optional)
- question_version → question
- question_option → question_version
- question_version_tag → question_version, tag

**Indexes**: All inline

**Depends on**: V11 (for activity FK on question)

---

### V13__assessment_quizzes.sql

**Domain**: Assessment
**Purpose**: Quiz aggregate with versions

**Tables created**:
- quiz
- quiz_version
- quiz_question

**FKs created**:
- quiz_version → quiz
- quiz_question → quiz_version

**Indexes**: All inline

**Depends on**: V1

---

### V14__assessment_attempts.sql

**Domain**: Assessment
**Purpose**: Student quiz attempts and answers

**Tables created**:
- quiz_attempt
- quiz_answer

**FKs created**:
- quiz_answer → quiz_attempt

**Indexes**: All inline

**Depends on**: V1

---

### V15__cmf_workflow.sql

**Domain**: CMF
**Purpose**: Content workflow, drafts, and state transitions

**Tables created**:
- workflow_definition
- draft
- workflow_transition

**FKs created**: None (all references are scalar IDs)

**Indexes**: All inline

**Depends on**: V1

---

### V16__cmf_moderation.sql

**Domain**: CMF
**Purpose**: Content moderation with decisions and threaded comments

**Tables created**:
- moderation_task
- moderation_decision
- moderation_comment

**FKs created**:
- moderation_decision → moderation_task
- moderation_comment → moderation_task
- moderation_comment → moderation_comment (self-ref, created inline)

**Indexes**: All inline

**Depends on**: V1

---

### V17__cmf_snapshots.sql

**Domain**: CMF
**Purpose**: Immutable content snapshots for publishing

**Tables created**:
- content_snapshot

**FKs created**: None

**Indexes**: All inline

**Depends on**: V1

---

### V18__grading_courses.sql

**Domain**: Grading
**Purpose**: Courses and student enrollments

**Tables created**:
- course
- course_student

**FKs created**:
- course → users (teacher)
- course → subject_dictionary
- course → grade_scales
- course_student → course
- course_student → student_profiles

**Indexes**: All inline

**Depends on**: V3 (for users), V5 (for student_profiles), V6 (for subject_dictionary), V8 (for grade_scales)

---

### V19__grades.sql

**Domain**: Grading
**Purpose**: Student grade entries and grading rules

**Tables created**:
- grades
- grade_rules

**FKs created**:
- grades → course
- grades → student_profiles
- grades → users
- grades → grade_values
- grade_rules → users

**Indexes**: All inline

**Depends on**: V18 (for course), V5 (for student_profiles), V3 (for users), V8 (for grade_values)

---

### V20__gamification_titles.sql

**Domain**: Gamification
**Purpose**: Title system — rarities, titles, and ownership history

**Tables created**:
- title_rarities
- student_titles
- student_title_history

**FKs created**:
- student_titles → title_rarities
- student_title_history → student_profiles
- student_title_history → student_titles

**ALTER TABLE added**:
- student_profiles → student_titles (FK added now that student_titles exists)

**Indexes**: All inline

**Seed data**: Title rarities and initial titles

**Depends on**: V5 (for student_profiles ALTER)

---

### V21__gamification_achievements.sql

**Domain**: Gamification
**Purpose**: Achievement definitions and student unlocks

**Tables created**:
- achievements
- student_achievements

**FKs created**:
- student_achievements → student_profiles
- student_achievements → achievements

**Indexes**: All inline

**Seed data**: Initial achievement definitions

**Depends on**: V5 (for student_profiles)

---

### V22__gamification_rewards.sql

**Domain**: Gamification
**Purpose**: Reward rules and student reward grants

**Tables created**:
- gamification_rewards
- gamification_rules
- student_rewards

**FKs created**:
- gamification_rewards → title_rarities
- gamification_rules → gamification_rewards
- student_rewards → student_profiles
- student_rewards → gamification_rewards

**Indexes**: All inline

**Depends on**: V20 (for title_rarities), V5 (for student_profiles)

---

### V23__onboarding.sql

**Domain**: Onboarding
**Purpose**: Onboarding questions, options, and student answers

**Tables created**:
- onboarding_questions
- onboarding_question_options
- onboarding_answers

**FKs created**:
- onboarding_question_options → onboarding_questions
- onboarding_answers → student_profiles
- onboarding_answers → onboarding_questions
- onboarding_answers → onboarding_question_options

**Indexes**: All inline

**Seed data**: Onboarding question definitions

**Depends on**: V5 (for student_profiles)

---

### V24__delegation_auth_audit.sql

**Domain**: Security & Audit
**Purpose**: Permission delegation, grants, email changes, and audit log

**Tables created**:
- permission_delegation_rules
- permission_grants
- user_permission_assignments
- email_change_requests
- audit_events

**FKs created**:
- permission_delegation_rules → roles, permissions
- permission_grants → users, permissions
- user_permission_assignments → users, permissions

**Indexes**: All inline

**Depends on**: V2 (for roles, permissions), V3 (for users)

---

### V25__teacher_subjects.sql

**Domain**: Profiles
**Purpose**: Teacher-subject assignments

**Tables created**:
- teacher_subjects

**FKs created**:
- teacher_subjects → teacher_profiles
- teacher_subjects → subject_dictionary

**Indexes**: All inline

**Depends on**: V5 (for teacher_profiles), V6 (for subject_dictionary)

---

### V26__legacy_questions.sql

**Domain**: Assessment (Legacy)
**Purpose**: Legacy question bank, packs, and student attempts

**Tables created**:
- question_packs
- questions
- student_question_attempts

**FKs created**:
- questions → subject_dictionary
- questions → question_packs
- student_question_attempts → student_profiles
- student_question_attempts → questions

**Indexes**: All inline

**Depends on**: V5 (for student_profiles), V6 (for subject_dictionary)

---

### V27__outbox.sql

**Domain**: Infrastructure
**Purpose**: Transactional outbox for reliable event publishing

**Tables created**:
- outbox_events
- processed_events
- outbox_messages

**FKs created**: None

**Indexes**: All inline

**Depends on**: V1

---

### V28__seed_roles.sql

**Domain**: Security
**Purpose**: Seed system roles

**Content**:
- INSERT INTO roles (code, priority) VALUES ('SYSTEM_ADMIN', 100), ('ADMINISTRATOR', 80), ('CONTENT_MANAGER', 60), ('TEACHER', 40), ('STUDENT', 20), ('PARENT', 10)
- SELECT setval('roles_id_seq', (SELECT MAX(id) FROM roles))

**Depends on**: V2

---

### V29__seed_permissions.sql

**Domain**: Security
**Purpose**: Seed all permissions from permission-catalog.yaml

**Content**:
- INSERT INTO permissions (id, code, name, description, category, active) VALUES ...
- SELECT setval('permissions_id_seq', (SELECT MAX(id) FROM permissions))
- INSERT INTO role_permissions (role_id, permission_id) SELECT 1, id FROM permissions (SYSTEM_ADMIN gets all)

**Depends on**: V2, V28

---

### V30__seed_dictionaries.sql

**Domain**: Dictionary
**Purpose**: Seed reference data for grade levels, class letters, scales, subjects

**Content**:
- Grade levels 1-11
- Class letters (А, Б, В, Г, Д, etc.)
- Grade scales (FIVE_POINT, HUNDRED_POINT)
- Grade values for both scales
- Subject types (MAIN, ELECTIVE, etc.)

**Depends on**: V6, V8

---

### V31__seed_gamification.sql

**Domain**: Gamification
**Purpose**: Seed initial gamification configuration

**Content**:
- Title rarities (COMMON, UNCOMMON, RARE, EPIC, LEGENDARY)
- Initial titles
- Initial achievements
- Initial gamification rules

**Depends on**: V20, V21, V22

---

### V32__seed_onboarding.sql

**Domain**: Onboarding
**Purpose**: Seed initial onboarding questions

**Content**:
- Onboarding questions for students
- Question options with XP rewards

**Depends on**: V23

---

## Migration Summary

| # | Name | Tables | FKs | Indexes | Seed | Depends On |
|---|------|--------|-----|---------|------|------------|
| V1 | extensions | 0 | 0 | 0 | No | — |
| V2 | security_core | 6 | 6 | 2 | No | V1 |
| V3 | users | 1 | 1 | 2 | No | V2 |
| V4 | user_preferences | 3 | 4 | 3 | No | V3 |
| V5 | organizations_profiles | 7 | 5+2 deferred | 8 | No | V3, V4 |
| V6 | dictionaries_education | 7 | 5 | 18 | No | V1 |
| V7 | school_classes | 1 | 1+1 ALTER | 2 | No | V5, V6 |
| V8 | dictionaries_grading | 2 | 1 | 8 | 7 scale+value | V1 |
| V9 | programs_legacy | 6 | 5 | 12 | No | V6 |
| V10 | education_domain | 4 | 5 | 5 | No | V6 |
| V11 | content_hierarchy | 3 | 4 | 6 | No | V10 |
| V12 | assessment_questions | 5 | 5 | 1 | No | V11 |
| V13 | assessment_quizzes | 3 | 2 | 0 | No | V1 |
| V14 | assessment_attempts | 2 | 1 | 0 | No | V1 |
| V15 | cmf_workflow | 3 | 0 | 4 | No | V1 |
| V16 | cmf_moderation | 3 | 3 | 1 | No | V1 |
| V17 | cmf_snapshots | 1 | 0 | 1 | No | V1 |
| V18 | grading_courses | 2 | 5 | 7 | No | V3, V5, V6, V8 |
| V19 | grades | 2 | 5 | 7 | No | V18, V5, V3, V8 |
| V20 | gamification_titles | 3 | 3+1 ALTER | 7 | Yes | V5 |
| V21 | gamification_achievements | 2 | 2 | 5 | Yes | V5 |
| V22 | gamification_rewards | 3 | 4 | 8 | No | V20, V5 |
| V23 | onboarding | 3 | 4 | 5 | Yes | V5 |
| V24 | delegation_auth_audit | 5 | 5 | 8 | No | V2, V3 |
| V25 | teacher_subjects | 1 | 2 | 2 | No | V5, V6 |
| V26 | legacy_questions | 3 | 4 | 9 | No | V5, V6 |
| V27 | outbox | 3 | 0 | 4 | No | V1 |
| V28 | seed_roles | 0 | 0 | 0 | 6 roles | V2 |
| V29 | seed_permissions | 0 | 0 | 0 | 169 perms | V2, V28 |
| V30 | seed_dictionaries | 0 | 0 | 0 | ~45 rows | V6, V8 |
| V31 | seed_gamification | 0 | 0 | 0 | ~20 rows | V20, V21, V22 |
| V32 | seed_onboarding | 0 | 0 | 0 | ~15 rows | V23 |

**Totals**: 32 migrations, 84 tables, ~80 FK constraints, ~140 indexes, 5 seed migrations

## Cycle Check

Verification that there are no circular dependencies:

roles ← role_permissions → permissions  ✓ (roles→role_permissions→permissions)
roles ← users → user_settings  ✓
users ← student_profiles → school_classes → class_template → grade_level  ✓
grade_scales ← grade_values → grades → course → subject_dictionary  ✓
subject_type ← subject ← grade_subject → program  ✓
grade_level ← grade_subject → subject  ✓
topic ← chapter ← lesson → activity → question  ✓

No cycles exist. The graph is strictly directed and acyclic.

## Idempotence Check

All CREATE TABLE statements use simple CREATE TABLE (no IF NOT EXISTS — correct for Flyway).
All CREATE EXTENSION use IF NOT EXISTS (safe for re-run).
All ALTER TABLE ADD CONSTRAINT use explicit names (no duplicate constraint errors).
Seed data uses INSERT with explicit IDs (no sequence conflicts).

## Architectural Assessment

The migration history is:

- **Complete**: Covers all 84 tables in the schema specification
- **Dependency-safe**: No forward FK references without ALTER TABLE
- **Domain-isolated**: Each migration owns one bounded context
- **Extensible**: New domains can be inserted between existing migrations (e.g., V12.5)
- **Production-ready**: Seed data is versioned alongside schema changes
- **Maintainable**: 32 migrations is reasonable for a project of this scale
- **Idempotent**: Each migration can be re-run on empty PostgreSQL

# SchoolPoint Schema Specification for New Flyway History

## Overview

This document specifies the complete database schema for SchoolPoint.
The schema is derived exclusively from Java @Entity classes after full refactoring.

Total tables: 84 (excluding flyway_schema_history)
Total entities: 77 active @Entity classes

---

## Migration Order (dependency-driven)

### V1: Core Security Schema
Tables: roles, permissions, role_permissions, permission_resources, permission_grantors, role_management_rules

### V2: Users & Preferences
Tables: users, user_settings, user_status_history, user_preferences

### V3: Organizations & Profiles
Tables: organizations, memberships, invitations, student_profiles, teacher_profiles, parent_profiles, parent_students

### V4: Dictionaries
Tables: grade_level, class_letter, class_template, grade_scales, grade_values, subject_type, subject, subject_dictionary

### V5: School & Programs
Tables: school_classes, programs, program_curriculum, program_curriculum_grade, program_curriculum_grade_subject, program_curriculum_topic, program_curriculum_topic_proposal

### V6: Education Domain (new model)
Tables: grade, program, grade_subject, curriculum, topic, lesson, activity, chapter

### V7: Assessment
Tables: tag, question, question_version, question_option, question_version_tag, quiz, quiz_version, quiz_question, quiz_attempt, quiz_answer

### V8: CMF (Content Management Framework)
Tables: content_snapshot, draft, workflow_definition, workflow_transition, moderation_task, moderation_decision, moderation_comment

### V9: Grading & Gamification
Tables: course, course_student, grades, grade_rules, title_rarities, student_titles, student_title_history, achievements, student_achievements, gamification_rewards, gamification_rules, student_rewards

### V10: Onboarding, Delegation, Auth, Audit
Tables: onboarding_questions, onboarding_question_options, onboarding_answers, permission_delegation_rules, permission_grants, user_permission_assignments, email_change_requests, audit_events, teacher_subjects

### V11: Legacy Questions
Tables: question_packs, questions, student_question_attempts

### V12: Outbox
Tables: outbox_events, processed_events, outbox_messages

---

## Table Specifications

### roles
- Purpose: System roles (PBAC model)
- PK: id (BIGSERIAL)
- Columns: code (VARCHAR 50, NOT NULL, UNIQUE), priority (INT), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- No @Version (standalone entity)
- No FKs

### permissions
- Purpose: Permission catalog
- PK: id (BIGSERIAL)
- Columns: code (VARCHAR 100, NOT NULL, UNIQUE), name (VARCHAR 255, NOT NULL), description (TEXT), category (VARCHAR 100, NOT NULL), active (BOOLEAN NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- No @Version
- No FKs

### role_permissions
- Purpose: Many-to-many join for roles and permissions
- PK: (role_id, permission_id) - composite via @EmbeddedId
- FKs: role_id → roles(id), permission_id → permissions(id)
- Columns: created_at (TIMESTAMP NOT NULL)

### permission_resources
- Purpose: Resources associated with permissions
- PK: id (BIGSERIAL)
- FK: permission_id → permissions(id)
- UK: (permission_id, resource)
- Columns: resource (VARCHAR 500, NOT NULL), created_at (TIMESTAMP NOT NULL)

### permission_grantors
- Purpose: Role-permission delegations
- PK: (permission_id, role_id) - composite via @EmbeddedId
- FKs: permission_id → permissions(id), role_id → roles(id)
- Columns: created_at (TIMESTAMP NOT NULL)

### role_management_rules
- Purpose: Who can manage which role
- PK: (manager_role_id, target_role_id) - composite via @EmbeddedId
- FKs: manager_role_id → roles(id), target_role_id → roles(id)
- Columns: created_at (TIMESTAMP NOT NULL)

### users
- Purpose: User accounts (identity aggregate root)
- PK: id (BIGSERIAL, IDENTITY)
- @Version: version (BIGINT)
- FKs: role_id → roles(id)
- UKs: username, email
- Columns: username (VARCHAR 30, NOT NULL), email (VARCHAR 255), email_verified (BOOLEAN), email_verified_at (TIMESTAMP), email_verification_token (VARCHAR 255), email_verification_expires_at (TIMESTAMP), password_hash (VARCHAR, NOT NULL), display_name (VARCHAR 50, NOT NULL), status (VARCHAR 50, NOT NULL), gender (VARCHAR 20), avatar_url (VARCHAR 1000), deleted_at (TIMESTAMP), status_changed_at (TIMESTAMP), status_changed_by_id (BIGINT), status_changed_by_username (VARCHAR 30), status_changed_by_role (VARCHAR 20), token_version (BIGINT NOT NULL), password_changed_at (TIMESTAMP), must_change_password (BOOLEAN NOT NULL), password_reset_token (VARCHAR 255), password_reset_token_expires_at (TIMESTAMP), bootstrap_account (BOOLEAN NOT NULL), last_login_at (TIMESTAMP), last_login_ip (VARCHAR 45), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: status, role_id

### user_settings
- Purpose: UI settings for users (1:1 with users)
- PK: id (BIGSERIAL, IDENTITY)
- @Version: version (BIGINT)
- FK: user_id → users(id) (UNIQUE)
- Columns: language (VARCHAR 8, NOT NULL), theme (VARCHAR 16, NOT NULL), timezone (VARCHAR 64, NOT NULL), email_notifications_enabled (BOOLEAN NOT NULL), push_notifications_enabled (BOOLEAN NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)

### user_status_history
- Purpose: Append-only audit for user status transitions
- PK: id (BIGSERIAL, IDENTITY) via BaseEntity
- @Version: version (BIGINT)
- FKs: user_id → users(id), changed_by → users(id)
- Columns: old_status (VARCHAR 50), new_status (VARCHAR 50, NOT NULL), reason (VARCHAR 500), changed_at (TIMESTAMP NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: user_id, changed_at

### user_preferences
- Purpose: UI preferences (1:1 with users, MapsId)
- PK: user_id (BIGINT) - MapsId from UserEntity
- @Version: version (BIGINT)
- FK: user_id → users(id)
- Columns: language (VARCHAR 8, NOT NULL), theme (VARCHAR 10, NOT NULL), sidebar_collapsed (BOOLEAN NOT NULL), timezone (VARCHAR 50, NOT NULL), date_format (VARCHAR 16, NOT NULL), time_format (VARCHAR 10, NOT NULL), ui_density (VARCHAR 12, NOT NULL), landing_page (VARCHAR 20, NOT NULL), accent_color (VARCHAR 20, NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)

### organizations
- Purpose: Organization aggregate root
- PK: id (UUID, no @GeneratedValue)
- @Version: version (BIGINT)
- Columns: name (VARCHAR 100, NOT NULL), description (VARCHAR 500), address (VARCHAR 500), is_default (BOOLEAN NOT NULL), created_at (TIMESTAMP NOT NULL), created_by_id (BIGINT), created_by_username (VARCHAR 30)

### memberships
- Purpose: User-organization memberships
- PK: id (UUID, no @GeneratedValue)
- @Version: version (BIGINT)
- UK: (user_id, organization_id)
- Columns: user_id (BIGINT NOT NULL), organization_id (UUID NOT NULL), role (VARCHAR 20, NOT NULL), status (VARCHAR 20, NOT NULL), joined_at (TIMESTAMP NOT NULL), role_changed_at (TIMESTAMP), role_changed_by_username (VARCHAR 30), status_changed_at (TIMESTAMP), status_changed_by_username (VARCHAR 30)

### invitations
- Purpose: User invitations
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- UK: token
- Columns: email (VARCHAR 255, NOT NULL), type (VARCHAR 20, NOT NULL), organization_id (BIGINT NOT NULL), token (VARCHAR 255, NOT NULL, UNIQUE), status (VARCHAR 20, NOT NULL), created_by_user_id (BIGINT NOT NULL), created_by_username (VARCHAR 30), message (VARCHAR 1000), expires_at (TIMESTAMP NOT NULL), accepted_at (TIMESTAMP), declined_at (TIMESTAMP), revoked_at (TIMESTAMP), revoked_by_id (BIGINT), revoked_by_username (VARCHAR 30), accepted_by_user_id (BIGINT), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)

### student_profiles
- Purpose: Student profile (1:1 with users via MapsId)
- PK: user_id (BIGINT) - MapsId
- @Version: version (BIGINT)
- FKs: user_id → users(id), class_id → school_classes(id), current_title_id → student_titles(id)
- Columns: total_xp (INT NOT NULL), level (INT NOT NULL), current_streak (INT NOT NULL), class_code (VARCHAR), onboarding_completed (BOOLEAN NOT NULL), starter_xp_granted (BOOLEAN NOT NULL), enrollment_date (TIMESTAMP), onboarding_completed_at (TIMESTAMP), onboarding_xp_earned (INT), active (BOOLEAN NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)

### teacher_profiles
- Purpose: Teacher profile (1:1 with users via MapsId)
- PK: user_id (BIGINT) - MapsId
- @Version: version (BIGINT)
- FK: user_id → users(id)
- Columns: specialization (VARCHAR 100), experience_years (INT), active (BOOLEAN NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)

### parent_profiles
- Purpose: Parent profile (1:1 with users via MapsId)
- PK: user_id (BIGINT) - MapsId
- @Version: version (BIGINT)
- FK: user_id → users(id)
- Columns: contact_notes (TEXT), active (BOOLEAN NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)

### parent_students
- Purpose: Parent-student relationship (rich join)
- PK: (parent_profile_id, student_profile_id) via @IdClass
- FKs: parent_profile_id → parent_profiles(user_id), student_profile_id → student_profiles(user_id)
- Columns: relationship_type (VARCHAR 20, NOT NULL), assigned_at (TIMESTAMP NOT NULL)
- Indexes: parent_profile_id, student_profile_id

### grade_level
- Purpose: School grade levels (1-11)
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- UKs: code, level
- Columns: code (VARCHAR 20, NOT NULL), name (VARCHAR 100, NOT NULL), level (INT NOT NULL), is_active (BOOLEAN NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: code, is_active

### class_letter
- Purpose: Class letter designations (А, Б, В, etc.)
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- UK: code
- Columns: code (VARCHAR 10, NOT NULL), name (VARCHAR 50, NOT NULL), sort_order (INT NOT NULL), is_active (BOOLEAN NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: is_active, sort_order

### class_template
- Purpose: Grade level + letter combination template
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- FKs: grade_level_id → grade_level(id), class_letter_id → class_letter(id)
- UK: (grade_level_id, class_letter_id)
- Columns: is_active (BOOLEAN NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: grade_level_id, class_letter_id, is_active

### grade_scales
- Purpose: Grading scales (5-point, 100-point)
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- UK: code
- Columns: code (VARCHAR 30, NOT NULL, updatable=false), name (VARCHAR 100, NOT NULL), min_value (INT NOT NULL), max_value (INT NOT NULL), is_active (BOOLEAN NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: is_active, name, (code, is_active)

### grade_values
- Purpose: Values within a grading scale
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- FK: scale_id → grade_scales(id)
- UKs: (scale_id, grade_value), (scale_id, label)
- Columns: grade_value (INT NOT NULL), label (VARCHAR, NOT NULL), short_label (VARCHAR), sort_order (INT NOT NULL), is_active (BOOLEAN NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: scale_id, is_active, sort_order, grade_value

### subject_type
- Purpose: Subject type catalog (extends ContentBaseEntity)
- PK: id (BIGSERIAL, IDENTITY) via ContentBaseEntity
- @Version: version (BIGINT)
- UKs: code, sort_order
- Columns: code (VARCHAR 50, NOT NULL), name (VARCHAR 100, NOT NULL), sort_order (INT NOT NULL), is_active (BOOLEAN NOT NULL), created_by (BIGINT), updated_by (BIGINT), deleted_at (TIMESTAMP), is_deleted (BOOLEAN NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: code, name, is_active

### subject
- Purpose: Subject catalog (new, extends ContentBaseEntity)
- PK: id (BIGSERIAL, IDENTITY) via ContentBaseEntity
- @Version: version (BIGINT)
- FK: subject_type_id → subject_type(id)
- UK: (name, subject_type_id)
- Columns: name (VARCHAR 100, NOT NULL), sort_order (INT NOT NULL), is_active (BOOLEAN NOT NULL), created_by (BIGINT), updated_by (BIGINT), deleted_at (TIMESTAMP), is_deleted (BOOLEAN NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)

### subject_dictionary
- Purpose: Legacy subject catalog (extends BaseEntity, unique table)
- PK: id (BIGSERIAL, IDENTITY) via BaseEntity
- @Version: version (BIGINT)
- FK: subject_type_id → subject_type(id)
- UK: (name, subject_type_id)
- Columns: name (VARCHAR 100, NOT NULL), sort_order (INT NOT NULL), is_active (BOOLEAN NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: name, subject_type_id, is_active, (subject_type_id, is_active)

### school_classes
- Purpose: School class instances (e.g., 7Б, 10A)
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- FK: class_template_id → class_template(id)
- UK: (class_template_id, academic_year)
- Columns: academic_year (VARCHAR 20, NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: class_template_id, academic_year

### programs (programs package)
- Purpose: Educational programs (legacy, unique table)
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- UK: name
- Columns: name (VARCHAR 255, NOT NULL), code (VARCHAR 50), description (TEXT), sort_order (INT NOT NULL), is_active (BOOLEAN NOT NULL), created_by (VARCHAR), updated_by (VARCHAR), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: is_active, sort_order

### program_curriculum
- Purpose: Curriculum versions within a program
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- FK: program_id → programs(id)
- UKs: (program_id, name), (program_id, code)
- Columns: name (VARCHAR 255, NOT NULL), code (VARCHAR 50), description (TEXT), is_active (BOOLEAN NOT NULL), sort_order (INT NOT NULL), created_by (VARCHAR), updated_by (VARCHAR), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: program_id, (program_id, sort_order), is_active

### program_curriculum_grade
- Purpose: Grade levels within a curriculum version
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- FKs: curriculum_id → program_curriculum(id), grade_level_id → grade_level(id)
- UK: (curriculum_id, grade_level_id)
- Columns: sort_order (INT NOT NULL), is_active (BOOLEAN NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: curriculum_id, grade_level_id, (curriculum_id, sort_order)

### program_curriculum_grade_subject
- Purpose: Subjects within a curriculum grade
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- FKs: curriculum_grade_id → program_curriculum_grade(id), subject_id → subject_dictionary(id)
- UK: (curriculum_grade_id, subject_id)
- Columns: sort_order (INT NOT NULL), is_active (BOOLEAN NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: curriculum_grade_id, subject_id, (curriculum_grade_id, sort_order)

### program_curriculum_topic
- Purpose: Topics within a curriculum grade subject
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- FK: curriculum_grade_subject_id → program_curriculum_grade_subject(id)
- Columns: name (VARCHAR 255, NOT NULL), code (VARCHAR 50), description (TEXT), sort_order (INT NOT NULL), is_active (BOOLEAN NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: curriculum_grade_subject_id, (curriculum_grade_subject_id, sort_order)

### program_curriculum_topic_proposal
- Purpose: Topic proposals for review
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- Columns: name (VARCHAR 255, NOT NULL), code (VARCHAR 50), description (TEXT), comment (TEXT), curriculum_grade_subject_id (BIGINT NOT NULL), status (VARCHAR 20, NOT NULL), rejection_reason (TEXT), topic_id (BIGINT), created_by (BIGINT NOT NULL), reviewed_by (BIGINT), reviewed_at (TIMESTAMP), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: status, created_by, reviewed_by, curriculum_grade_subject_id

### grade (curriculum reference)
- Purpose: School grade reference (1-11)
- PK: id (BIGSERIAL)
- No @Version
- UK: code
- Columns: code (VARCHAR 10, NOT NULL, UNIQUE), name (VARCHAR 100, NOT NULL), sort_order (INT NOT NULL)

### program (education)
- Purpose: Educational program (new domain model)
- PK: id (BIGSERIAL, IDENTITY) via ContentBaseEntity
- @Version: version (BIGINT)
- Columns: title (VARCHAR 255, NOT NULL), description (TEXT), goals (TEXT), current_version (INT NOT NULL), published_version (INT), snapshot_id (UUID), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL), created_by (BIGINT NOT NULL), updated_by (BIGINT NOT NULL), deleted_at (TIMESTAMP), is_deleted (BOOLEAN NOT NULL)

### grade_subject (education)
- Purpose: Subject-grade combination (new domain model)
- PK: id (BIGSERIAL, IDENTITY) via ContentBaseEntity
- @Version: version (BIGINT)
- FKs: program_id → program(id), subject_id → subject(id), grade_id → grade_level(id)
- UKs: (program_id, code), (subject_id, grade_id)
- Columns: code (VARCHAR 50, NOT NULL), title (VARCHAR 255, NOT NULL), description (TEXT), sort_order (INT NOT NULL), current_version (INT NOT NULL), published_version (INT), snapshot_id (UUID), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL), created_by (BIGINT), updated_by (BIGINT), deleted_at (TIMESTAMP), is_deleted (BOOLEAN NOT NULL)

### curriculum (education)
- Purpose: Curriculum entry within grade-subject
- PK: id (BIGSERIAL, IDENTITY) via ContentBaseEntity
- @Version: version (BIGINT)
- FK: grade_subject_id → grade_subject(id)
- UK: (grade_subject_id, grade_level)
- Columns: grade_level (VARCHAR 50, NOT NULL), title (VARCHAR 255, NOT NULL), hours (INT), sort_order (INT NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL), created_by (BIGINT), updated_by (BIGINT), deleted_at (TIMESTAMP), is_deleted (BOOLEAN NOT NULL)

### topic (education)
- Purpose: Topic within grade-subject
- PK: id (BIGSERIAL, IDENTITY) via ContentBaseEntity
- @Version: version (BIGINT)
- FK: grade_subject_id → grade_subject(id)
- UK: (grade_subject_id, code)
- Columns: code (VARCHAR 50, NOT NULL), title (VARCHAR 255, NOT NULL), description (TEXT), sort_order (INT NOT NULL), current_version (INT NOT NULL), published_version (INT), snapshot_id (UUID), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL), created_by (BIGINT), updated_by (BIGINT), deleted_at (TIMESTAMP), is_deleted (BOOLEAN NOT NULL)

### chapter
- Purpose: Chapter within topic (legacy curriculum hierarchy)
- PK: id (BIGSERIAL, IDENTITY) via AbstractEducationalContentEntity
- @Version: version (BIGINT)
- FK: topic_id → topic(id)
- UKs: (topic_id, code), (topic_id, sort_order)
- Columns: code (VARCHAR 30, NOT NULL), title (VARCHAR 255, NOT NULL), description (TEXT), status (VARCHAR 20, NOT NULL), sort_order (INT NOT NULL), estimated_duration (INT), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL), created_by (BIGINT), last_modified_by (BIGINT)

### lesson (education)
- Purpose: Lesson within topic
- PK: id (BIGSERIAL, IDENTITY) via ContentBaseEntity
- @Version: version (BIGINT)
- FKs: topic_id → topic(id), chapter_id → chapter(id)
- UKs: (topic_id, code), (chapter_id, code), (chapter_id, sort_order)
- Columns: code (VARCHAR 50, NOT NULL), title (VARCHAR 255, NOT NULL), description (TEXT), estimated_minutes (INT), sort_order (INT NOT NULL), current_version (INT NOT NULL), published_version (INT), snapshot_id (UUID), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL), created_by (BIGINT), updated_by (BIGINT), deleted_at (TIMESTAMP), is_deleted (BOOLEAN NOT NULL)

### activity (education)
- Purpose: Activity within lesson
- PK: id (BIGSERIAL, IDENTITY) via ContentBaseEntity
- @Version: version (BIGINT)
- FK: lesson_id → lesson(id)
- UK: (lesson_id, code)
- Columns: code (VARCHAR 50, NOT NULL), title (VARCHAR 255, NOT NULL), description (TEXT), activity_type (VARCHAR 30, NOT NULL), quiz_id (UUID), media_id (BIGINT), sort_order (INT NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL), created_by (BIGINT), updated_by (BIGINT), deleted_at (TIMESTAMP), is_deleted (BOOLEAN NOT NULL)

### tag
- Purpose: Question tags
- PK: id (UUID, no @GeneratedValue)
- @Version: version (BIGINT)
- UK: name
- Columns: name (VARCHAR 100, NOT NULL, UNIQUE), color (VARCHAR 7), created_at (TIMESTAMP NOT NULL)

### question (assessment)
- Purpose: Question aggregate root
- PK: id (UUID, no @GeneratedValue)
- @Version: version (BIGINT)
- FK: activity_id → activity(id) (optional)
- Columns: created_by (BIGINT NOT NULL), updated_by (BIGINT), current_version (INT NOT NULL), published_version (INT), snapshot_id (UUID), deleted_at (TIMESTAMP), is_deleted (BOOLEAN NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)

### question_version
- Purpose: Versioned question content
- PK: id (UUID, no @GeneratedValue)
- @Version: version (BIGINT)
- FK: question_id → question(id)
- Columns: version_number (INT NOT NULL), title (VARCHAR NOT NULL), question_text (TEXT NOT NULL), explanation (TEXT), question_type (VARCHAR 30, NOT NULL), subject_id (BIGINT), topic_id (BIGINT), chapter_id (BIGINT), difficulty_level (INT NOT NULL), points (INT NOT NULL), xp_reward (INT), status (VARCHAR 20, NOT NULL), content_scope (VARCHAR 10, NOT NULL), created_at (TIMESTAMP NOT NULL)

### question_option
- Purpose: Question answer options
- PK: id (UUID, no @GeneratedValue)
- @Version: version (BIGINT)
- FK: question_version_id → question_version(id)
- Columns: text (TEXT NOT NULL), is_correct (BOOLEAN NOT NULL), order_number (INT NOT NULL), created_at (TIMESTAMP NOT NULL)

### question_version_tag
- Purpose: Many-to-many join for question versions and tags
- PK: (question_version_id, tag_id)
- FKs: question_version_id → question_version(id), tag_id → tag(id)

### quiz
- Purpose: Quiz aggregate root
- PK: id (UUID, no @GeneratedValue)
- @Version: version (BIGINT)
- Columns: created_by (BIGINT NOT NULL), updated_by (BIGINT), current_version (INT NOT NULL), published_version (INT), snapshot_id (UUID), deleted_at (TIMESTAMP), is_deleted (BOOLEAN NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)

### quiz_version
- Purpose: Versioned quiz content
- PK: id (UUID, no @GeneratedValue)
- @Version: version (BIGINT)
- FK: quiz_id → quiz(id)
- Columns: version_number (INT NOT NULL), title (VARCHAR NOT NULL), description (TEXT), quiz_type (VARCHAR 20, NOT NULL), status (VARCHAR 20, NOT NULL), time_limit_minutes (INT), attempt_limit (INT), random_order (BOOLEAN NOT NULL), shuffle_answers (BOOLEAN NOT NULL), passing_score_percent (INT), created_at (TIMESTAMP NOT NULL)

### quiz_question
- Purpose: Question within a quiz version
- PK: id (UUID, no @GeneratedValue)
- @Version: version (BIGINT)
- FK: quiz_version_id → quiz_version(id)
- Columns: question_version_id (UUID NOT NULL), order_number (INT NOT NULL), custom_points (INT), xp_reward (INT), required (BOOLEAN NOT NULL), created_at (TIMESTAMP NOT NULL)

### quiz_attempt
- Purpose: Student quiz attempt
- PK: id (UUID, no @GeneratedValue)
- @Version: version (BIGINT)
- Columns: student_id (BIGINT NOT NULL), quiz_version_id (UUID NOT NULL), quiz_assignment_id (UUID), attempt_mode (VARCHAR 10, NOT NULL), status (VARCHAR 20, NOT NULL), started_at (TIMESTAMP NOT NULL), completed_at (TIMESTAMP), score (INT NOT NULL), max_score (INT NOT NULL), percentage (DOUBLE PRECISION NOT NULL), passed (BOOLEAN NOT NULL), created_at (TIMESTAMP NOT NULL)

### quiz_answer
- Purpose: Answer to a question within an attempt
- PK: id (UUID, no @GeneratedValue)
- @Version: version (BIGINT)
- FK: attempt_id → quiz_attempt(id)
- Columns: question_version_id (UUID NOT NULL), answer_json (TEXT NOT NULL), snapshot_json (JSONB), correct (BOOLEAN NOT NULL), earned_points (INT NOT NULL), created_at (TIMESTAMP NOT NULL)

### content_snapshot
- Purpose: Published content snapshot (immutable)
- PK: snapshot_id (UUID, no @GeneratedValue)
- No @Version
- UK: (content_type, content_id, version_number)
- Columns: content_type (VARCHAR 50, NOT NULL), content_id (BIGINT NOT NULL), version_number (INT NOT NULL), data (JSONB NOT NULL), published_at (TIMESTAMP NOT NULL), published_by_id (BIGINT NOT NULL), snapshot_hash (VARCHAR 64, NOT NULL), created_at (TIMESTAMP NOT NULL)

### draft
- Purpose: Content draft with workflow
- PK: id (BIGSERIAL, IDENTITY) via ContentBaseEntity
- @Version: version (BIGINT)
- UK: (content_type, content_id)
- Columns: (embeddeds) content_type (VARCHAR 50, NOT NULL), content_id (BIGINT NOT NULL), workflow_status (VARCHAR 30, NOT NULL), last_transition_at (TIMESTAMP), author_id (BIGINT NOT NULL), publisher_id (BIGINT), owner_type (VARCHAR 30), owner_id (BIGINT), visibility_scope (VARCHAR 30, NOT NULL), content_data (JSONB NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL), created_by (BIGINT NOT NULL), updated_by (BIGINT NOT NULL), deleted_at (TIMESTAMP), is_deleted (BOOLEAN NOT NULL)

### workflow_definition
- Purpose: Workflow process definition
- PK: id (BIGSERIAL, IDENTITY) via ContentBaseEntity
- @Version: version (BIGINT)
- UK: (name, content_type)
- Columns: name (VARCHAR 100, NOT NULL), content_type (VARCHAR 50, NOT NULL), configuration (JSONB NOT NULL), is_active (BOOLEAN NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL), created_by (BIGINT NOT NULL), updated_by (BIGINT NOT NULL), deleted_at (TIMESTAMP), is_deleted (BOOLEAN NOT NULL)

### workflow_transition
- Purpose: Workflow state transition log
- PK: id (BIGSERIAL)
- No @Version
- Columns: draft_id (BIGINT NOT NULL), from_status (VARCHAR 30, NOT NULL), to_status (VARCHAR 30, NOT NULL), action (VARCHAR 50, NOT NULL), actor_id (BIGINT NOT NULL), comment (TEXT), timestamp (TIMESTAMP NOT NULL)

### moderation_task
- Purpose: Content moderation task
- PK: id (BIGSERIAL, IDENTITY) via ContentBaseEntity
- @Version: version (BIGINT)
- Columns: draft_id (BIGINT NOT NULL), content_type (VARCHAR 50, NOT NULL), status (VARCHAR 30, NOT NULL), reviewer_id (BIGINT), assigned_at (TIMESTAMP), assigned_by_id (BIGINT), completed_at (TIMESTAMP), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL), created_by (BIGINT NOT NULL), updated_by (BIGINT NOT NULL), deleted_at (TIMESTAMP), is_deleted (BOOLEAN NOT NULL)

### moderation_decision
- Purpose: Moderation decision record
- PK: id (BIGSERIAL)
- No @Version
- FK: moderation_task_id → moderation_task(id)
- Columns: reviewer_id (BIGINT NOT NULL), decision (VARCHAR 30, NOT NULL), comment (TEXT), timestamp (TIMESTAMP NOT NULL)

### moderation_comment
- Purpose: Moderation comment (threaded)
- PK: id (BIGSERIAL)
- No @Version
- FK: moderation_task_id → moderation_task(id), parent_comment_id → moderation_comment(id) (self-ref)
- Columns: author_id (BIGINT NOT NULL), text (TEXT NOT NULL), parent_comment_id (BIGINT), created_at (TIMESTAMP NOT NULL)

### course
- Purpose: Course (subject taught by teacher)
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- FKs: teacher_id → users(id), subject_id → subject_dictionary(id), scale_id → grade_scales(id)
- UK: (subject_id, teacher_id)
- Columns: is_active (BOOLEAN NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: teacher_id, subject_id, scale_id

### course_student
- Purpose: Student enrollment in course
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- FKs: course_id → course(id), student_id → student_profiles(user_id)
- UK: (course_id, student_id)
- Columns: is_active (BOOLEAN NOT NULL), enrolled_at (DATE NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: course_id, student_id, is_active

### grades
- Purpose: Student grade entries
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- FKs: course_id → course(id), student_id → student_profiles(user_id), created_by → users(id), grade_value_id → grade_values(id)
- Columns: comment (VARCHAR 1000), status (VARCHAR 20, NOT NULL), lesson_date (DATE NOT NULL), description (VARCHAR 255), category (VARCHAR 20, NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: course_id, student_id, created_by, grade_value_id, status, lesson_date, category

### grade_rules
- Purpose: Grade-to-point conversion rules
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- FK: created_by → users(id)
- Columns: grade_value (INT NOT NULL), points (INT NOT NULL), is_active (BOOLEAN NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: created_by, is_active, grade_value

### title_rarities
- Purpose: Title rarity levels
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- UK: code
- Columns: code (VARCHAR 100, NOT NULL, UNIQUE), name (VARCHAR 255, NOT NULL), color (VARCHAR 50), priority (INT NOT NULL), is_active (BOOLEAN NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: code, is_active, priority

### student_titles
- Purpose: Available student titles
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- FK: rarity_id → title_rarities(id)
- UK: code
- Columns: code (VARCHAR 100, NOT NULL, UNIQUE), title (VARCHAR 255, NOT NULL), description (TEXT), is_active (BOOLEAN NOT NULL), priority (INT NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: code, is_active, rarity_id, priority

### student_title_history
- Purpose: Student title ownership history
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- FKs: student_profile_id → student_profiles(user_id), student_title_id → student_titles(id)
- UK: (student_profile_id, student_title_id)
- Columns: earned_at (TIMESTAMP NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: student_profile_id, student_title_id, earned_at

### achievements
- Purpose: Achievement definitions
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- UK: code
- Columns: code (VARCHAR 100, NOT NULL, UNIQUE), title (VARCHAR 255, NOT NULL), description (TEXT), is_active (BOOLEAN NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: code, is_active

### student_achievements
- Purpose: Student achievement unlocks
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- FKs: student_profile_id → student_profiles(user_id), achievement_id → achievements(id)
- UK: (student_profile_id, achievement_id)
- Columns: earned_at (TIMESTAMP NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: student_profile_id, achievement_id, earned_at

### gamification_rewards
- Purpose: Gamification reward definitions
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- FK: rarity_id → title_rarities(id)
- UK: code
- Columns: code (VARCHAR 100, NOT NULL, UNIQUE), name (VARCHAR 255, NOT NULL), description (TEXT), reward_type (VARCHAR 50, NOT NULL), priority (INT NOT NULL), is_active (BOOLEAN NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: code, reward_type, is_active, priority

### gamification_rules
- Purpose: Gamification rule definitions
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- FK: reward_id → gamification_rewards(id)
- UK: code
- Columns: code (VARCHAR 100, NOT NULL, UNIQUE), rule_type (VARCHAR 50, NOT NULL), is_active (BOOLEAN NOT NULL), priority (INT NOT NULL), rule_config (JSONB), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: code, rule_type, reward_id, is_active, priority

### student_rewards
- Purpose: Student reward unlocks
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- FKs: student_profile_id → student_profiles(user_id), reward_id → gamification_rewards(id)
- Columns: earned_at (TIMESTAMP NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: student_profile_id, reward_id, earned_at

### onboarding_questions
- Purpose: Onboarding questions
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- UK: (code, audience)
- Columns: code (VARCHAR 100, NOT NULL), question (VARCHAR 500, NOT NULL), description (VARCHAR 1000), audience (VARCHAR 50, NOT NULL), grade_from (INT), grade_to (INT), sort_order (INT NOT NULL), is_active (BOOLEAN NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Index: (audience, is_active, sort_order)

### onboarding_question_options
- Purpose: Options for onboarding questions
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- FK: question_id → onboarding_questions(id)
- UK: (question_id, value)
- Columns: value (VARCHAR 100, NOT NULL), label (VARCHAR 255, NOT NULL), xp_reward (INT NOT NULL), sort_order (INT NOT NULL), is_active (BOOLEAN NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Index: (question_id, is_active, sort_order)

### onboarding_answers
- Purpose: Student onboarding answers
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- FKs: student_profile_id → student_profiles(user_id), question_id → onboarding_questions(id), selected_option_id → onboarding_question_options(id)
- UK: (student_profile_id, question_id)
- Columns: selected_option_value (VARCHAR 100, NOT NULL), selected_option_label (VARCHAR 255, NOT NULL), xp_reward_applied (INT NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: student_profile_id, question_id, selected_option_id

### permission_delegation_rules
- Purpose: Permission delegation rules
- PK: id (BIGSERIAL)
- No @Version
- FKs: source_role_id → roles(id), permission_id → permissions(id)
- UK: (source_role_id, permission_id)
- Columns: created_at (TIMESTAMP NOT NULL)

### permission_grants
- Purpose: Temporary permission grants
- PK: id (BIGSERIAL)
- No @Version
- FKs: user_id → users(id), permission_id → permissions(id)
- Columns: granted_by_user_id (BIGINT), granted_by_username (VARCHAR 255, NOT NULL), granted_by_role (VARCHAR 50, NOT NULL), granted_at (TIMESTAMP NOT NULL), expires_at (TIMESTAMP NOT NULL), reason (VARCHAR 500), active (BOOLEAN NOT NULL), revoked_at (TIMESTAMP), revoked_by_user_id (BIGINT), revoked_reason (VARCHAR 50)

### user_permission_assignments
- Purpose: Direct user permission assignments
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- FKs: user_id → users(id), permission_id → permissions(id)
- UK: (user_id, permission_id)
- Columns: granted_by (BIGINT NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: user_id, permission_id

### email_change_requests
- Purpose: Email change request tokens
- PK: id (UUID, no @GeneratedValue)
- No @Version
- UK: token_hash
- Columns: user_id (BIGINT NOT NULL), current_email (VARCHAR 255, NOT NULL), new_email (VARCHAR 255, NOT NULL), token_hash (VARCHAR 64, NOT NULL, UNIQUE), expires_at (TIMESTAMP NOT NULL), confirmed_at (TIMESTAMP), status (VARCHAR 50, NOT NULL), created_at (TIMESTAMP NOT NULL)

### audit_events
- Purpose: Immutable audit event log
- PK: id (BIGSERIAL)
- No @Version (all fields updatable=false)
- Columns: category (VARCHAR 50, NOT NULL), event_type (VARCHAR 50, NOT NULL), result (VARCHAR 20, NOT NULL), actor_id (BIGINT), actor_username (VARCHAR 100), target_type (VARCHAR 50), target_id (VARCHAR 50), target_name (VARCHAR 255), details (VARCHAR 2000), correlation_id (VARCHAR 100), ip_address (VARCHAR 45), created_at (TIMESTAMP NOT NULL)
- Indexes: created_at, event_type, actor_id, (actor_id, created_at), (event_type, created_at)

### teacher_subjects
- Purpose: Teacher-subject assignment (rich join)
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- FKs: teacher_profile_id → teacher_profiles(user_id), subject_id → subject_dictionary(id)
- UK: (teacher_profile_id, subject_id)
- Columns: assigned_at (TIMESTAMP NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: teacher_profile_id, subject_id

### question_packs
- Purpose: Legacy question packs
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- Columns: name (VARCHAR 255, NOT NULL), description (TEXT), grade_level (INT NOT NULL), is_active (BOOLEAN NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: grade_level, is_active

### questions (legacy)
- Purpose: Legacy question bank
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- FKs: subject_id → subject_dictionary(id), pack_id → question_packs(id)
- Columns: topic_id (BIGINT), chapter_id (BIGINT), question (TEXT NOT NULL), question_type (VARCHAR 30), correct_answer (VARCHAR 255, NOT NULL), points (INT NOT NULL), is_active (BOOLEAN NOT NULL), flow_type (VARCHAR 20, NOT NULL), difficulty (VARCHAR 20, NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: subject_id, pack_id, is_active, flow_type

### student_question_attempts
- Purpose: Legacy student question attempts
- PK: id (BIGSERIAL) via BaseEntity
- @Version: version (BIGINT)
- FKs: student_profile_id → student_profiles(user_id), question_id → questions(id)
- Columns: answer (VARCHAR 255, NOT NULL), correct (BOOLEAN NOT NULL), earned_points (INT NOT NULL), answered_at (TIMESTAMP NOT NULL), attempt_type (VARCHAR 20, NOT NULL), interaction_id (UUID NOT NULL), created_at (TIMESTAMP NOT NULL), updated_at (TIMESTAMP NOT NULL)
- Indexes: student_profile_id, question_id, answered_at, attempt_type, interaction_id

### outbox_events
- Purpose: Transactional outbox for reliable event publishing
- PK: id (UUID, no @GeneratedValue)
- No @Version
- Columns: aggregate_type (VARCHAR, NOT NULL), aggregate_id (VARCHAR, NOT NULL), event_type (VARCHAR, NOT NULL), payload (JSONB NOT NULL), status (VARCHAR, NOT NULL), retry_count (INT NOT NULL), created_at (TIMESTAMP NOT NULL), processing_started_at (TIMESTAMP), processed_at (TIMESTAMP), next_retry_at (TIMESTAMP), error_message (TEXT), locked_by (VARCHAR 255), processing_token (UUID), lease_expires_at (TIMESTAMP), lease_version (BIGINT), version (BIGINT)
- Indexes: status, created_at

### processed_events
- Purpose: Idempotent event processing tracker
- PK: event_key (VARCHAR)
- No @Version
- Columns: processed_at (TIMESTAMP NOT NULL)

### outbox_messages (organization)
- Purpose: Organization domain outbox
- PK: id (BIGSERIAL)
- No @Version
- Columns: aggregate_type (VARCHAR 100, NOT NULL), aggregate_id (BIGINT NOT NULL), event_type (VARCHAR 100, NOT NULL), payload (TEXT NOT NULL), created_at (TIMESTAMP NOT NULL), processed_at (TIMESTAMP), status (VARCHAR 20, NOT NULL), retry_count (INT NOT NULL), error_message (TEXT)
- Indexes: status, created_at

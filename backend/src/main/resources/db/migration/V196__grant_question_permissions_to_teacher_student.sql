-- =============================================================================
-- V196: Grant QUESTION_VIEW to TEACHER/CONTENT_MANAGER, QUESTION_ANSWER to STUDENT
-- =============================================================================
-- Resolves ISSUE-020: QUESTION_REFERENCE card requires QUESTION_VIEW which is not
-- seeded for Teacher/Student roles. Student answer flow requires QUESTION_ANSWER.
--
-- Version note: the migration was originally created as V182, which was already
-- taken by V182__add_font_size_and_text_color_to_pdf_exercise_fields.sql. The
-- duplicate version made Flyway fail to resolve the migration set, so the
-- Spring context could not start ("Found more than one migration with version
-- 182"). Renamed to V196 — the next free version at the time of the rename.
--
-- This migration is idempotent (ON CONFLICT DO NOTHING) and safe to re-run.
-- It does NOT touch the `permissions` table.
-- =============================================================================

-- 1. TEACHER — QUESTION_VIEW (for QUESTION_REFERENCE card in lesson editor)
--    TEACHER needs to view questions when authoring lessons
WITH
role_id AS (
    SELECT id FROM roles WHERE code = 'TEACHER'
),
target_codes(code) AS (
    VALUES ('QUESTION_VIEW')
)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM role_id r
CROSS JOIN target_codes tc
JOIN permissions p ON p.code = tc.code
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- 2. CONTENT_MANAGER — QUESTION_VIEW (for content management workflows)
WITH
role_id AS (
    SELECT id FROM roles WHERE code = 'CONTENT_MANAGER'
),
target_codes(code) AS (
    VALUES ('QUESTION_VIEW')
)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM role_id r
CROSS JOIN target_codes tc
JOIN permissions p ON p.code = tc.code
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- 3. STUDENT — QUESTION_ANSWER (for student question page /api/v1/questions/{id}/student)
--    STUDENT needs to answer questions via the student endpoint
WITH
role_id AS (
    SELECT id FROM roles WHERE code = 'STUDENT'
),
target_codes(code) AS (
    VALUES ('QUESTION_ANSWER')
)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM role_id r
CROSS JOIN target_codes tc
JOIN permissions p ON p.code = tc.code
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Note: QUESTION_ANSWER is NOT granted to TEACHER by default.
-- Teachers use QUESTION_VIEW for the author endpoint (GET /api/v1/questions/{id})
-- which returns correctAnswers for local checking in QUESTION_REFERENCE.
-- The student endpoint (POST /api/v1/questions/{questionVersionId}/answer) is protected
-- by QUESTION_ANSWER and is intended for students only.
-- If a teacher needs to test the student flow, they can be granted QUESTION_ANSWER
-- individually via the permission administration UI.
-- =============================================================================
-- V175: Grant TAG_VIEW and TOPIC_VIEW to CONTENT_MANAGER for Exercise Editor
-- =============================================================================
-- The Exercise Editor metadata selectors (Tags, Topics) require read access
-- to reference data. TAG_VIEW was never granted to CONTENT_MANAGER in any
-- prior migration. TOPIC_VIEW was granted in V95 but needs idempotent
-- reinforcement to ensure the permission is present.
--
-- Idempotent: uses ON CONFLICT DO NOTHING.
-- =============================================================================

-- 1. TAG_VIEW — required by GET /api/v1/tags (TagController)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.code = 'CONTENT_MANAGER'
  AND p.code = 'TAG_VIEW'
ON CONFLICT DO NOTHING;

-- 2. TOPIC_VIEW — required by GET /api/v1/program-grade-subjects/{id}/topics (TopicController)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.code = 'CONTENT_MANAGER'
  AND p.code = 'TOPIC_VIEW'
ON CONFLICT DO NOTHING;

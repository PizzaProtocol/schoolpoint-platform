-- Topic Proposal workflow: Content Manager suggests topics, Administrator approves/rejects.
-- Part of the separation of duties: CM fills content, Admin manages structure.

-- 1. Create topic_proposal table
CREATE TABLE topic_proposal (
    id                  BIGSERIAL       PRIMARY KEY,
    program_id          BIGINT          NOT NULL REFERENCES education_program(id),
    program_grade_subject_id BIGINT    NOT NULL REFERENCES program_grade_subject(id),
    title               VARCHAR(255)    NOT NULL,
    description         TEXT,
    reason              TEXT            NOT NULL,
    status              VARCHAR(20)     NOT NULL DEFAULT 'PENDING',
    created_by          BIGINT          NOT NULL REFERENCES users(id),
    reviewed_by         BIGINT          REFERENCES users(id),
    reviewed_at         TIMESTAMP,
    review_comment      TEXT,
    cancelled_at        TIMESTAMP,
    created_at          TIMESTAMP       NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMP       NOT NULL DEFAULT NOW(),
    version             BIGINT          NOT NULL DEFAULT 0
);

CREATE INDEX idx_topic_proposal_status ON topic_proposal(status);
CREATE INDEX idx_topic_proposal_creator ON topic_proposal(created_by);
CREATE INDEX idx_topic_proposal_pgs ON topic_proposal(program_grade_subject_id);
CREATE INDEX idx_topic_proposal_program ON topic_proposal(program_id);
CREATE INDEX idx_topic_proposal_pgs_status ON topic_proposal(program_grade_subject_id, status);
CREATE INDEX idx_topic_proposal_creator_status ON topic_proposal(created_by, status);

-- 2. Add new permission constants
INSERT INTO permissions (code, name, short_description, long_description, category, domain, active, assignable, created_at, updated_at)
VALUES
    ('TOPIC_PROPOSAL_CANCEL', 'Cancel Topic Proposal', 'Cancel own pending topic proposal', 'Cancel own pending topic proposal', 'CURRICULUM', 'CURRICULUM', true, true, NOW(), NOW()),
    ('TOPIC_PROPOSAL_VIEW_OWN', 'View Own Topic Proposals', 'View own topic proposals', 'View own topic proposals', 'CURRICULUM', 'CURRICULUM', true, true, NOW(), NOW()),
    ('TOPIC_PROPOSAL_VIEW_ALL', 'View All Topic Proposals', 'View all topic proposals', 'View all topic proposals', 'CURRICULUM', 'CURRICULUM', true, true, NOW(), NOW()),
    ('TOPIC_PROPOSAL_APPROVE', 'Approve Topic Proposal', 'Approve topic proposal and create topic', 'Approve topic proposal and create topic', 'CURRICULUM', 'CURRICULUM', true, true, NOW(), NOW()),
    ('TOPIC_PROPOSAL_REJECT', 'Reject Topic Proposal', 'Reject topic proposal', 'Reject topic proposal', 'CURRICULUM', 'CURRICULUM', true, true, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;

-- 3. Assign permissions to CONTENT_MANAGER
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.code = 'CONTENT_MANAGER'
  AND p.code IN (
    'TOPIC_PROPOSAL_CANCEL',
    'TOPIC_PROPOSAL_VIEW_OWN'
  )
ON CONFLICT DO NOTHING;

-- 4. Assign permissions to ADMINISTRATOR
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.code = 'ADMINISTRATOR'
  AND p.code IN (
    'TOPIC_PROPOSAL_VIEW_ALL',
    'TOPIC_PROPOSAL_APPROVE',
    'TOPIC_PROPOSAL_REJECT'
  )
ON CONFLICT DO NOTHING;

-- 5. Grant all new permissions to SYSTEM_ADMIN (has all permissions via PermissionService)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.code = 'SYSTEM_ADMIN'
  AND p.code IN (
    'TOPIC_PROPOSAL_CANCEL',
    'TOPIC_PROPOSAL_VIEW_OWN',
    'TOPIC_PROPOSAL_VIEW_ALL',
    'TOPIC_PROPOSAL_APPROVE',
    'TOPIC_PROPOSAL_REJECT'
  )
ON CONFLICT DO NOTHING;

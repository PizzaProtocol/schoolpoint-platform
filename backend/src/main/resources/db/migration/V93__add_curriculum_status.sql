ALTER TABLE curriculum
    ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    ADD COLUMN published_version INT,
    ADD COLUMN snapshot_id UUID;

CREATE INDEX idx_curriculum_status ON curriculum(status);

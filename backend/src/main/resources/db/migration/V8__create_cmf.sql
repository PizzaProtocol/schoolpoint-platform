-- Content Management Framework (CMF)

CREATE TABLE content_snapshot (
    snapshot_id UUID PRIMARY KEY,
    content_type VARCHAR(50) NOT NULL,
    content_id BIGINT NOT NULL,
    version_number INT NOT NULL,
    data JSONB NOT NULL,
    published_at TIMESTAMP NOT NULL,
    published_by_id BIGINT NOT NULL,
    snapshot_hash VARCHAR(64) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_content_snapshot_content_type_content_id_version UNIQUE (content_type, content_id, version_number)
);

CREATE TABLE draft (
    id BIGSERIAL PRIMARY KEY,
    content_type VARCHAR(50) NOT NULL,
    content_id BIGINT NOT NULL,
    workflow_status VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
    last_transition_at TIMESTAMP,
    author_id BIGINT NOT NULL,
    publisher_id BIGINT,
    owner_type VARCHAR(30),
    owner_id BIGINT,
    visibility_scope VARCHAR(30) NOT NULL DEFAULT 'PRIVATE',
    content_data JSONB NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    created_by BIGINT NOT NULL,
    updated_by BIGINT NOT NULL,
    deleted_at TIMESTAMP,
    is_deleted BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT uk_draft_content_type_content_id UNIQUE (content_type, content_id)
);

CREATE TABLE workflow_definition (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    content_type VARCHAR(50) NOT NULL,
    configuration JSONB NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    created_by BIGINT NOT NULL,
    updated_by BIGINT NOT NULL,
    deleted_at TIMESTAMP,
    is_deleted BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT uk_workflow_definition_name_content_type UNIQUE (name, content_type)
);

CREATE TABLE workflow_transition (
    id BIGSERIAL PRIMARY KEY,
    draft_id BIGINT NOT NULL,
    from_status VARCHAR(30) NOT NULL,
    to_status VARCHAR(30) NOT NULL,
    action VARCHAR(50) NOT NULL,
    actor_id BIGINT NOT NULL,
    comment TEXT,
    timestamp TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE moderation_task (
    id BIGSERIAL PRIMARY KEY,
    draft_id BIGINT NOT NULL,
    content_type VARCHAR(50) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    reviewer_id BIGINT,
    assigned_at TIMESTAMP,
    assigned_by_id BIGINT,
    completed_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    created_by BIGINT NOT NULL,
    updated_by BIGINT NOT NULL,
    deleted_at TIMESTAMP,
    is_deleted BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE moderation_decision (
    id BIGSERIAL PRIMARY KEY,
    moderation_task_id BIGINT NOT NULL,
    reviewer_id BIGINT NOT NULL,
    decision VARCHAR(30) NOT NULL,
    comment TEXT,
    timestamp TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_md_task FOREIGN KEY (moderation_task_id) REFERENCES moderation_task(id)
);

CREATE TABLE moderation_comment (
    id BIGSERIAL PRIMARY KEY,
    moderation_task_id BIGINT NOT NULL,
    author_id BIGINT NOT NULL,
    text TEXT NOT NULL,
    parent_comment_id BIGINT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_mc_task FOREIGN KEY (moderation_task_id) REFERENCES moderation_task(id),
    CONSTRAINT fk_mc_parent FOREIGN KEY (parent_comment_id) REFERENCES moderation_comment(id)
);

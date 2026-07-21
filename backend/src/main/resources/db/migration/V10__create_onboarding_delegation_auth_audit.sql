-- Onboarding

CREATE TABLE onboarding_questions (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(100) NOT NULL,
    question VARCHAR(500) NOT NULL,
    description VARCHAR(1000),
    audience VARCHAR(50) NOT NULL,
    grade_from INT,
    grade_to INT,
    sort_order INT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_onboarding_questions_code_audience UNIQUE (code, audience)
);

CREATE INDEX idx_onboarding_questions_audience_active_sort ON onboarding_questions(audience, is_active, sort_order);

CREATE TABLE onboarding_question_options (
    id BIGSERIAL PRIMARY KEY,
    question_id BIGINT NOT NULL,
    value VARCHAR(100) NOT NULL,
    label VARCHAR(255) NOT NULL,
    xp_reward INT NOT NULL DEFAULT 0,
    sort_order INT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_onboarding_options_question_value UNIQUE (question_id, value),
    CONSTRAINT fk_oqo_question FOREIGN KEY (question_id) REFERENCES onboarding_questions(id)
);

CREATE INDEX idx_onboarding_options_question_active_sort ON onboarding_question_options(question_id, is_active, sort_order);

CREATE TABLE onboarding_answers (
    id BIGSERIAL PRIMARY KEY,
    student_profile_id BIGINT NOT NULL,
    question_id BIGINT NOT NULL,
    selected_option_id BIGINT NOT NULL,
    selected_option_value VARCHAR(100) NOT NULL,
    selected_option_label VARCHAR(255) NOT NULL,
    xp_reward_applied INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_onboarding_answers_student_question UNIQUE (student_profile_id, question_id),
    CONSTRAINT fk_oa_student FOREIGN KEY (student_profile_id) REFERENCES student_profiles(user_id),
    CONSTRAINT fk_oa_question FOREIGN KEY (question_id) REFERENCES onboarding_questions(id),
    CONSTRAINT fk_oa_option FOREIGN KEY (selected_option_id) REFERENCES onboarding_question_options(id)
);

CREATE INDEX idx_onboarding_answers_student ON onboarding_answers(student_profile_id);
CREATE INDEX idx_onboarding_answers_question ON onboarding_answers(question_id);
CREATE INDEX idx_onboarding_answers_option ON onboarding_answers(selected_option_id);

-- Delegation

CREATE TABLE permission_delegation_rules (
    id BIGSERIAL PRIMARY KEY,
    source_role_id BIGINT NOT NULL,
    permission_id BIGINT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_pdr_role_permission UNIQUE (source_role_id, permission_id),
    CONSTRAINT fk_pdr_source_role FOREIGN KEY (source_role_id) REFERENCES roles(id),
    CONSTRAINT fk_pdr_permission FOREIGN KEY (permission_id) REFERENCES permissions(id)
);

CREATE TABLE permission_grants (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    permission_id BIGINT NOT NULL,
    granted_by_user_id BIGINT,
    granted_by_username VARCHAR(255) NOT NULL,
    granted_by_role VARCHAR(50) NOT NULL,
    granted_at TIMESTAMP NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    reason VARCHAR(500),
    active BOOLEAN NOT NULL DEFAULT true,
    revoked_at TIMESTAMP,
    revoked_by_user_id BIGINT,
    revoked_reason VARCHAR(50),
    CONSTRAINT fk_pg_user FOREIGN KEY (user_id) REFERENCES users(id),
    CONSTRAINT fk_pg_permission FOREIGN KEY (permission_id) REFERENCES permissions(id)
);

-- User permission assignments

CREATE TABLE user_permission_assignments (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    permission_id BIGINT NOT NULL,
    granted_by BIGINT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_user_permission UNIQUE (user_id, permission_id),
    CONSTRAINT fk_upa_user FOREIGN KEY (user_id) REFERENCES users(id),
    CONSTRAINT fk_upa_permission FOREIGN KEY (permission_id) REFERENCES permissions(id)
);

CREATE INDEX idx_upa_user_id ON user_permission_assignments(user_id);
CREATE INDEX idx_upa_permission_id ON user_permission_assignments(permission_id);

-- Auth

CREATE TABLE email_change_requests (
    id UUID PRIMARY KEY,
    user_id BIGINT NOT NULL,
    current_email VARCHAR(255) NOT NULL,
    new_email VARCHAR(255) NOT NULL,
    token_hash VARCHAR(64) NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    confirmed_at TIMESTAMP,
    status VARCHAR(50) NOT NULL,
    created_at TIMESTAMP NOT NULL,
    CONSTRAINT uk_email_change_token UNIQUE (token_hash)
);

-- Audit

CREATE TABLE audit_events (
    id BIGSERIAL PRIMARY KEY,
    category VARCHAR(50) NOT NULL,
    event_type VARCHAR(50) NOT NULL,
    result VARCHAR(20) NOT NULL,
    actor_id BIGINT,
    actor_username VARCHAR(100),
    target_type VARCHAR(50),
    target_id VARCHAR(50),
    target_name VARCHAR(255),
    details VARCHAR(2000),
    correlation_id VARCHAR(100),
    ip_address VARCHAR(45),
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_events_created_at ON audit_events(created_at);
CREATE INDEX idx_audit_events_event_type ON audit_events(event_type);
CREATE INDEX idx_audit_events_actor_id ON audit_events(actor_id);
CREATE INDEX idx_audit_events_actor_created ON audit_events(actor_id, created_at);
CREATE INDEX idx_audit_events_type_created ON audit_events(event_type, created_at);

-- Outbox infrastructure

CREATE TABLE outbox_events (
    id UUID PRIMARY KEY,
    aggregate_type VARCHAR(255) NOT NULL,
    aggregate_id VARCHAR(255) NOT NULL,
    event_type VARCHAR(255) NOT NULL,
    payload JSONB NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    retry_count INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL,
    processing_started_at TIMESTAMP,
    processed_at TIMESTAMP,
    next_retry_at TIMESTAMP,
    error_message TEXT,
    locked_by VARCHAR(255),
    processing_token UUID,
    lease_expires_at TIMESTAMP,
    lease_version BIGINT DEFAULT 0,
    version BIGINT DEFAULT 0
);

CREATE INDEX idx_outbox_processed ON outbox_events(status);
CREATE INDEX idx_outbox_created_at ON outbox_events(created_at);

CREATE TABLE processed_events (
    event_key VARCHAR(255) PRIMARY KEY,
    processed_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Organization outbox messages

CREATE TABLE outbox_messages (
    id BIGSERIAL PRIMARY KEY,
    aggregate_type VARCHAR(100) NOT NULL,
    aggregate_id BIGINT NOT NULL,
    event_type VARCHAR(100) NOT NULL,
    payload TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL,
    processed_at TIMESTAMP,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    retry_count INT NOT NULL DEFAULT 0,
    error_message TEXT
);

CREATE INDEX idx_outbox_messages_processed ON outbox_messages(status);
CREATE INDEX idx_outbox_messages_created_at ON outbox_messages(created_at);

-- Teacher subjects (rich join entity for Teacher-Subject)

CREATE TABLE teacher_subjects (
    id BIGSERIAL PRIMARY KEY,
    teacher_profile_id BIGINT NOT NULL,
    subject_id BIGINT NOT NULL,
    assigned_at TIMESTAMP NOT NULL DEFAULT NOW(),
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_teacher_subjects UNIQUE (teacher_profile_id, subject_id),
    CONSTRAINT fk_ts_teacher FOREIGN KEY (teacher_profile_id) REFERENCES teacher_profiles(user_id),
    CONSTRAINT fk_ts_subject FOREIGN KEY (subject_id) REFERENCES subject_dictionary(id)
);

CREATE INDEX idx_teacher_subjects_teacher_id ON teacher_subjects(teacher_profile_id);
CREATE INDEX idx_teacher_subjects_subject_id ON teacher_subjects(subject_id);

-- Assessment context tables

CREATE TABLE tag (
    id UUID PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    color VARCHAR(7),
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_tag_name UNIQUE (name)
);

CREATE TABLE question (
    id UUID PRIMARY KEY,
    created_by BIGINT NOT NULL,
    updated_by BIGINT,
    current_version INT NOT NULL DEFAULT 0,
    published_version INT,
    snapshot_id UUID,
    deleted_at TIMESTAMP,
    is_deleted BOOLEAN NOT NULL DEFAULT false,
    activity_id BIGINT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE question_version (
    id UUID PRIMARY KEY,
    question_id UUID NOT NULL,
    version_number INT NOT NULL,
    title VARCHAR(255) NOT NULL,
    question_text TEXT NOT NULL,
    explanation TEXT,
    question_type VARCHAR(30) NOT NULL,
    subject_id BIGINT,
    topic_id BIGINT,
    chapter_id BIGINT,
    difficulty_level INT NOT NULL,
    points INT NOT NULL DEFAULT 10,
    xp_reward INT,
    status VARCHAR(20) NOT NULL,
    content_scope VARCHAR(10) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT fk_qv_question FOREIGN KEY (question_id) REFERENCES question(id)
);

CREATE TABLE question_option (
    id UUID PRIMARY KEY,
    question_version_id UUID NOT NULL,
    text TEXT NOT NULL,
    is_correct BOOLEAN NOT NULL,
    order_number INT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT fk_qo_question_version FOREIGN KEY (question_version_id) REFERENCES question_version(id)
);

CREATE TABLE question_version_tag (
    question_version_id UUID NOT NULL,
    tag_id UUID NOT NULL,
    CONSTRAINT pk_question_version_tag PRIMARY KEY (question_version_id, tag_id),
    CONSTRAINT fk_qvt_version FOREIGN KEY (question_version_id) REFERENCES question_version(id),
    CONSTRAINT fk_qvt_tag FOREIGN KEY (tag_id) REFERENCES tag(id)
);

CREATE TABLE quiz (
    id UUID PRIMARY KEY,
    created_by BIGINT NOT NULL,
    updated_by BIGINT,
    current_version INT NOT NULL DEFAULT 0,
    published_version INT,
    snapshot_id UUID,
    deleted_at TIMESTAMP,
    is_deleted BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE quiz_version (
    id UUID PRIMARY KEY,
    quiz_id UUID NOT NULL,
    version_number INT NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    quiz_type VARCHAR(20) NOT NULL,
    status VARCHAR(20) NOT NULL,
    time_limit_minutes INT,
    attempt_limit INT,
    random_order BOOLEAN NOT NULL DEFAULT false,
    shuffle_answers BOOLEAN NOT NULL DEFAULT false,
    passing_score_percent INT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT fk_qv_quiz FOREIGN KEY (quiz_id) REFERENCES quiz(id)
);

CREATE TABLE quiz_question (
    id UUID PRIMARY KEY,
    quiz_version_id UUID NOT NULL,
    question_version_id UUID NOT NULL,
    order_number INT NOT NULL,
    custom_points INT,
    xp_reward INT,
    required BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT fk_qq_quiz_version FOREIGN KEY (quiz_version_id) REFERENCES quiz_version(id)
);

CREATE TABLE quiz_attempt (
    id UUID PRIMARY KEY,
    student_id BIGINT NOT NULL,
    quiz_version_id UUID NOT NULL,
    quiz_assignment_id UUID,
    attempt_mode VARCHAR(10) NOT NULL,
    status VARCHAR(20) NOT NULL,
    started_at TIMESTAMP NOT NULL,
    completed_at TIMESTAMP,
    score INT NOT NULL DEFAULT 0,
    max_score INT NOT NULL DEFAULT 0,
    percentage DOUBLE PRECISION NOT NULL DEFAULT 0,
    passed BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE quiz_answer (
    id UUID PRIMARY KEY,
    attempt_id UUID NOT NULL,
    question_version_id UUID NOT NULL,
    answer_json TEXT NOT NULL,
    snapshot_json JSONB,
    correct BOOLEAN NOT NULL,
    earned_points INT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT fk_qa_attempt FOREIGN KEY (attempt_id) REFERENCES quiz_attempt(id)
);

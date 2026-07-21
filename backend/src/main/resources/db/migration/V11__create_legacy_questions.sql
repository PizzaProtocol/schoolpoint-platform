-- Legacy question entities (question/entity/ package)

CREATE TABLE question_packs (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    grade_level INT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0
);

CREATE INDEX idx_question_packs_grade_level ON question_packs(grade_level);
CREATE INDEX idx_question_packs_active ON question_packs(is_active);

CREATE TABLE questions (
    id BIGSERIAL PRIMARY KEY,
    subject_id BIGINT NOT NULL,
    topic_id BIGINT,
    chapter_id BIGINT,
    pack_id BIGINT,
    question TEXT NOT NULL,
    question_type VARCHAR(30),
    correct_answer VARCHAR(255) NOT NULL,
    points INT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    flow_type VARCHAR(20) NOT NULL DEFAULT 'LEARNING',
    difficulty VARCHAR(20) NOT NULL DEFAULT 'EASY',
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT fk_q_subject FOREIGN KEY (subject_id) REFERENCES subject_dictionary(id),
    CONSTRAINT fk_q_pack FOREIGN KEY (pack_id) REFERENCES question_packs(id)
);

CREATE INDEX idx_questions_subject ON questions(subject_id);
CREATE INDEX idx_questions_pack ON questions(pack_id);
CREATE INDEX idx_questions_active ON questions(is_active);
CREATE INDEX idx_questions_flow_type ON questions(flow_type);

CREATE TABLE student_question_attempts (
    id BIGSERIAL PRIMARY KEY,
    student_profile_id BIGINT NOT NULL,
    question_id BIGINT NOT NULL,
    answer VARCHAR(255) NOT NULL,
    correct BOOLEAN NOT NULL,
    earned_points INT NOT NULL,
    answered_at TIMESTAMP NOT NULL,
    attempt_type VARCHAR(20) NOT NULL DEFAULT 'LEARNING',
    interaction_id UUID NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT fk_sqa_student FOREIGN KEY (student_profile_id) REFERENCES student_profiles(user_id),
    CONSTRAINT fk_sqa_question FOREIGN KEY (question_id) REFERENCES questions(id)
);

CREATE INDEX idx_student_attempts_student ON student_question_attempts(student_profile_id);
CREATE INDEX idx_student_attempts_question ON student_question_attempts(question_id);
CREATE INDEX idx_student_attempts_answered_at ON student_question_attempts(answered_at);
CREATE INDEX idx_student_attempts_type ON student_question_attempts(attempt_type);
CREATE INDEX idx_student_attempts_interaction ON student_question_attempts(interaction_id);

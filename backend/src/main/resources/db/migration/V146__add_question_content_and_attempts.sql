-- INPUT question type: structured content storage + student attempt persistence
-- QuestionType enum is stored as VARCHAR(30) in question_version.question_type,
-- so adding the INPUT value requires no enum migration.

ALTER TABLE question_version
    ADD COLUMN content_json JSONB;

CREATE TABLE question_attempt (
    id UUID PRIMARY KEY,
    student_id BIGINT NOT NULL,
    question_version_id UUID NOT NULL,
    answer_json JSONB NOT NULL,
    snapshot_json JSONB NOT NULL,
    correct BOOLEAN NOT NULL,
    earned_points INT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT fk_question_attempt_student FOREIGN KEY (student_id) REFERENCES users(id),
    CONSTRAINT fk_question_attempt_question_version FOREIGN KEY (question_version_id) REFERENCES question_version(id)
);

CREATE INDEX idx_question_attempt_student ON question_attempt(student_id);
CREATE INDEX idx_question_attempt_question_version ON question_attempt(question_version_id);
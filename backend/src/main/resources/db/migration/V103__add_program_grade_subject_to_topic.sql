ALTER TABLE topic
    ADD COLUMN program_grade_subject_id BIGINT;

ALTER TABLE topic
    ADD CONSTRAINT fk_topic_program_grade_subject
        FOREIGN KEY (program_grade_subject_id) REFERENCES program_grade_subject(id);

CREATE INDEX idx_topic_program_grade_subject ON topic(program_grade_subject_id);

ALTER TABLE topic
    ALTER COLUMN curriculum_id DROP NOT NULL;

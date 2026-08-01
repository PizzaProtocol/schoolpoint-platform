-- V102__add_academic_context_to_user_preferences.sql
-- Adds Academic Context (program/subject/grade) selection to user_preferences.
-- This replaces localStorage-based AcademicContextStorage with server-side storage.

ALTER TABLE user_preferences
    ADD COLUMN selected_program_id   BIGINT       NULL,
    ADD COLUMN selected_program_name VARCHAR(255) NULL,
    ADD COLUMN selected_subject_id   BIGINT       NULL,
    ADD COLUMN selected_subject_name VARCHAR(255) NULL,
    ADD COLUMN selected_grade_id     BIGINT       NULL,
    ADD COLUMN selected_grade_name   VARCHAR(255) NULL;

ALTER TABLE user_preferences
    ADD CONSTRAINT fk_up_selected_program
        FOREIGN KEY (selected_program_id) REFERENCES program(id),
    ADD CONSTRAINT fk_up_selected_subject
        FOREIGN KEY (selected_subject_id) REFERENCES subject_dictionary(id),
    ADD CONSTRAINT fk_up_selected_grade
        FOREIGN KEY (selected_grade_id) REFERENCES grade_level(id);

CREATE INDEX idx_up_selected_program ON user_preferences(selected_program_id);
CREATE INDEX idx_up_selected_subject ON user_preferences(selected_subject_id);
CREATE INDEX idx_up_selected_grade ON user_preferences(selected_grade_id);
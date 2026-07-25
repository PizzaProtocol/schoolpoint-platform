ALTER TABLE program
    ADD COLUMN education_system_id BIGINT,
    ADD CONSTRAINT fk_program_education_system
        FOREIGN KEY (education_system_id) REFERENCES education_system(id);

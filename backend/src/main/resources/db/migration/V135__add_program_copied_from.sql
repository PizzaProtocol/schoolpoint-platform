-- ADR-014: Copy-on-Write для опубликованных программ.
-- Draft, созданный из Published программы, хранит ссылку на исходную программу.
ALTER TABLE education_program ADD COLUMN copied_from_program_id BIGINT;
ALTER TABLE education_program ADD CONSTRAINT fk_program_copied_from
    FOREIGN KEY (copied_from_program_id) REFERENCES education_program(id);
CREATE INDEX idx_program_copied_from ON education_program(copied_from_program_id);

CREATE TABLE program_grade (
    id              BIGSERIAL       PRIMARY KEY,
    program_id      BIGINT          NOT NULL REFERENCES program(id),
    grade_level_id  BIGINT          NOT NULL REFERENCES grade_level(id),
    created_at      TIMESTAMP       NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMP       NOT NULL DEFAULT NOW(),
    created_by      BIGINT          NOT NULL,
    updated_by      BIGINT          NOT NULL,
    version         BIGINT          NOT NULL DEFAULT 0,
    deleted_at      TIMESTAMP,
    is_deleted      BOOLEAN         NOT NULL DEFAULT FALSE
);

CREATE UNIQUE INDEX uq_program_grade_program_grade
    ON program_grade(program_id, grade_level_id)
    WHERE is_deleted = FALSE;

CREATE TABLE program_grade_subject (
    id                  BIGSERIAL       PRIMARY KEY,
    program_grade_id    BIGINT          NOT NULL REFERENCES program_grade(id),
    subject_id          BIGINT          NOT NULL REFERENCES subject_dictionary(id),
    created_at          TIMESTAMP       NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMP       NOT NULL DEFAULT NOW(),
    created_by          BIGINT          NOT NULL,
    updated_by          BIGINT          NOT NULL,
    version             BIGINT          NOT NULL DEFAULT 0,
    deleted_at          TIMESTAMP,
    is_deleted          BOOLEAN         NOT NULL DEFAULT FALSE
);

CREATE UNIQUE INDEX uq_program_grade_subject
    ON program_grade_subject(program_grade_id, subject_id)
    WHERE is_deleted = FALSE;

ALTER TABLE program ADD COLUMN code VARCHAR(50);

CREATE UNIQUE INDEX uq_program_code ON program(code) WHERE code IS NOT NULL AND is_deleted = FALSE;

-- Dictionary tables

CREATE TABLE grade_level (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(20) NOT NULL,
    name VARCHAR(100) NOT NULL,
    level INT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_grade_level_code UNIQUE (code),
    CONSTRAINT uk_grade_level_level UNIQUE (level)
);

CREATE INDEX idx_grade_level_code ON grade_level(code);
CREATE INDEX idx_grade_level_active ON grade_level(is_active);

CREATE TABLE class_letter (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(10) NOT NULL,
    name VARCHAR(50) NOT NULL,
    sort_order INT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_class_letter_code UNIQUE (code)
);

CREATE INDEX idx_class_letter_active ON class_letter(is_active);
CREATE INDEX idx_class_letter_sort_order ON class_letter(sort_order);

CREATE TABLE class_template (
    id BIGSERIAL PRIMARY KEY,
    grade_level_id BIGINT NOT NULL,
    class_letter_id BIGINT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_class_template_level_letter UNIQUE (grade_level_id, class_letter_id),
    CONSTRAINT fk_ct_grade_level FOREIGN KEY (grade_level_id) REFERENCES grade_level(id),
    CONSTRAINT fk_ct_class_letter FOREIGN KEY (class_letter_id) REFERENCES class_letter(id)
);

CREATE INDEX idx_class_template_grade_level ON class_template(grade_level_id);
CREATE INDEX idx_class_template_class_letter ON class_template(class_letter_id);
CREATE INDEX idx_class_template_active ON class_template(is_active);

CREATE TABLE grade_scales (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(30) NOT NULL,
    name VARCHAR(100) NOT NULL,
    min_value INT NOT NULL,
    max_value INT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_grade_scales_code UNIQUE (code)
);

CREATE INDEX idx_grade_scales_active ON grade_scales(is_active);
CREATE INDEX idx_grade_scales_name ON grade_scales(name);
CREATE INDEX idx_grade_scales_code_active ON grade_scales(code, is_active);

CREATE TABLE grade_values (
    id BIGSERIAL PRIMARY KEY,
    scale_id BIGINT NOT NULL,
    grade_value INT NOT NULL,
    label VARCHAR(255) NOT NULL,
    short_label VARCHAR(255),
    sort_order INT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_scale_value UNIQUE (scale_id, grade_value),
    CONSTRAINT uk_scale_label UNIQUE (scale_id, label),
    CONSTRAINT fk_gv_scale FOREIGN KEY (scale_id) REFERENCES grade_scales(id)
);

CREATE INDEX idx_grade_values_scale ON grade_values(scale_id);
CREATE INDEX idx_grade_values_active ON grade_values(is_active);
CREATE INDEX idx_grade_values_sort_order ON grade_values(sort_order);
CREATE INDEX idx_grade_values_value ON grade_values(grade_value);

-- subject_type is used by BOTH legacy (extends BaseEntity) and new (extends ContentBaseEntity) entities.
-- Merge: new entity adds created_by, updated_by, deleted_at, is_deleted
-- Make new entity columns nullable so legacy entity INSERTs (which don't set them) don't fail.
CREATE TABLE subject_type (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(100) NOT NULL,
    sort_order INT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    created_by BIGINT,
    updated_by BIGINT,
    deleted_at TIMESTAMP,
    is_deleted BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT uk_subject_type_code UNIQUE (code),
    CONSTRAINT uk_subject_type_sort_order UNIQUE (sort_order)
);

CREATE INDEX idx_subject_type_code ON subject_type(code);
CREATE INDEX idx_subject_type_name ON subject_type(name);
CREATE INDEX idx_subject_type_active_flag ON subject_type(is_active);

-- New dictionary subject (extends ContentBaseEntity)
CREATE TABLE subject (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    subject_type_id BIGINT NOT NULL,
    sort_order INT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    created_by BIGINT,
    updated_by BIGINT,
    deleted_at TIMESTAMP,
    is_deleted BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT uk_subject_name_type UNIQUE (name, subject_type_id),
    CONSTRAINT fk_s_subject_type FOREIGN KEY (subject_type_id) REFERENCES subject_type(id)
);

-- Legacy subject dictionary (extends BaseEntity)
CREATE TABLE subject_dictionary (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    subject_type_id BIGINT NOT NULL,
    sort_order INT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_subject_dictionary_name_type UNIQUE (name, subject_type_id),
    CONSTRAINT fk_sd_subject_type FOREIGN KEY (subject_type_id) REFERENCES subject_type(id)
);

CREATE INDEX idx_subject_dictionary_name ON subject_dictionary(name);
CREATE INDEX idx_subject_dictionary_type ON subject_dictionary(subject_type_id);
CREATE INDEX idx_subject_active ON subject_dictionary(is_active);
CREATE INDEX idx_subject_dict_type_active ON subject_dictionary(subject_type_id, is_active);

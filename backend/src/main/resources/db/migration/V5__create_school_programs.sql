CREATE TABLE school_classes (
    id BIGSERIAL PRIMARY KEY,
    class_template_id BIGINT NOT NULL,
    academic_year VARCHAR(20) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_school_classes_template_year UNIQUE (class_template_id, academic_year),
    CONSTRAINT fk_sc_class_template FOREIGN KEY (class_template_id) REFERENCES class_template(id)
);

CREATE INDEX idx_school_classes_class_template ON school_classes(class_template_id);
CREATE INDEX idx_school_classes_academic_year ON school_classes(academic_year);

-- Programs hierarchy (legacy, extends BaseEntity)

CREATE TABLE programs (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    code VARCHAR(50),
    description TEXT,
    sort_order INT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_by VARCHAR(255),
    updated_by VARCHAR(255),
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_programs_name UNIQUE (name)
);

CREATE INDEX idx_programs_active ON programs(is_active);
CREATE INDEX idx_programs_sort ON programs(sort_order);

CREATE TABLE program_curriculum (
    id BIGSERIAL PRIMARY KEY,
    program_id BIGINT NOT NULL,
    name VARCHAR(255) NOT NULL,
    code VARCHAR(50),
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    sort_order INT NOT NULL,
    created_by VARCHAR(255),
    updated_by VARCHAR(255),
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_program_curriculum_program_name UNIQUE (program_id, name),
    CONSTRAINT uk_program_curriculum_program_code UNIQUE (program_id, code),
    CONSTRAINT fk_pc_program FOREIGN KEY (program_id) REFERENCES programs(id)
);

CREATE INDEX idx_program_curriculum_program_id ON program_curriculum(program_id);
CREATE INDEX idx_program_curriculum_program_sort ON program_curriculum(program_id, sort_order);
CREATE INDEX idx_program_curriculum_active ON program_curriculum(is_active);

CREATE TABLE program_curriculum_grade (
    id BIGSERIAL PRIMARY KEY,
    curriculum_id BIGINT NOT NULL,
    grade_level_id BIGINT NOT NULL,
    sort_order INT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_program_curriculum_grade_level UNIQUE (curriculum_id, grade_level_id),
    CONSTRAINT fk_pcg_curriculum FOREIGN KEY (curriculum_id) REFERENCES program_curriculum(id),
    CONSTRAINT fk_pcg_grade_level FOREIGN KEY (grade_level_id) REFERENCES grade_level(id)
);

CREATE INDEX idx_program_curriculum_grade_curriculum_id ON program_curriculum_grade(curriculum_id);
CREATE INDEX idx_program_curriculum_grade_level_id ON program_curriculum_grade(grade_level_id);
CREATE INDEX idx_program_curriculum_grade_sort ON program_curriculum_grade(curriculum_id, sort_order);

CREATE TABLE program_curriculum_grade_subject (
    id BIGSERIAL PRIMARY KEY,
    curriculum_grade_id BIGINT NOT NULL,
    subject_id BIGINT NOT NULL,
    sort_order INT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_program_curriculum_grade_subject UNIQUE (curriculum_grade_id, subject_id),
    CONSTRAINT fk_pcgs_grade FOREIGN KEY (curriculum_grade_id) REFERENCES program_curriculum_grade(id),
    CONSTRAINT fk_pcgs_subject FOREIGN KEY (subject_id) REFERENCES subject_dictionary(id)
);

CREATE INDEX idx_program_curriculum_grade_subject_grade_id ON program_curriculum_grade_subject(curriculum_grade_id);
CREATE INDEX idx_program_curriculum_grade_subject_subject_id ON program_curriculum_grade_subject(subject_id);
CREATE INDEX idx_program_curriculum_grade_subject_grade_sort ON program_curriculum_grade_subject(curriculum_grade_id, sort_order);

CREATE TABLE program_curriculum_topic (
    id BIGSERIAL PRIMARY KEY,
    curriculum_grade_subject_id BIGINT NOT NULL,
    name VARCHAR(255) NOT NULL,
    code VARCHAR(50),
    description TEXT,
    sort_order INT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT fk_pct_grade_subject FOREIGN KEY (curriculum_grade_subject_id) REFERENCES program_curriculum_grade_subject(id)
);

CREATE INDEX idx_program_curriculum_topic_parent ON program_curriculum_topic(curriculum_grade_subject_id);
CREATE INDEX idx_program_curriculum_topic_sort ON program_curriculum_topic(curriculum_grade_subject_id, sort_order);

CREATE TABLE program_curriculum_topic_proposal (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    code VARCHAR(50),
    description TEXT,
    comment TEXT,
    curriculum_grade_subject_id BIGINT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'NEW',
    rejection_reason TEXT,
    topic_id BIGINT,
    created_by BIGINT NOT NULL,
    reviewed_by BIGINT,
    reviewed_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0
);

CREATE INDEX idx_proposal_status ON program_curriculum_topic_proposal(status);
CREATE INDEX idx_proposal_creator ON program_curriculum_topic_proposal(created_by);
CREATE INDEX idx_proposal_reviewer ON program_curriculum_topic_proposal(reviewed_by);
CREATE INDEX idx_proposal_curriculum_grade_subject ON program_curriculum_topic_proposal(curriculum_grade_subject_id);

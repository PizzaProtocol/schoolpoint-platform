-- New education domain model (extends ContentBaseEntity)
-- Collision tables: curriculum, grade_subject, topic, lesson, activity, grade
-- Each table includes columns from BOTH legacy (curriculum/entity/) and new (education/domain/model/) entities.

-- Grade reference (curriculum/entity/GradeEntity - SchoolGradeEntity)
CREATE TABLE grade (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(10) NOT NULL,
    name VARCHAR(100) NOT NULL,
    sort_order INT NOT NULL,
    CONSTRAINT uk_grade_code UNIQUE (code)
);

CREATE TABLE program (
    id BIGSERIAL PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    goals TEXT,
    current_version INT NOT NULL DEFAULT 0,
    published_version INT,
    snapshot_id UUID,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    created_by BIGINT NOT NULL,
    updated_by BIGINT NOT NULL,
    deleted_at TIMESTAMP,
    is_deleted BOOLEAN NOT NULL DEFAULT false
);

-- grade_subject: merged from GradeSubjectEntity (curriculum/entity/) and GradeSubject (education/domain/model/)
-- NOTE: grade_id is used by BOTH entities but references DIFFERENT tables:
--   Old entity -> grade(id), New entity -> grade_level(id)
-- To avoid conflicts, we do NOT create FK constraints on grade_id/grade_level_id.
-- The old entity also has a unique constraint uk_curriculum_grade_subject on (grade_id, subject_id, program).
CREATE TABLE grade_subject (
    id BIGSERIAL PRIMARY KEY,
    grade_id BIGINT,
    grade_level_id BIGINT,
    subject_id BIGINT,
    code VARCHAR(50) NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    status VARCHAR(20) DEFAULT 'DRAFT',
    program VARCHAR(50),
    sort_order INT NOT NULL,
    program_id BIGINT,
    current_version INT NOT NULL DEFAULT 0,
    published_version INT,
    snapshot_id UUID,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    created_by BIGINT,
    updated_by BIGINT,
    last_modified_by BIGINT,
    deleted_at TIMESTAMP,
    is_deleted BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT uk_grade_subject_program_code UNIQUE (program_id, code),
    CONSTRAINT uk_grade_subject_subject_grade UNIQUE (subject_id, grade_id),
    CONSTRAINT uk_grade_subject_grade_subject_code UNIQUE (grade_id, subject_id, program)
);

-- topic: merged from TopicEntity (curriculum/entity/) and Topic (education/domain/model/)
CREATE TABLE topic (
    id BIGSERIAL PRIMARY KEY,
    grade_subject_id BIGINT NOT NULL,
    code VARCHAR(50) NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    status VARCHAR(20) DEFAULT 'DRAFT',
    sort_order INT NOT NULL,
    estimated_duration INT,
    current_version INT NOT NULL DEFAULT 0,
    published_version INT,
    snapshot_id UUID,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    created_by BIGINT,
    updated_by BIGINT,
    last_modified_by BIGINT,
    deleted_at TIMESTAMP,
    is_deleted BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT fk_t_grade_subject FOREIGN KEY (grade_subject_id) REFERENCES grade_subject(id),
    CONSTRAINT uk_topic_grade_subject_code UNIQUE (grade_subject_id, code),
    CONSTRAINT uk_topic_grade_subject_sort UNIQUE (grade_subject_id, sort_order)
);

-- chapter: legacy curriculum entity (extends AbstractEducationalContentEntity)
CREATE TABLE chapter (
    id BIGSERIAL PRIMARY KEY,
    topic_id BIGINT NOT NULL,
    code VARCHAR(30) NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    sort_order INT NOT NULL,
    estimated_duration INT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    created_by BIGINT,
    last_modified_by BIGINT,
    CONSTRAINT fk_ch_topic FOREIGN KEY (topic_id) REFERENCES topic(id),
    CONSTRAINT uk_chapter_topic_code UNIQUE (topic_id, code),
    CONSTRAINT uk_chapter_topic_sort UNIQUE (topic_id, sort_order)
);

-- lesson: merged from LessonEntity (curriculum/entity/) and Lesson (education/domain/model/)
CREATE TABLE lesson (
    id BIGSERIAL PRIMARY KEY,
    chapter_id BIGINT,
    topic_id BIGINT,
    code VARCHAR(50) NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    status VARCHAR(20) DEFAULT 'DRAFT',
    sort_order INT NOT NULL,
    estimated_minutes INT,
    estimated_duration INT,
    current_version INT NOT NULL DEFAULT 0,
    published_version INT,
    snapshot_id UUID,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    created_by BIGINT,
    updated_by BIGINT,
    last_modified_by BIGINT,
    deleted_at TIMESTAMP,
    is_deleted BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT fk_l_chapter FOREIGN KEY (chapter_id) REFERENCES chapter(id),
    CONSTRAINT fk_l_topic FOREIGN KEY (topic_id) REFERENCES topic(id),
    CONSTRAINT uk_lesson_chapter_code UNIQUE (chapter_id, code),
    CONSTRAINT uk_lesson_chapter_sort UNIQUE (chapter_id, sort_order),
    CONSTRAINT uk_lesson_topic_code UNIQUE (topic_id, code)
);

-- activity: merged from ActivityEntity (curriculum/entity/) and Activity (education/domain/model/)
CREATE TABLE activity (
    id BIGSERIAL PRIMARY KEY,
    lesson_id BIGINT NOT NULL,
    code VARCHAR(50) NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    status VARCHAR(20) DEFAULT 'DRAFT',
    sort_order INT NOT NULL,
    activity_type VARCHAR(30),
    quiz_id UUID,
    media_id BIGINT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    created_by BIGINT,
    updated_by BIGINT,
    last_modified_by BIGINT,
    deleted_at TIMESTAMP,
    is_deleted BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT fk_a_lesson FOREIGN KEY (lesson_id) REFERENCES lesson(id),
    CONSTRAINT uk_activity_lesson_code UNIQUE (lesson_id, code),
    CONSTRAINT uk_activity_lesson_sort UNIQUE (lesson_id, sort_order)
);

-- legacy curriculum (extends BaseEntity) - maps to same table as new Curriculum (ContentBaseEntity)
-- This table serves BOTH entities.
CREATE TABLE curriculum (
    id BIGSERIAL PRIMARY KEY,
    grade_level_id BIGINT,
    subject_id BIGINT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    sort_order INT NOT NULL,
    grade_subject_id BIGINT,
    grade_level VARCHAR(50),
    title VARCHAR(255),
    hours INT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    created_by BIGINT,
    updated_by BIGINT,
    last_modified_by BIGINT,
    deleted_at TIMESTAMP,
    is_deleted BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT fk_c_grade_level FOREIGN KEY (grade_level_id) REFERENCES grade_level(id),
    CONSTRAINT fk_cu_subject FOREIGN KEY (subject_id) REFERENCES subject_dictionary(id),
    CONSTRAINT fk_c_grade_subject FOREIGN KEY (grade_subject_id) REFERENCES grade_subject(id),
    CONSTRAINT uk_curriculum_grade_subject_grade_level UNIQUE (grade_subject_id, grade_level),
    CONSTRAINT uk_curriculum_grade_subject UNIQUE (grade_level_id, subject_id)
);

CREATE INDEX idx_curriculum_grade_level ON curriculum(grade_level_id);
CREATE INDEX idx_curriculum_subject ON curriculum(subject_id);
CREATE INDEX idx_curriculum_active ON curriculum(is_active);

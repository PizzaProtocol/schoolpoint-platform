-- Grading context

CREATE TABLE course (
    id BIGSERIAL PRIMARY KEY,
    teacher_id BIGINT NOT NULL,
    subject_id BIGINT NOT NULL,
    scale_id BIGINT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_course_subject_teacher UNIQUE (subject_id, teacher_id),
    CONSTRAINT fk_c_teacher FOREIGN KEY (teacher_id) REFERENCES users(id),
    CONSTRAINT fk_c_subject FOREIGN KEY (subject_id) REFERENCES subject_dictionary(id),
    CONSTRAINT fk_c_scale FOREIGN KEY (scale_id) REFERENCES grade_scales(id)
);

CREATE INDEX idx_course_teacher ON course(teacher_id);
CREATE INDEX idx_course_subject ON course(subject_id);
CREATE INDEX idx_course_scale ON course(scale_id);

CREATE TABLE course_student (
    id BIGSERIAL PRIMARY KEY,
    course_id BIGINT NOT NULL,
    student_id BIGINT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    enrolled_at DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_course_student_course_student UNIQUE (course_id, student_id),
    CONSTRAINT fk_cs_course FOREIGN KEY (course_id) REFERENCES course(id),
    CONSTRAINT fk_cs_student FOREIGN KEY (student_id) REFERENCES student_profiles(user_id)
);

CREATE INDEX idx_course_student_course ON course_student(course_id);
CREATE INDEX idx_course_student_student ON course_student(student_id);
CREATE INDEX idx_course_student_active ON course_student(is_active);

CREATE TABLE grades (
    id BIGSERIAL PRIMARY KEY,
    course_id BIGINT NOT NULL,
    student_id BIGINT NOT NULL,
    created_by BIGINT NOT NULL,
    comment VARCHAR(1000),
    status VARCHAR(20) NOT NULL,
    grade_value_id BIGINT NOT NULL,
    lesson_date DATE NOT NULL,
    description VARCHAR(255),
    category VARCHAR(20) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT fk_g_course FOREIGN KEY (course_id) REFERENCES course(id),
    CONSTRAINT fk_g_student FOREIGN KEY (student_id) REFERENCES student_profiles(user_id),
    CONSTRAINT fk_g_created_by FOREIGN KEY (created_by) REFERENCES users(id),
    CONSTRAINT fk_g_grade_value FOREIGN KEY (grade_value_id) REFERENCES grade_values(id)
);

CREATE INDEX idx_grade_course ON grades(course_id);
CREATE INDEX idx_grade_student ON grades(student_id);
CREATE INDEX idx_grade_created_by ON grades(created_by);
CREATE INDEX idx_grade_value ON grades(grade_value_id);
CREATE INDEX idx_grade_status ON grades(status);
CREATE INDEX idx_grade_lesson_date ON grades(lesson_date);
CREATE INDEX idx_grade_category ON grades(category);

CREATE TABLE grade_rules (
    id BIGSERIAL PRIMARY KEY,
    grade_value INT NOT NULL,
    points INT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_by BIGINT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT fk_gr_created_by FOREIGN KEY (created_by) REFERENCES users(id)
);

CREATE INDEX idx_grade_rules_created_by ON grade_rules(created_by);
CREATE INDEX idx_grade_rules_active ON grade_rules(is_active);
CREATE INDEX idx_grade_rules_value ON grade_rules(grade_value);

-- Title & Gamification context

CREATE TABLE title_rarities (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(100) NOT NULL,
    name VARCHAR(255) NOT NULL,
    color VARCHAR(50),
    priority INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_title_rarities_code UNIQUE (code)
);

CREATE INDEX idx_title_rarities_code ON title_rarities(code);
CREATE INDEX idx_title_rarities_active ON title_rarities(is_active);
CREATE INDEX idx_title_rarities_priority ON title_rarities(priority);

CREATE TABLE student_titles (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(100) NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    rarity_id BIGINT NOT NULL,
    priority INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_student_titles_code UNIQUE (code),
    CONSTRAINT fk_st_rarity FOREIGN KEY (rarity_id) REFERENCES title_rarities(id)
);

CREATE INDEX idx_student_titles_code ON student_titles(code);
CREATE INDEX idx_student_titles_active ON student_titles(is_active);
CREATE INDEX idx_student_titles_rarity ON student_titles(rarity_id);
CREATE INDEX idx_student_titles_priority ON student_titles(priority);

CREATE TABLE student_title_history (
    id BIGSERIAL PRIMARY KEY,
    student_profile_id BIGINT NOT NULL,
    student_title_id BIGINT NOT NULL,
    earned_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_student_title_history_student_title UNIQUE (student_profile_id, student_title_id),
    CONSTRAINT fk_sth_student FOREIGN KEY (student_profile_id) REFERENCES student_profiles(user_id),
    CONSTRAINT fk_sth_title FOREIGN KEY (student_title_id) REFERENCES student_titles(id)
);

CREATE INDEX idx_student_title_history_student ON student_title_history(student_profile_id);
CREATE INDEX idx_student_title_history_title ON student_title_history(student_title_id);
CREATE INDEX idx_student_title_history_earned_at ON student_title_history(earned_at);

CREATE TABLE achievements (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(100) NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_achievements_code UNIQUE (code)
);

CREATE INDEX idx_achievements_code ON achievements(code);
CREATE INDEX idx_achievements_active ON achievements(is_active);

CREATE TABLE student_achievements (
    id BIGSERIAL PRIMARY KEY,
    student_profile_id BIGINT NOT NULL,
    achievement_id BIGINT NOT NULL,
    earned_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_student_achievement UNIQUE (student_profile_id, achievement_id),
    CONSTRAINT fk_sa_student FOREIGN KEY (student_profile_id) REFERENCES student_profiles(user_id),
    CONSTRAINT fk_sa_achievement FOREIGN KEY (achievement_id) REFERENCES achievements(id)
);

CREATE INDEX idx_student_achievements_student ON student_achievements(student_profile_id);
CREATE INDEX idx_student_achievements_achievement ON student_achievements(achievement_id);
CREATE INDEX idx_student_achievements_earned_at ON student_achievements(earned_at);

CREATE TABLE gamification_rewards (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(100) NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    reward_type VARCHAR(50) NOT NULL,
    rarity_id BIGINT,
    priority INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_gamification_rewards_code UNIQUE (code),
    CONSTRAINT fk_gmr_rarity FOREIGN KEY (rarity_id) REFERENCES title_rarities(id)
);

CREATE INDEX idx_gamification_rewards_code ON gamification_rewards(code);
CREATE INDEX idx_gamification_rewards_reward_type ON gamification_rewards(reward_type);
CREATE INDEX idx_gamification_rewards_active ON gamification_rewards(is_active);
CREATE INDEX idx_gamification_rewards_priority ON gamification_rewards(priority);

CREATE TABLE gamification_rules (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(100) NOT NULL,
    rule_type VARCHAR(50) NOT NULL,
    reward_id BIGINT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    priority INT NOT NULL DEFAULT 0,
    rule_config JSONB,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_gamification_rules_code UNIQUE (code),
    CONSTRAINT fk_gru_reward FOREIGN KEY (reward_id) REFERENCES gamification_rewards(id)
);

CREATE INDEX idx_gamification_rules_code ON gamification_rules(code);
CREATE INDEX idx_gamification_rules_rule_type ON gamification_rules(rule_type);
CREATE INDEX idx_gamification_rules_reward_id ON gamification_rules(reward_id);
CREATE INDEX idx_gamification_rules_active ON gamification_rules(is_active);
CREATE INDEX idx_gamification_rules_priority ON gamification_rules(priority);

CREATE TABLE student_rewards (
    id BIGSERIAL PRIMARY KEY,
    student_profile_id BIGINT NOT NULL,
    reward_id BIGINT NOT NULL,
    earned_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT fk_sr_student FOREIGN KEY (student_profile_id) REFERENCES student_profiles(user_id),
    CONSTRAINT fk_sr_reward FOREIGN KEY (reward_id) REFERENCES gamification_rewards(id)
);

CREATE INDEX idx_student_rewards_student_profile ON student_rewards(student_profile_id);
CREATE INDEX idx_student_rewards_reward ON student_rewards(reward_id);
CREATE INDEX idx_student_rewards_earned_at ON student_rewards(earned_at);

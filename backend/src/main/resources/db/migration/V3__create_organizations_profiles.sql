CREATE TABLE organizations (
    id UUID NOT NULL PRIMARY KEY,
    version BIGINT NOT NULL DEFAULT 0,
    name VARCHAR(100) NOT NULL,
    description VARCHAR(500),
    address VARCHAR(500),
    is_default BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMP NOT NULL,
    created_by_id BIGINT,
    created_by_username VARCHAR(30)
);

CREATE TABLE memberships (
    id UUID NOT NULL PRIMARY KEY,
    version BIGINT NOT NULL DEFAULT 0,
    user_id BIGINT NOT NULL,
    organization_id UUID NOT NULL,
    role VARCHAR(20) NOT NULL,
    status VARCHAR(20) NOT NULL,
    joined_at TIMESTAMP NOT NULL,
    role_changed_at TIMESTAMP,
    role_changed_by_username VARCHAR(30),
    status_changed_at TIMESTAMP,
    status_changed_by_username VARCHAR(30),
    CONSTRAINT uk_memberships_user_organization UNIQUE (user_id, organization_id)
);

CREATE TABLE invitations (
    id BIGSERIAL PRIMARY KEY,
    email VARCHAR(255) NOT NULL,
    type VARCHAR(20) NOT NULL,
    organization_id BIGINT NOT NULL,
    token VARCHAR(255) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    created_by_user_id BIGINT NOT NULL,
    created_by_username VARCHAR(30),
    message VARCHAR(1000),
    expires_at TIMESTAMP NOT NULL,
    accepted_at TIMESTAMP,
    declined_at TIMESTAMP,
    revoked_at TIMESTAMP,
    revoked_by_id BIGINT,
    revoked_by_username VARCHAR(30),
    accepted_by_user_id BIGINT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_invitations_token UNIQUE (token)
);

-- Profiles

CREATE TABLE student_profiles (
    user_id BIGINT NOT NULL PRIMARY KEY,
    class_id BIGINT,
    total_xp INT NOT NULL DEFAULT 0,
    level INT NOT NULL DEFAULT 1,
    current_streak INT NOT NULL DEFAULT 0,
    class_code VARCHAR(255),
    current_title_id BIGINT,
    onboarding_completed BOOLEAN NOT NULL DEFAULT false,
    starter_xp_granted BOOLEAN NOT NULL DEFAULT false,
    enrollment_date TIMESTAMP,
    onboarding_completed_at TIMESTAMP,
    onboarding_xp_earned INT,
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT fk_sp_user FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE teacher_profiles (
    user_id BIGINT NOT NULL PRIMARY KEY,
    specialization VARCHAR(100),
    experience_years INT,
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT fk_tp_user FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE parent_profiles (
    user_id BIGINT NOT NULL PRIMARY KEY,
    contact_notes TEXT,
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT fk_pp_user FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE parent_students (
    parent_profile_id BIGINT NOT NULL,
    student_profile_id BIGINT NOT NULL,
    relationship_type VARCHAR(20) NOT NULL,
    assigned_at TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT pk_parent_students PRIMARY KEY (parent_profile_id, student_profile_id),
    CONSTRAINT fk_ps_parent FOREIGN KEY (parent_profile_id) REFERENCES parent_profiles(user_id),
    CONSTRAINT fk_ps_student FOREIGN KEY (student_profile_id) REFERENCES student_profiles(user_id)
);

CREATE INDEX idx_parent_students_parent_id ON parent_students(parent_profile_id);
CREATE INDEX idx_parent_students_student_id ON parent_students(student_profile_id);

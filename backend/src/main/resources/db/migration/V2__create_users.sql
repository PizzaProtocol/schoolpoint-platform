CREATE TABLE users (
    id BIGSERIAL PRIMARY KEY,
    username VARCHAR(30) NOT NULL,
    email VARCHAR(255),
    email_verified BOOLEAN NOT NULL DEFAULT false,
    email_verified_at TIMESTAMP,
    email_verification_token VARCHAR(255),
    email_verification_expires_at TIMESTAMP,
    password_hash VARCHAR(255) NOT NULL,
    display_name VARCHAR(50) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
    gender VARCHAR(20),
    avatar_url VARCHAR(1000),
    deleted_at TIMESTAMP,
    status_changed_at TIMESTAMP,
    status_changed_by_id BIGINT,
    status_changed_by_username VARCHAR(30),
    status_changed_by_role VARCHAR(20),
    token_version BIGINT NOT NULL DEFAULT 0,
    password_changed_at TIMESTAMP,
    must_change_password BOOLEAN NOT NULL DEFAULT false,
    password_reset_token VARCHAR(255),
    password_reset_token_expires_at TIMESTAMP,
    bootstrap_account BOOLEAN NOT NULL DEFAULT false,
    last_login_at TIMESTAMP,
    last_login_ip VARCHAR(45),
    role_id BIGINT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_users_username UNIQUE (username),
    CONSTRAINT uk_users_email UNIQUE (email),
    CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles(id)
);

CREATE INDEX idx_users_status ON users(status);
CREATE INDEX idx_users_role_id ON users(role_id);

CREATE TABLE user_settings (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    language VARCHAR(8) NOT NULL DEFAULT 'ru',
    theme VARCHAR(16) NOT NULL DEFAULT 'dark',
    timezone VARCHAR(64) NOT NULL DEFAULT 'UTC',
    email_notifications_enabled BOOLEAN NOT NULL DEFAULT true,
    push_notifications_enabled BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uk_user_settings_user_id UNIQUE (user_id),
    CONSTRAINT fk_us_user FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE user_status_history (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    old_status VARCHAR(50),
    new_status VARCHAR(50) NOT NULL,
    reason VARCHAR(500),
    changed_by BIGINT,
    changed_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT fk_ush_user FOREIGN KEY (user_id) REFERENCES users(id),
    CONSTRAINT fk_ush_changed_by FOREIGN KEY (changed_by) REFERENCES users(id)
);

CREATE INDEX idx_user_status_history_user ON user_status_history(user_id);
CREATE INDEX idx_user_status_history_changed_at ON user_status_history(changed_at);

CREATE TABLE user_preferences (
    user_id BIGINT NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    language VARCHAR(8) NOT NULL DEFAULT 'EN',
    theme VARCHAR(10) NOT NULL DEFAULT 'SYSTEM',
    sidebar_collapsed BOOLEAN NOT NULL DEFAULT false,
    timezone VARCHAR(50) NOT NULL DEFAULT 'UTC',
    date_format VARCHAR(20) NOT NULL DEFAULT 'DD_MM_YYYY',
    time_format VARCHAR(12) NOT NULL DEFAULT 'FORMAT_24H',
    ui_density VARCHAR(20) NOT NULL DEFAULT 'COMFORTABLE',
    landing_page VARCHAR(30) NOT NULL DEFAULT 'DASHBOARD',
    accent_color VARCHAR(20) NOT NULL DEFAULT 'GREEN',
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT pk_user_preferences PRIMARY KEY (user_id),
    CONSTRAINT uk_user_preferences_user_id UNIQUE (user_id),
    CONSTRAINT fk_up_user FOREIGN KEY (user_id) REFERENCES users(id)
);

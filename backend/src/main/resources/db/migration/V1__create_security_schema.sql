CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE roles (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(50) NOT NULL,
    priority INT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_roles_code UNIQUE (code)
);

CREATE TABLE permissions (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(100) NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    category VARCHAR(100) NOT NULL,
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_permissions_code UNIQUE (code)
);

CREATE TABLE role_permissions (
    role_id BIGINT NOT NULL,
    permission_id BIGINT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT pk_role_permissions PRIMARY KEY (role_id, permission_id),
    CONSTRAINT fk_rp_role FOREIGN KEY (role_id) REFERENCES roles(id),
    CONSTRAINT fk_rp_permission FOREIGN KEY (permission_id) REFERENCES permissions(id)
);

CREATE TABLE permission_resources (
    id BIGSERIAL PRIMARY KEY,
    permission_id BIGINT NOT NULL,
    resource VARCHAR(500) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_pr_permission FOREIGN KEY (permission_id) REFERENCES permissions(id),
    CONSTRAINT uq_permission_resources UNIQUE (permission_id, resource)
);

CREATE TABLE permission_grantors (
    permission_id BIGINT NOT NULL,
    role_id BIGINT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT pk_permission_grantors PRIMARY KEY (permission_id, role_id),
    CONSTRAINT fk_pg_permission FOREIGN KEY (permission_id) REFERENCES permissions(id),
    CONSTRAINT fk_pg_role FOREIGN KEY (role_id) REFERENCES roles(id)
);

CREATE TABLE role_management_rules (
    manager_role_id BIGINT NOT NULL,
    target_role_id BIGINT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT pk_role_management_rules PRIMARY KEY (manager_role_id, target_role_id),
    CONSTRAINT fk_rmr_manager FOREIGN KEY (manager_role_id) REFERENCES roles(id),
    CONSTRAINT fk_rmr_target FOREIGN KEY (target_role_id) REFERENCES roles(id)
);

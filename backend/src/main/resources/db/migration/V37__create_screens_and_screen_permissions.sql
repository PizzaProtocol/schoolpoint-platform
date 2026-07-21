CREATE TABLE screens (
    id              BIGSERIAL,
    code            VARCHAR(100) NOT NULL,
    title_key       VARCHAR(255) NOT NULL,
    description_key VARCHAR(255),
    is_system       BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT pk_screens PRIMARY KEY (id),
    CONSTRAINT uk_screens_code UNIQUE (code),
    CONSTRAINT ck_screens_code_not_empty CHECK (trim(code) <> ''),
    CONSTRAINT ck_screens_title_key_not_empty CHECK (trim(title_key) <> '')
);

CREATE TABLE screen_permissions (
    id            BIGSERIAL,
    screen_id     BIGINT    NOT NULL,
    permission_id BIGINT    NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT pk_screen_permissions              PRIMARY KEY (id),
    CONSTRAINT uk_screen_permissions_screen_permission UNIQUE (screen_id, permission_id),
    CONSTRAINT fk_screen_permissions_screen       FOREIGN KEY (screen_id)     REFERENCES screens(id)     ON DELETE CASCADE,
    CONSTRAINT fk_screen_permissions_permission   FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
);

CREATE INDEX idx_screen_permissions_permission ON screen_permissions(permission_id);

ALTER TABLE navigation_items
    ADD COLUMN screen_id BIGINT,
    ADD CONSTRAINT fk_nav_items_screen FOREIGN KEY (screen_id) REFERENCES screens(id) ON DELETE SET NULL;

CREATE INDEX idx_nav_items_screen ON navigation_items(screen_id);

INSERT INTO screens (code, title_key, is_system) VALUES
    ('DASHBOARD',        'screen.dashboard',        TRUE),
    ('MY_DASHBOARD',     'screen.my_dashboard',     TRUE),
    ('SYS_DASHBOARD',    'screen.sys_dashboard',    TRUE),
    ('USERS',            'screen.users',            TRUE),
    ('ROLES',            'screen.roles',            TRUE),
    ('ROLE_ASSIGNMENT',  'screen.role_assignment',  TRUE),
    ('PERMISSIONS',      'screen.permissions',      TRUE),
    ('REFERENCE_SUBJECTS', 'screen.reference_subjects', TRUE),
    ('REFERENCE_SCHOOLS',  'screen.reference_schools',  TRUE),
    ('REFERENCE_GRADES',   'screen.reference_grades',   TRUE),
    ('AUDIT',            'screen.audit',            TRUE),
    ('SETTINGS',         'screen.settings',         TRUE);

UPDATE navigation_items
SET screen_id = (SELECT id FROM screens WHERE code = screen_code)
WHERE screen_code IS NOT NULL;

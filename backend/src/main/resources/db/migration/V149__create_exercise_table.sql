-- Create exercise table for the exercise library
CREATE TABLE exercise (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(50) NOT NULL UNIQUE,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    exercise_type VARCHAR(30) NOT NULL,
    difficulty VARCHAR(20),
    base_points INTEGER,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    topic_id BIGINT,
    usage_count INTEGER NOT NULL DEFAULT 0,
    content JSONB,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    created_by BIGINT NOT NULL,
    updated_by BIGINT NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    deleted_at TIMESTAMP,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE
);

-- Indexes for exercise
CREATE INDEX idx_exercise_code ON exercise(code);
CREATE INDEX idx_exercise_type ON exercise(exercise_type);
CREATE INDEX idx_exercise_status ON exercise(status);
CREATE INDEX idx_exercise_topic ON exercise(topic_id);
CREATE INDEX idx_exercise_deleted ON exercise(is_deleted);

-- Add exercise_id FK to activity table
ALTER TABLE activity ADD COLUMN exercise_id BIGINT;
ALTER TABLE activity ADD CONSTRAINT fk_activity_exercise FOREIGN KEY (exercise_id) REFERENCES exercise(id);
CREATE INDEX idx_activity_exercise ON activity(exercise_id);

-- Seed EXERCISE permissions
INSERT INTO permissions (code, name, short_description, long_description, category, domain, active, assignable, created_at, updated_at)
SELECT v.code, v.name, v.short_desc, v.long_desc, v.category, v.domain::permission_domain, true, true, NOW(), NOW()
FROM (VALUES
    ('EXERCISE_VIEW',    'Просмотр упражнений',       'Просмотр библиотеки упражнений',               'Позволяет просматривать список и содержимое упражнений.',               'CONTENT', 'CURRICULUM'),
    ('EXERCISE_CREATE',  'Создание упражнений',        'Создание новых упражнений',                   'Позволяет создавать новые упражнения в библиотеке.',                      'CONTENT', 'CURRICULUM'),
    ('EXERCISE_EDIT',    'Редактирование упражнений',  'Изменение упражнений',                       'Позволяет изменять содержание и настройки существующих упражнений.',       'CONTENT', 'CURRICULUM'),
    ('EXERCISE_DELETE',  'Удаление упражнений',        'Удаление упражнений',                        'Позволяет удалять упражнения из библиотеки.',                            'CONTENT', 'CURRICULUM'),
    ('EXERCISE_PUBLISH', 'Публикация упражнений',      'Публикация упражнений для обучающихся',       'Позволяет публиковать черновики упражнений.',                            'CONTENT', 'CURRICULUM'),
    ('EXERCISE_ARCHIVE', 'Архивация упражнений',       'Архивация упражнений',                       'Позволяет переводить упражнения в архив.',                               'CONTENT', 'CURRICULUM'),
    ('EXERCISE_RESTORE', 'Восстановление упражнений',  'Восстановление упражнений из архива',        'Позволяет восстанавливать ранее заархивированные упражнения.',            'CONTENT', 'CURRICULUM')
) AS v(code, name, short_desc, long_desc, category, domain)
WHERE NOT EXISTS (SELECT 1 FROM permissions p WHERE p.code = v.code);

-- Assign EXERCISE permissions to ADMIN role
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.code = 'ADMIN' AND p.code LIKE 'EXERCISE_%'
ON CONFLICT DO NOTHING;

-- Assign EXERCISE permissions to TEACHER role
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.code = 'TEACHER' AND p.code LIKE 'EXERCISE_%'
ON CONFLICT DO NOTHING;

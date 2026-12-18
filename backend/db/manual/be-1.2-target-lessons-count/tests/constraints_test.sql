-- =============================================================================
-- BE-1.4: Тесты CHECK-констрейнтов на уровне БД
-- Требования:
--   users.default_lessons_per_topic  -> отклоняет 0, 51, NULL (NOT NULL)
--   topic.target_lessons_count        -> отклоняет 0, 51, принимает NULL
-- Запуск на тестовой КОПИИ БД (не на dev!):
--   createdb -h localhost -U postgres -T schoolpoint schoolpoint_test_be14
--   psql -v ON_ERROR_STOP=1 -h localhost -U postgres -d schoolpoint_test_be14 -f constraints_test.sql
--   dropdb -h localhost -U postgres schoolpoint_test_be14
-- Все изменения откатываются через ROLLBACK, данных в БД не остаётся.
-- =============================================================================

\set ON_ERROR_STOP on
\echo '--- BE-1.4: запуск тестов CHECK-констрейнтов ---'

BEGIN;

-- ── Вспомогательная иерархия для вставки в topic ──
DO $$
DECLARE
    r_id BIGINT;
    u_id BIGINT;
    es_id BIGINT;
    gl_id BIGINT;
    st_id BIGINT;
    subj_id BIGINT;
    prog_id BIGINT;
    pg_id BIGINT;
    pgs_id BIGINT;
BEGIN
    -- роль
    INSERT INTO roles (code, name_key, description_key)
    VALUES ('role_be14_test', 'role.be14.test', 'Role BE14 test') RETURNING id INTO r_id;

    -- пользователь (default_lessons_per_topic получит дефолт 5)
    INSERT INTO users (username, password_hash, display_name, status, role_id)
    VALUES ('user_be14_test', '$2a$10$dummyhash', 'BE14 Test User', 'ACTIVE', r_id)
    RETURNING id INTO u_id;

    -- образование
    INSERT INTO education_system (code, name, created_by, updated_by)
    VALUES ('ES_BE14', 'Education System BE14', u_id, u_id) RETURNING id INTO es_id;

    -- класс (уникальный level и code, т.к. в шаблоне уже есть строки)
    INSERT INTO grade_level (code, name, level, is_active, created_by, updated_by)
    VALUES ('GL_BE14_TEST', 'Grade 1 BE14 Test', 99999, true, u_id, u_id) RETURNING id INTO gl_id;

    -- тип предмета (уникальный code и sort_order)
    INSERT INTO subject_type (code, name, sort_order, name_key, education_system_id, created_by, updated_by)
    VALUES ('ST_BE14_TEST', 'Subject Type BE14 Test', 99999, 'subject_type.be14.test', es_id, u_id, u_id)
    RETURNING id INTO st_id;

    -- предмет (уникальный name_key)
    INSERT INTO subject_dictionary (name, subject_type_id, sort_order, name_key)
    VALUES ('Math BE14 Test', st_id, 99999, 'subject.math.be14.test') RETURNING id INTO subj_id;

    -- программа
    INSERT INTO education_program (title, current_version, created_by, updated_by, education_system_id)
    VALUES ('Program BE14 Test', 1, u_id, u_id, es_id) RETURNING id INTO prog_id;

    -- программа+класс
    INSERT INTO program_grade (program_id, grade_level_id, created_by, updated_by)
    VALUES (prog_id, gl_id, u_id, u_id) RETURNING id INTO pg_id;

    -- программа+класс+предмет
    INSERT INTO program_grade_subject (program_grade_id, subject_id, created_by, updated_by)
    VALUES (pg_id, subj_id, u_id, u_id) RETURNING id INTO pgs_id;

    -- тема (target_lessons_count = NULL по дефолту)
    INSERT INTO topic (
        program_grade_subject_id, code, title, sort_order, status, visibility_scope,
        current_version, is_deleted, version, created_by, updated_by, created_at, updated_at
    )
    VALUES (pgs_id, 'TOPIC_BE14', 'Topic BE14', 1, 'DRAFT', 'PRIVATE',
            1, false, 0, u_id, u_id, NOW(), NOW());
END $$;

-- ── users.default_lessons_per_topic ──
-- 0 -> ожидаем check_violation (23514)
DO $$
BEGIN
    INSERT INTO users (username, password_hash, display_name, status, role_id, default_lessons_per_topic)
    SELECT 'user_be14_d0', '$2a$10$dummyhash', 'X', 'ACTIVE', id, 0 FROM roles WHERE code = 'role_be14_test';
    RAISE EXCEPTION 'Ожидалось нарушение CHECK для default_lessons_per_topic = 0, но вставка прошла';
EXCEPTION WHEN SQLSTATE '23514' THEN
    -- ожидаемое ограничение
END $$;

-- 51 -> ожидаем check_violation (23514)
DO $$
BEGIN
    INSERT INTO users (username, password_hash, display_name, status, role_id, default_lessons_per_topic)
    SELECT 'user_be14_d51', '$2a$10$dummyhash', 'X', 'ACTIVE', id, 51 FROM roles WHERE code = 'role_be14_test';
    RAISE EXCEPTION 'Ожидалось нарушение CHECK для default_lessons_per_topic = 51, но вставка прошла';
EXCEPTION WHEN SQLSTATE '23514' THEN
    -- ожидаемое ограничение
END $$;

-- NULL -> ожидаем not_null_violation (23502)
DO $$
BEGIN
    INSERT INTO users (username, password_hash, display_name, status, role_id, default_lessons_per_topic)
    SELECT 'user_be14_dnull', '$2a$10$dummyhash', 'X', 'ACTIVE', id, NULL FROM roles WHERE code = 'role_be14_test';
    RAISE EXCEPTION 'Ожидалось нарушение NOT NULL для default_lessons_per_topic, но вставка прошла';
EXCEPTION WHEN SQLSTATE '23502' THEN
    -- ожидаемое ограничение
END $$;

-- 1 и 50 -> принимаются
INSERT INTO users (username, password_hash, display_name, status, role_id, default_lessons_per_topic)
SELECT 'user_be14_d1', '$2a$10$dummyhash', 'X', 'ACTIVE', id, 1 FROM roles WHERE code = 'role_be14_test';
INSERT INTO users (username, password_hash, display_name, status, role_id, default_lessons_per_topic)
SELECT 'user_be14_d50', '$2a$10$dummyhash', 'X', 'ACTIVE', id, 50 FROM roles WHERE code = 'role_be14_test';

-- ── topic.target_lessons_count ──
-- 0 -> ожидаем check_violation (23514)
DO $$
DECLARE
    pgs BIGINT;
BEGIN
    SELECT id INTO pgs FROM program_grade_subject LIMIT 1;
    INSERT INTO topic (
        program_grade_subject_id, code, title, sort_order, status, visibility_scope,
        current_version, is_deleted, version, created_by, updated_by, created_at, updated_at,
        target_lessons_count
    )
    VALUES (pgs, 'TOPIC_BE14_T0', 'Topic T0', 1, 'DRAFT', 'PRIVATE',
            1, false, 0, 1, 1, NOW(), NOW(), 0);
    RAISE EXCEPTION 'Ожидалось нарушение CHECK для target_lessons_count = 0, но вставка прошла';
EXCEPTION WHEN SQLSTATE '23514' THEN
    -- ожидаемое ограничение
END $$;

-- 51 -> ожидаем check_violation (23514)
DO $$
DECLARE
    pgs BIGINT;
BEGIN
    SELECT id INTO pgs FROM program_grade_subject LIMIT 1;
    INSERT INTO topic (
        program_grade_subject_id, code, title, sort_order, status, visibility_scope,
        current_version, is_deleted, version, created_by, updated_by, created_at, updated_at,
        target_lessons_count
    )
    VALUES (pgs, 'TOPIC_BE14_T51', 'Topic T51', 1, 'DRAFT', 'PRIVATE',
            1, false, 0, 1, 1, NOW(), NOW(), 51);
    RAISE EXCEPTION 'Ожидалось нарушение CHECK для target_lessons_count = 51, но вставка прошла';
EXCEPTION WHEN SQLSTATE '23514' THEN
    -- ожидаемое ограничение
END $$;

-- NULL -> принимается (nullable)
DO $$
DECLARE
    pgs BIGINT;
BEGIN
    SELECT id INTO pgs FROM program_grade_subject LIMIT 1;
    INSERT INTO topic (
        program_grade_subject_id, code, title, sort_order, status, visibility_scope,
        current_version, is_deleted, version, created_by, updated_by, created_at, updated_at,
        target_lessons_count
    )
    VALUES (pgs, 'TOPIC_BE14_TNULL', 'Topic TNULL', 1, 'DRAFT', 'PRIVATE',
            1, false, 0, 1, 1, NOW(), NOW(), NULL);
END $$;

-- 1 и 50 -> принимаются
DO $$
DECLARE
    pgs BIGINT;
BEGIN
    SELECT id INTO pgs FROM program_grade_subject LIMIT 1;
    INSERT INTO topic (
        program_grade_subject_id, code, title, sort_order, status, visibility_scope,
        current_version, is_deleted, version, created_by, updated_by, created_at, updated_at,
        target_lessons_count
    )
    VALUES (pgs, 'TOPIC_BE14_T1', 'Topic T1', 1, 'DRAFT', 'PRIVATE',
            1, false, 0, 1, 1, NOW(), NOW(), 1);
    INSERT INTO topic (
        program_grade_subject_id, code, title, sort_order, status, visibility_scope,
        current_version, is_deleted, version, created_by, updated_by, created_at, updated_at,
        target_lessons_count
    )
    VALUES (pgs, 'TOPIC_BE14_T50', 'Topic T50', 1, 'DRAFT', 'PRIVATE',
            1, false, 0, 1, 1, NOW(), NOW(), 50);
END $$;

ROLLBACK;

\echo 'ВСЕ ТЕСТЫ ПРОЙДЕНЫ'

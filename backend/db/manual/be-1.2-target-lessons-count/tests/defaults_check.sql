-- =============================================================================
-- BE-1.3: Проверка дефолтов на существующих данных
-- Требование: все существующие пользователи имеют default_lessons_per_topic = 5,
--             все существующие темы имеют target_lessons_count IS NULL.
-- Запуск: psql -h localhost -U postgres -d schoolpoint -f defaults_check.sql
-- (только чтение; не изменяет данные и не модифицирует V228/V229)
-- =============================================================================

\echo '--- BE-1.3: проверка дефолтов на существующих данных ---'

-- 1. Сколько всего пользователей
SELECT COUNT(*) AS users_total FROM users;

-- 2. Пользователей с default_lessons_per_topic, отличным от 5 (ожидаемо 0)
SELECT COUNT(*) AS users_not_default_5
FROM users
WHERE default_lessons_per_topic IS DISTINCT FROM 5;

-- 3. Сколько всего тем
SELECT COUNT(*) AS topics_total FROM topic;

-- 4. Тем с target_lessons_count NOT NULL (ожидаемо 0)
SELECT COUNT(*) AS topics_target_not_null
FROM topic
WHERE target_lessons_count IS NOT NULL;

-- 5. Проверка дефолта колонки users.default_lessons_per_topic через information_schema
SELECT
    column_name,
    column_default,
    is_nullable
FROM information_schema.columns
WHERE table_name = 'users'
  AND column_name = 'default_lessons_per_topic';

-- 6. Проверка дефолта колонки topic.target_lessons_count через information_schema
SELECT
    column_name,
    column_default,
    is_nullable
FROM information_schema.columns
WHERE table_name = 'topic'
  AND column_name = 'target_lessons_count';

-- 7. Проверка存在 CHECK-констрейнтов
SELECT conname, pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE conrelid IN ('users'::regclass, 'topic'::regclass)
  AND contype = 'c'
ORDER BY conname;

\echo '--- BE-1.3: проверка завершена ---'

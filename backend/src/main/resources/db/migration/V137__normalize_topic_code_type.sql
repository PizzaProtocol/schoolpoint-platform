-- Защитная нормализация типа topic.code.
-- В ранних dev-базах колонка могла остаться bytea (не через Flyway),
-- что ломает поиск: lower(topic.code) → "function lower(bytea) does not exist" → HTTP 500.
-- На корректных схемах (topic.code = VARCHAR) миграция является no-op.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'topic'
          AND column_name = 'code'
          AND data_type = 'bytea'
    ) THEN
        ALTER TABLE topic
            ALTER COLUMN code TYPE VARCHAR(50)
            USING convert_from(code, 'UTF8');
    END IF;
END $$;

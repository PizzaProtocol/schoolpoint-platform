-- Очистка таблиц аудита для повторного тестирования
-- Внимание: удаляет все данные!

TRUNCATE TABLE audit_events RESTART IDENTITY CASCADE;
TRUNCATE TABLE audit_hash_chain_state RESTART IDENTITY CASCADE;

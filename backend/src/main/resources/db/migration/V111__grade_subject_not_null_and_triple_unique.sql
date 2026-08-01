-- =============================================================
-- V111: GradeSubject — program_id NOT NULL + triple unique
-- =============================================================
--
-- Изменения:
--   1. program_id становится обязательным (NOT NULL).
--   2. Уникальность (subject_id, grade_id) → (program_id, subject_id, grade_id).
--   3. Удаляем legacy-ограничение uk_grade_subject_grade_subject_code.
-- =============================================================

-- 1. Удаляем записи с program_id IS NULL (некорректные данные)
DELETE FROM grade_subject WHERE program_id IS NULL;

-- 2. Делаем program_id обязательным
ALTER TABLE grade_subject ALTER COLUMN program_id SET NOT NULL;

-- 3. Удаляем старый частичный уникальный индекс (subject_id, grade_id)
DROP INDEX IF EXISTS uq_grade_subject_subject_grade_active;

-- 4. Создаём новый частичный уникальный индекс (program_id, subject_id, grade_id)
CREATE UNIQUE INDEX IF NOT EXISTS uq_grade_subject_program_subject_grade_active
    ON grade_subject (program_id, subject_id, grade_id)
    WHERE is_deleted = false;

-- 5. Удаляем legacy-ограничение (grade_id, subject_id, program), где program — VARCHAR
ALTER TABLE grade_subject DROP CONSTRAINT IF EXISTS uk_grade_subject_grade_subject_code;

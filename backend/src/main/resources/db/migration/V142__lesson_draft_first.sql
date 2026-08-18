-- Draft-first Lesson: title становится nullable (Draft может не иметь названия).
-- code / sort_order / status остаются NOT NULL — их владеет backend.
ALTER TABLE lesson
    ALTER COLUMN title DROP NOT NULL;

-- Генерация технического кода урока backend-ом (формат LES-000001).
CREATE SEQUENCE IF NOT EXISTS lesson_code_seq START WITH 1 INCREMENT BY 1;

-- Инициализация последовательности относительно существующих LES-кодов:
-- setval(..., max + 1, false) → следующий nextval = max + 1 (при пустой
-- таблице — 1). is_called = false хранит «следующее выдаваемое значение»,
-- а не последнее использованное, и это единственный способ передать 0..1
-- (Postgres отвергает setval(seq, 0) и setval(seq, 0, false) как out of bounds:
-- минимальный номер ascending-последовательности = 1).
-- legacy-коды (не LES-NNNNNN) не парсятся — это ожидаемо: формат новый.
SELECT setval(
    'lesson_code_seq',
    COALESCE(
        (SELECT MAX(SUBSTRING(code FROM 5)::BIGINT)
           FROM lesson
          WHERE code ~ '^LES-[0-9]+$'),
        0
    ) + 1,
    false
);
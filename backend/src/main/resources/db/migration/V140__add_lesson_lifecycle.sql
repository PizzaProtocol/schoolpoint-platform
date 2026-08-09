-- RFC: docs/LESSON_DOCUMENT_RFC.md — R4/archive invariant.
-- lesson.status: lifecycle агрегата (DRAFT | PUBLISHED | ARCHIVED).
-- published_version НЕ обнуляется при архивировании: строка lesson_document PUBLISHED
-- остаётся immutable историческим снапшотом; ARCHIVED лишь блокирует
-- student-facing rendering и edit/publish операции.

ALTER TABLE lesson
    ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'DRAFT';

CREATE INDEX idx_lesson_status
    ON lesson (status)
    WHERE is_deleted = FALSE;

-- Аудированный backfill legacy-строк:
-- Lesson.publish() (V118→V121 era) НЕ инкрементит версию и не создаёт версифицированный
-- документ; published_version != NULL означает наличие опубликованной версии.
-- Уроки, помеченные удалёнными, не трогаем (исключены по is_deleted).
-- Проверка перед миграцией (audit_phase0): количество legacy PUBLISHED:
--   SELECT count(*) FROM lesson WHERE published_version IS NOT NULL AND is_deleted = FALSE;
UPDATE lesson
SET status = 'PUBLISHED'
WHERE published_version IS NOT NULL
  AND is_deleted = FALSE;
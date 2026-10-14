-- =============================================================================
-- V195: Lesson Editor State — общая панель документов (PDF + EPUB)
-- =============================================================================
-- Расширяет lesson_editor_state (V194) для общей панели документов:
--   - expanded_block_kind ('PDF' | 'EPUB', NULL = legacy) — дискриминатор
--     активного документа. Один активный документ на (user, lesson):
--     открытие одного вида закрывает другой (enforced в сервисе,
--     last-wins внутри пользователя, как и раньше);
--   - expanded_epub_block_id (UUID-строка, NULL) — id EPUB-блока,
--     открытого в панели;
--   - epub_location (VARCHAR(2048), NULL) — персональный прогресс чтения
--     EPUB (CFI/href + позиция; формат владеет frontend, backend хранит
--     как opaque-строку с лимитом длины). НЕ в lesson_document (ADR-011).
--
-- Совместимость (условие Approval Gate):
--   - expanded_pdf_block_id НЕ трогается: существующие строки читаются
--     как раньше (kind NULL + pdf id = открыт PDF; оба NULL = закрыто);
--   - backfill не нужен (lazy default, как V194/V191): новые колонки NULL
--     означают «EPUB не открывался / прогресса нет»;
--   - API аддитивно: старые клиенты шлют только expandedPdfBlockId и
--     получают прежний ответ + null в новых полях.
--
-- Обратимость (ручной rollback, проект использует forward-only Flyway):
--   DOWN = ALTER TABLE lesson_editor_state
--            DROP CONSTRAINT chk_lesson_editor_state_block_kind,
--            DROP CONSTRAINT chk_lesson_editor_state_epub_block_id,
--            DROP COLUMN expanded_block_kind,
--            DROP COLUMN expanded_epub_block_id,
--            DROP COLUMN epub_location;
--   Потеря данных при rollback: только EPUB-состояние (PDF-колонка
--   не затрагивается). Повторный прогон UP после DOWN безопасен
--   (все ADD — к отсутствующим колонкам; при частично применённой
--   миграции Flyway считает версию failed и не помечает applied).
-- =============================================================================

ALTER TABLE lesson_editor_state
    ADD COLUMN expanded_block_kind VARCHAR(16) NULL,
    ADD COLUMN expanded_epub_block_id VARCHAR(36) NULL,
    ADD COLUMN epub_location VARCHAR(2048) NULL;

ALTER TABLE lesson_editor_state
    ADD CONSTRAINT chk_lesson_editor_state_block_kind
    CHECK (expanded_block_kind IS NULL
        OR expanded_block_kind IN ('PDF', 'EPUB'));

ALTER TABLE lesson_editor_state
    ADD CONSTRAINT chk_lesson_editor_state_epub_block_id
    CHECK (expanded_epub_block_id IS NULL
        OR expanded_epub_block_id ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$');

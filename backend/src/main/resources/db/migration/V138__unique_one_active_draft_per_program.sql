-- ADR-014 Copy-on-Write: уникальное ограничение на один активный Draft на программу.
-- Гарантирует, что не может быть двух активных черновиков для одной опубликованной программы.
-- Страховка на уровне БД поверх pessimistic lock в findActiveDraftForUpdate.

CREATE UNIQUE INDEX uq_one_active_draft_per_program
    ON education_program(copied_from_program_id)
    WHERE published_version IS NULL
      AND is_deleted = FALSE
      AND is_archived = FALSE;

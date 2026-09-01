-- Vxxx__add_topic_icon_key.sql
-- Миграция для добавления поля icon_key в таблицу topics
-- Поле необязательное (NULL) для обратной совместимости

ALTER TABLE topics ADD COLUMN icon_key VARCHAR(64) NULL;

-- Опционально: добавить комментарий к колонке
COMMENT ON COLUMN topics.icon_key IS 'Ключ иконки темы (calculator, numbers, geometry, reading, writing, science, puzzle, idea)';
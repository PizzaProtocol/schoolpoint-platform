# BE-1.2 — target_lessons_count

## V229 / U229
Добавляет `topic.target_lessons_count INT NULL` с CHECK-констрейнтом
`chk_topics_target_lessons_count_range` (NULL или 1..50).

Применена с `outOfOrder=true`, так как в истории Flyway есть версия
`2024.12.04.03`, которая старше `229`.

## Ручной откат
Flyway Community не выполняет U-файлы автоматически. Откат выполняется вручную:

    psql -h localhost -U postgres -d schoolpoint -f U229__add_target_lessons_count_to_topics.sql

Затем удалите запись из истории, иначе при следующем запуске Flyway попытается
применить V229 снова:

    DELETE FROM flyway_schema_history WHERE version = '229';

Таблица называется `topic` (единственное число).

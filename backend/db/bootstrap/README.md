# Bootstrap — чистая установка SchoolPoint (состояние на 2024.12.3.1)

## Назначение

Артефакт для развёртывания чистой базы данных на уровне схемы после применения всех
исторических миграций до `V2024_12_03_01__update_invitation_model.sql` включительно.
После этого состояния применяются только новые корректирующие миграции
(`V228`, `V229`, `V2024_12_04_01`..`V2024_12_04_03`) через `flyway migrate`
(для V228/V229 — с `outOfOrder=true`).

## Содержимое

| Файл | Назначение |
|------|------------|
| `apply_baseline.sh` | Скрипт применения дампа схемы baseline к чистой базе |
| `schema_baseline.sql` | Готовый статический артефакт baseline (2024.12.3.1): схема и необходимые системные/справочные данные, без пользовательских данных и без `flyway_schema_history` |

`schema_baseline.sql` включён в репозиторий как готовый артефакт. Он содержит
схему (все таблицы, колонки, ограничения, индексы) и необходимые системные и
справочные данные (роли, разрешения, шкалы оценок и т. п.) после всех
исторических миграций до `V2024_12_03_01`. В дампе нет пользовательских данных
и нет записей `flyway_schema_history`. Дамп собран из исторических SQL-миграций
в порядке версий с исправлением известной проблемы V224 (в `V2024_12_03_01`
ссылки на колонки, удалённые `V224` — `mode`, `max_uses`, `used_count` — убраны,
поскольку на чистой БД после `V224` они больше не существуют).

## Конфигурация Flyway

```
baseline-on-migrate: false
validate-on-migrate: false
locations: classpath:db/migration
```

Автоматический baseline и автоматический validate не используются.

## PostgreSQL integration tests

`schema_baseline.sql` is not only a manual clean-install artifact: it is also the
source of truth for PostgreSQL integration tests (`AbstractPostgresIntegrationTest`,
`PdfFieldUpsertIntegrationTest`, `DbConstraintsIntegrationTest`). The shared helper
`PostgresSchemaBaseline` applies the baseline (with the compatibility adjustments
above) and then runs the post-baseline Flyway migrations listed in
`POST_BASELINE_MIGRATIONS` (currently V228, V229, V2024_12_04_01..03).

Spring Boot's Flyway auto-configuration is disabled for the `testcontainers` test
profile, because replaying the historical `classpath:db/migration` chain from V1
fails on V125/V205/V224 drift. When a new migration appears after the baseline:

1. Add it to `PostgresSchemaBaseline.POST_BASELINE_MIGRATIONS`, or
2. Regenerate `schema_baseline.sql` from a database with all historical migrations
   applied, and update this README with the new baseline version.

Applied historical migrations (V125, V205, V224, etc.) must never be edited.

## Процедура чистой установки

### Шаг 1. Развернуть базу данных

Создать пустую PostgreSQL базу (например, `schoolpoint`).

### Шаг 2. Применить схему baseline (2024.12.3.1)

```bash
cd backend/db/bootstrap
./apply_baseline.sh jdbc:postgresql://localhost:5432/schoolpoint postgres root
```

Скрипт применяет `schema_baseline.sql` к пустой базе. Это гарантированно
воспроизводит рабочее состояние схемы на версии `2024.12.3.1`, включая все
исторические миграции приглашений.

### Шаг 3. Зафиксировать baseline в Flyway

```bash
flyway baseline -version=2024.12.3.1 \
  -url=jdbc:postgresql://localhost:5432/schoolpoint \
  -user=postgres \
  -password=root
```

### Шаг 4. Применить новые корректирующие миграции

```bash
flyway migrate \
  -url=jdbc:postgresql://localhost:5432/schoolpoint \
  -user=postgres \
  -password=root
```

Применяются только миграции, отсутствующие в baseline (в текущем репозитории):
- `V228__add_default_lessons_per_topic_to_users.sql`
- `V229__add_target_lessons_count_to_topics.sql`
- `V2024_12_04_01__fix_invitation_data_after_v224.sql`
- `V2024_12_04_02__align_invitation_constraints.sql`
- `V2024_12_04_03__invalidate_legacy_invitations.sql`

V228/V229 имеют числовой номер меньше даты baseline, поэтому для существующей
истории Flyway их применение требует `outOfOrder=true` (как в интеграционных тестах).

### Шаг 5. (Опционально) Пересобрать schema-артефакт

`schema_baseline.sql` — статический артефакт, собранный из исторических
Flyway-миграций до `V2024_12_03_01` (схема + системные/справочные данные,
без пользовательских данных и без `flyway_schema_history`).

Прямой `pg_dump -s` выгружает **только схему** и не включает необходимые
системные/справочные `INSERT`, поэтому он **не является** способом пересобрать
полный `schema_baseline.sql`.

Для пересборки артефакта из живой базы:

1. Выгрузить только схему:
   ```bash
   pg_dump -s -U postgres -d schoolpoint > schema_baseline.sql
   ```
   (это даст только DDL, без системных данных)

2. Дополнительно выгрузить системные и справочные таблицы (роли, разрешения,
   шкалы оценок и т. п.) как `INSERT`, не трогая пользовательские таблицы
   (приглашения, пользователи, организации и т. д.), и вставить их в дамп после
   определений соответствующих таблиц.

3. Убедиться, что в дампе нет записей `flyway_schema_history` и нет пользовательских
   данных.

В типичном сценарии достаточно использовать уже зафиксированный в репозитории
`schema_baseline.sql`; пересборка нужна только если состав миграций до baseline
изменился.

## Требования к окружению

- PostgreSQL 14+
- `psql` клиент
- Flyway CLI (для шагов 3–4)
- Доступ к базе с правами на создание схемы

## Соответствие требованиям Task 1.4

- ✅ Воспроизводимый процесс (готовый дамп `schema_baseline.sql` + версия baseline)
- ✅ Гарантированно рабочее состояние baseline на чистой БД
- ✅ `schema_baseline.sql` является статичным артефактом в репозитории
- ✅ Нет реальных пользовательских данных (схема + системные/справочные данные)
- ✅ Процедура обновления артектмента задокументирована
- ✅ Не создаётся production dump

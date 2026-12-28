# Flyway Migration Best Practices

## Правило №1: НИКОГДА не изменять уже примененные migration

**Запрещено:**
- Редактировать существующие файлы migration (V1, V2, ... V31, V32 и т.д.)
- Изменять SQL в migration после того как они были применены в БД
- Перезаписывать migration файлы, даже если в них ошибка

**Почему?**
- Flyway хранит checksum каждого примененного migration в таблице `flyway_schema_history`
- При изменении файла migration его checksum изменится
- Flyway при валидации обнаружит несоответствие и упадет с ошибкой:
  ```
  Validate failed: Migrations have failed validation
  Migration checksum mismatch for migration version X
  ```
- Это защитный механизм, который предотвращает неконсистентность схемы

## Правило №2: Все изменения схемы - только через новые migration

**Правильный подход:**
Если нужно изменить схему (добавить колонку, изменить тип, создать индекс):
1. Создайте НОВЫЙ migration файл со следующим номером
2. Например, если последний - V32, создайте V33
3. Примеры:
   - `V33__add_user_last_login_column.sql`
   - `V34__increase_avatar_url_length.sql`
   - `V35__add_index_to_onboarding_questions.sql`

**Пример правильного workflow:**
```
# Хотим добавить колонку phone_number в users
# НЕЛЬЗЯ: редактировать V28 или V32
# ПРАВИЛЬНО:

1. Создать: src/main/resources/db/migration/V33__add_phone_number_to_users.sql
   Content:
   ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_number VARCHAR(20);

2. Запустить приложение
3. Flyway автоматически применит V33
4. Готово!
```

## Правило №3: Для DEV окружения - используйте reset script

Если нужно полностью очистить schema и начать с нуля:

```bash
# 1. Остановите приложение
# 2. Выполните:
psql -U postgres -d schoolpoint -f scripts/reset-dev-db.sql

# 3. Запустите приложение
./mvnw spring-boot:run
```

**ВАЖНО:** Этот script удаляет ВСЕ данные! Используйте только в development!

## Правило №4: Для PROD окружения - никогда не сбрасывайте schema

В production:
- Никогда не удаляйте `flyway_schema_history`
- Никогда не используйте `DROP SCHEMA`
- Если нужно исправить migration, создайте новый migration файл
- Если migration уже применен и требует изменения - создайте новый migration, который вносит изменения

## Что делать, если уже изменили applied migration?

### Ситуация: Migration V31 уже применен, но файл изменен → checksum mismatch

**Решение для DEV:**
1. Выполните reset script (см. выше)
2. Запустите приложение - все migration применятся заново с новыми checksum

**Решение для PROD (одноразово):**
```bash
# Если уверены, что изменения в migration корректны и должны быть применены:
flyway repair
```
Это обновит checksum в `flyway_schema_history` до текущего значения из файла.

**Важно:** `repair` - это аварийный инструмент, не используйте его регулярно!

## Текущее состояние проекта

### Migration история (актуальная):
- V1-V8: Базовая схема
- V11: Five-point scale
- V13-V16: Constraints и индексы
- V18-V21: Tenant isolation
- V22: Добавлены total_xp, level, current_streak в student_profiles
- V23: Добавлены onboarding_completed, starter_xp_granted
- V24: Созданы таблицы onboarding (questions, options, answers)
- V25: Добавлены snapshot поля в onboarding_answers
- V26: Добавлены audit поля (onboarding_completed_at, onboarding_xp_earned)
- V27: Добавлен active в users
- V28: Синхронизированы users (password_hash, display_name, role, timestamps, version)
- V29: Удален legacy name из users
- V30: Удален legacy password из users
- V31: Синхронизированы student_profiles (total_xp, level, current_streak, onboarding_completed, starter_xp_granted, grade_level, onboarding_completed_at, onboarding_xp_earned)
- V32: Перемещен gender в users, добавлен avatar_url

### Проблемный migration:
- **V31** - был изменен после применения в БД, вызвав checksum mismatch

### Решение:
- Для DEV: полный reset через `scripts/reset-dev-db.sql`
- Для PROD: `flyway repair` (одноразово) + гарантия, что дальнейшие изменения делаются через новые migration

## Конфигурация application.yml

```yaml
spring:
  flyway:
    enabled: true
    baseline-on-migrate: true
    locations: classpath:db/migration
  
  jpa:
    hibernate:
      ddl-auto: validate  # НЕ update! НЕ create! Только validate или none
```

**Пояснение:**
- `ddl-auto: validate` - Hibernate проверяет, что entity соответствуют схеме, но НЕ вносит изменения
- Это правильная настройка: Flyway управляет схемой, Hibernate только валидирует
- Если бы было `update` - Hibernate мог бы изменить схему без migration, что нарушило бы версионирование

## Проверка синхронизации Entity ↔ DB

После применения всех migration убедитесь, что:

### Таблица `users` содержит:
- [x] `active` (boolean, NOT NULL, DEFAULT true)
- [x] `password_hash` (varchar(255), NOT NULL)
- [x] `display_name` (varchar(50), NOT NULL)
- [x] `gender` (varchar(20))
- [x] `avatar_url` (varchar(1000))

### Таблица `student_profiles` содержит:
- [x] `onboarding_completed` (boolean, NOT NULL, DEFAULT false)
- [x] `onboarding_completed_at` (timestamp)
- [x] `onboarding_xp_earned` (integer)
- [x] `starter_xp_granted` (boolean, NOT NULL, DEFAULT false)
- [x] `total_xp` (integer, NOT NULL, DEFAULT 0)
- [x] `level` (integer, NOT NULL, DEFAULT 1)
- [x] `current_streak` (integer, NOT NULL, DEFAULT 0)
- [x] `grade_level` (integer)

### Таблица `onboarding_answers` содержит:
- [x] `selected_option_value` (varchar(100), NOT NULL)
- [x] `selected_option_label` (varchar(255), NOT NULL)
- [x] `xp_reward_applied` (integer, NOT NULL)

### PostgreSQL-интеграционные тесты

PostgreSQL-тесты (`AbstractPostgresIntegrationTest`, `PdfFieldUpsertIntegrationTest`,
`DbConstraintsIntegrationTest`) не воспроизводят историческую цепочку V1..V229/V2024_*
на пустой БД (она падает на V125/V205/V224 drift). Вместо этого
`PostgresSchemaBaseline` применяет `backend/db/bootstrap/schema_baseline.sql`,
затем пост-baseline миграции (`POST_BASELINE_MIGRATIONS`), а Spring Boot Flyway в
профиле `testcontainers` отключён (`spring.flyway.enabled=false`).

Порядок при добавлении новой миграции после baseline:

1. добавить файл миграции в `POST_BASELINE_MIGRATIONS` в
   `PostgresSchemaBaseline`, либо
2. перегенерировать `schema_baseline.sql` на БД со всеми историческими миграциями
   и обновить версию baseline в этом README.

Уже применённые исторические миграции (включая V125, V205, V224) не изменяются.

### Текущее состояние схемы

В локальной БД разработки (`schoolpoint`) применены миграции до `V229` и
`V2024_12_04_03`, включая `V228`/`V229` (out-of-order после датированных миграций).
`schema_baseline.sql` содержит таблицы PDF-упражнений (`pdf_exercise_documents`,
`pdf_exercise_fields`, `pdf_exercise_annotations`, `pdf_exercise_attempt`) из
V178–V188 и исправления V226/V227 (`token_hash`, nullable `token`).

## Заключение

Соблюдение этих правил гарантирует:
- Стабильность базы данных
- Предсказуемость деплоев
- Отсутствие потери данных
- Возможность отката через migration
- Счастье разработчиков и DBA

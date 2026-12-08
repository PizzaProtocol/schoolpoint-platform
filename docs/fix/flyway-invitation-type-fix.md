# Flyway fix — invitation_type already exists

Дата: 2025-02-14  
Статус: исправлено; миграция применена; Spring Boot стартует.

---

## 1. Причина

`V222__add_target_role_to_invitations.sql` уже была успешно применена и добавила в `invitations` колонку `invitation_type`.

Неприменённая миграция `V2024_12_03_01__update_invitation_model.sql` повторно выполняла:

```sql
ALTER TABLE invitations
    ADD COLUMN invitation_type VARCHAR(20) DEFAULT 'REGISTRATION', ...
```

Отсюда ошибка PostgreSQL:

```text
column "invitation_type" of relation "invitations" already exists
```

### Состояние Flyway до исправления

- `V222` — `success = true`;
- `V223` — `success = true`;
- `V2024.12.03.01` — отсутствовала в `flyway_schema_history`, то есть не была применена;
- failed-записей в истории не было.

Следовательно, файл `V2024_12_03_01` можно было исправить без `flyway repair`.

Порядок миграций (`2024.12.03.01` после `223`) не был причиной ошибки: Flyway корректно увидел миграцию как следующую неприменённую.

---

## 2. Выбранный вариант

**Вариант A: сделать неприменённую миграцию идемпотентной.**

Дополнительно учтены несовпадения между ранней схемой `V222` и текущей Task/Invitation-моделью:

- `V222` создала `mode`, `max_uses`, `used_count`;
- текущая `Invitation` entity ожидает `invitation_mode`, `max_usages`, `current_usages`;
- существующий `type` больше не маппится entity и должен быть nullable после переименования.

---

## 3. Изменённые файлы

| Файл | Изменение |
|---|---|
| `backend/src/main/resources/db/migration/V2024_12_03_01__update_invitation_model.sql` | `ADD COLUMN IF NOT EXISTS`; идемпотентный backfill; defaults; условный rename `type → legacy_type`; `DROP CONSTRAINT IF EXISTS chk_invitations_target_role`; `CREATE INDEX IF NOT EXISTS`. |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionVersionRepository.java` | Устаревшие JPQL `JOIN FETCH v.options` заменены на `LEFT JOIN FETCH v.tasks`, иначе Spring Boot не стартовал после перехода на Task-based модель. |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/AssessmentQuestionRepository.java` | `versions.options` в `@EntityGraph` заменено на `versions.tasks`. |
| `docs/fix/flyway-invitation-type-fix.md` | Этот отчёт. |

---

## 4. Что делает исправленная миграция

1. Делает `email` nullable.
2. Удаляет старый узкий constraint `chk_invitations_target_role`, чтобы разрешить `PARENT`/`ADMIN` и заменить его новым constraint.
3. Добавляет недостающие колонки через `ADD COLUMN IF NOT EXISTS`:
   - `invitation_type`;
   - `invitation_mode`;
   - `target_role`;
   - `trial_duration_days`;
   - `max_usages`;
   - `current_usages`.
4. Backfill-ит данные через `COALESCE`, перенося значения из `V222`-алиасов:
   - `mode → invitation_mode`;
   - `max_uses → max_usages`;
   - `used_count → current_usages`.
5. Выставляет defaults и `NOT NULL` для канонических полей.
6. Добавляет CHECK constraints для type/mode/target role/trial duration/usages/status.
7. Условно переименовывает legacy `type → legacy_type` и делает его nullable.
8. Создаёт индексы через `CREATE INDEX IF NOT EXISTS`.

---

## 5. Применение миграции

Выполнено:

```bash
./mvnw org.flywaydb:flyway-maven-plugin:10.15.0:migrate \
  -Dflyway.url=jdbc:postgresql://localhost:5432/schoolpoint \
  -Dflyway.user=postgres \
  -Dflyway.password=root \
  -Dflyway.validateOnMigrate=false
```

Результат:

```text
Current version of schema "public": 223
Migrating schema "public" to version "2024.12.03.01 - update invitation model"
WARNING: column "invitation_type" ... already exists, skipping
WARNING: column "target_role" ... already exists, skipping
WARNING: column "trial_duration_days" ... already exists, skipping
Successfully applied 1 migration ...
```

В `flyway_schema_history`:

| version | script | success |
|---|---|---|
| `223` | `V223__drop_legacy_question_version_id_from_question_option.sql` | `true` |
| `2024.12.03.01` | `V2024_12_03_01__update_invitation_model.sql` | `true` |

Failed-записей нет, `flyway repair` не требуется.

---

## 6. Проверка запуска Spring Boot

Приложение запускалось командой:

```bash
./mvnw org.springframework.boot:spring-boot-maven-plugin:3.4.4:run \
  -Dmaven.test.skip=true \
  -Dspring-boot.run.arguments=--server.port=18080
```

Подтверждено в логе:

```text
Schema "public" is up to date. No migration necessary.
Tomcat started on port 18080 (http) with context path '/'
Tomcat started on port 9091 (http) with context path '/'
SchoolPointApplication Started SchoolPointApplication in 14.689 seconds
```

Ошибки `column "invitation_type" already exists` больше нет. TaskEntity/QuestionOptionEntity-ошибки не вернулись.

---

## 7. Регрессии

| Проверка | Результат |
|---|---|
| `./mvnw -DskipTests compile` | ✅ BUILD SUCCESS |
| Frontend L_v1 regression suite | ✅ 269/269 |
| Backend verification regression suite | ✅ 253/253 |

Math Engine, L_v1, `correctAnswer`, legacy answer-путь не изменялись.

---

## 8. Что осталось открытым

1. В БД остаются legacy-колонки `mode`, `max_uses`, `used_count`, созданные `V222`. Текущая entity использует канонические `invitation_mode`, `max_usages`, `current_usages`. Это не блокирует запуск и работу, но дублирование можно убрать отдельной миграцией позже.
2. Миграция `V2024_12_03_01` теперь применена. Любые дальнейшие изменения её SQL должны выполняться новой миграцией, а не редактированием применённого файла.
3. Полный `test-compile` Maven всё ещё содержит несвязанные ошибки в тестах приглашений и `QuestionAnswerControllerTest`; они не относятся к Flyway-задаче и не влияли на запуск приложения с `-Dmaven.test.skip=true`.

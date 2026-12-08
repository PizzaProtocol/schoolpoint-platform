# Инвентаризация исторических `correctAnswer` для EXPRESSION (F-09)

## 1. Краткий итог инвентаризации

Проведена read-only инвентаризация доступных локальных PostgreSQL-баз и исходного кода моделей/миграций.

**Результат:** ни в одной доступной базе не найдено ни одной записи `EXPRESSION` в основных, legacy или snapshot-источниках. Исторические эталонные ответы `EXPRESSION`, выходящие за whitelist §4.1/§4.3, в доступных данных **не обнаружены**.

При этом инвентаризация **не является полной для production**:

- получен доступ только к локальному PostgreSQL `127.0.0.1:5432`;
- сервер сообщил `PostgreSQL 17.6 (Homebrew)`;
- production-профиль использует переменные `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` (`application-prod.yml:8-12`); подключение к production не выполнялось;
- попытка чтения `backend/.env` была заблокирована инструментом безопасности; обход не выполнялся.

Отсутствие записей в локальных базах не доказывает отсутствие исторических значений в production.

## 2. Проверенные источники и физические места хранения

### 2.1. Основное хранилище: `question_option` / `task`

Физическая модель после миграции V219:

- `question_option.text TEXT NOT NULL` — физическое хранение текста варианта ответа (`V7__create_assessment.sql:48-56`);
- `question_option.task_id → task.id` — связь варианта ответа с задачей (`V219__create_task_table_and_migrate_data.sql:99-141`);
- `task.question_version_id → question_version.id` — связь задачи с версией вопроса (`V219__create_task_table_and_migrate_data.sql:18-58`);
- `task.task_type` копируется из `question_version.question_type` (`V219__create_task_table_and_migrate_data.sql:85-97`);
- JPA-связь `TaskEntity.options` — `@OneToMany(mappedBy="task")`, не отдельный JSON-массив внутри `task` (`TaskEntity.java:61-63`);
- физический текст опции находится в `QuestionOptionEntity.text` (`QuestionOptionEntity.java:18-50`);
- запись правильного скалярного ответа выполняется через `task.addOption(correctAnswer, true, 1)` (`QuestionContentValidator.java:271-273`);
- `TaskEntity.supportsOptions` явно разрешает options для `EXPRESSION` (`TaskEntity.java:301-307`).

Тип вопроса для basic-хранилища определяется через `question_version.question_type` (`V7__create_assessment.sql:27-46`) и/или `task.task_type` после V219.

### 2.2. Legacy-хранилище: `questions.correct_answer`

- Таблица `questions` создана в `V11__create_legacy_questions.sql:17-37`.
- Поле `correct_answer VARCHAR(255) NOT NULL` определено в `V11__create_legacy_questions.sql:25`.
- Тип вопроса хранится в `questions.question_type` (`V11__create_legacy_questions.sql:24`).
- JPA-сущность: `QuestionEntity.java:51-55` — `questionType` и `correctAnswer`.
- Значение correctAnswer для legacy EXPRESSION исторически сохранялось как строка без форматной проверки.

### 2.3. Snapshot V1/V2

Физическое место хранения ExerciseSnapshot V1/V2 — **не** `content_snapshot`, а:

- `exercise_references.snapshot JSONB NOT NULL` (`ExerciseReference.java:57-64`);
- версия схемы — `exercise_references.snapshot_schema_version` (`ExerciseReference.java:51-55`);
- таблица создана в `V174__create_exercise_references_table.sql:1-40`, поле `snapshot JSONB NOT NULL`;
- `ExerciseReference` объявлен иммутабельным источником для student assignment (`ExerciseReference.java:11-22,57-64`).

Десериализация:

- `StudentExerciseSnapshotService.java:209-213` — `snapshot_schema_version=1` → `ExerciseSnapshotV1`, `=2` → `ExerciseSnapshotV2`;
- `ExerciseSnapshotFactory.java:229-236,346-353` — `OptionSnapshot.text` создаётся из `QuestionOptionEntity.text`;
- `ExerciseSnapshotV1.java:89-97` и `ExerciseSnapshotV2.java:133-141` — структура `OptionSnapshot`;
- `SnapshotQuestionAttemptService.java:440-443,475-478` — выбирается правильный `OptionSnapshot`, а его `text` используется как эталонный ответ для simple-value проверки.

Отдельно проверен CMF `content_snapshot` (`V8__create_cmf.sql:1-14`), но он не является местом хранения ExerciseSnapshot V1/V2.

## 3. Объём проверенных данных и доступность источников

### 3.1. Доступная база

```sql
select current_database(), current_user, version();
```

Результат:

```text
schoolpoint | postgres | PostgreSQL 17.6 (Homebrew) on aarch64-apple-darwin25.0.0
```

Локальные конфигурации:

- `application.properties:15-18` — `jdbc:postgresql://localhost:5432/schoolpoint`;
- `application-local.yml:7-11` — тот же адрес;
- `docker-compose.yml` объявляет `postgres:15`, но фактически доступен Homebrew PostgreSQL 17.6; это локальная среда, не production.

### 3.2. Проверенные базы

```sql
select datname from pg_database where datistemplate=false order by 1;
```

Обнаружены:

```text
mydb, postgres, schoolpoint, schoolpoint_audio_manual,
schoolpoint_flyway_test, schoolpoint_phase6, schoolpoint_test
```

Результаты проверки:

| База | Структуры question_version/questions/exercise_references/question_option | EXPRESSION |
|---|---|---|
| `schoolpoint` | все присутствуют | 0 |
| `schoolpoint_audio_manual` | все присутствуют | 0 |
| `schoolpoint_phase6` | все присутствуют | 0 |
| `schoolpoint_test` | все присутствуют | 0 |
| `mydb` | отсутствуют | неприменимо |
| `postgres` | отсутствуют | неприменимо |
| `schoolpoint_flyway_test` | отсутствуют | неприменимо |

### 3.3. Flyway

Последние применённые миграции в `schoolpoint`:

```text
221 add idempotency key to student question attempts
220 add snapshot attempt support
219 create task table and migrate data
218 add deleted by to exercise documents
```

Все последние миграции отмечены `success=true`.

## 4. Распределение исторических значений по форматам

### 4.1. Основное хранилище

Запрос:

```sql
select
  'question_version' src, count(*) total,
  count(*) filter (where question_type='EXPRESSION') expression
from question_version
union all
select 'task', count(*), count(*) filter (where task_type='EXPRESSION') from task
union all
select 'question_option', count(*),
  count(*) filter (where is_correct and t.task_type='EXPRESSION')
from question_option qo left join task t on t.id=qo.task_id
union all
select 'questions_legacy', count(*), count(*) filter (where question_type='EXPRESSION') from questions
union all
select 'content_snapshot', count(*), null from content_snapshot;
```

Результат для `schoolpoint`:

```text
question_version | 96 | 0
task             | 96 | 0
question_option  |  8 | 0
questions_legacy |  0 | 0
content_snapshot |  0 |
```

Типы `question_version`:

```text
FILL_GAPS         4
INPUT             2
INTERACTIVE_IMAGE 8
INTERACTIVE_PDF  69
NUMBER            8
SENTENCE_BUILDER  5
```

Итого EXPRESSION — 0.

### 4.2. Integrity связь question_option

```sql
select count(*) options,
       count(*) filter (where t.id is null) no_task,
       count(*) filter (where qv.id is null) no_version,
       count(*) filter (where qo.task_id is null) no_task_id
from question_option qo
left join task t on t.id=qo.task_id
left join question_version qv on qv.id=t.question_version_id;
```

Результат:

```text
options=8, no_task=0, no_version=0, no_task_id=0
```

Все 8 правильных опций относятся к типу `NUMBER`:

```text
task_type=NUMBER | correct_options=8 | empty_text=0 | null_text=0
```

Значения этих ответов не анализируются и в отчёт не включаются, так как относятся к другому типу вопросов.

### 4.3. Legacy

| Метрика | Значение |
|---|---:|
| `questions` всего | 0 |
| `questions` type=`EXPRESSION` | 0 |
| Непустые `correct_answer` для EXPRESSION | 0 |
| Значения вне whitelist | 0 |

### 4.4. Snapshot

```sql
select count(*) total,
       count(*) filter (where not is_deleted) active,
       count(*) filter (where snapshot_schema_version=1) v1,
       count(*) filter (where snapshot_schema_version=2) v2
from exercise_references;
```

Результат для `schoolpoint` и каждой другой доступной базе со структурой:

```text
total=0, active=0, v1=0, v2=0
```

Дополнительно:

```sql
select count(*) total, count(snapshot_id) with_snapshot from question;
-- 95 | 0
```

```sql
select content_type,count(*) from content_snapshot group by 1;
-- 0 rows
```

Поиск строки `EXPRESSION` в JSON-содержимом:

```sql
select
 (select count(*) from question_version where question_text like '%EXPRESSION%' or content_json::text like '%EXPRESSION%'),
 (select count(*) from task where content like '%EXPRESSION%' or content_json::text like '%EXPRESSION%'),
 (select count(*) from exercise_references where snapshot::text like '%EXPRESSION%');
-- 0 | 0 | 0
```

### 4.5. Форматы и частота

Для `EXPRESSION` во всех доступных источниках:

| Метрика | Значение |
|---|---:|
| Записей EXPRESSION | 0 |
| Непустых historical-эталонов | 0 |
| Значений внутри whitelist | 0 |
| Значений вне whitelist | 0 |
| Уникальных форматов | 0 |
| Частот форматов | нет данных |
| `NULL` / пустые / некорректные / неоднозначные значения | 0 |
| Дубликатов | 0 |
| Различий между версиями | 0 |

## 5. Значения вне whitelist и примеры

Фактических значений вне whitelist не обнаружено. Гипотетические примеры из F-09 (`\frac{1}{2}`, `x^2`, `1/0`, `12/2024`, `Москва`) **не используются как данные инвентаризации**.

## 6. Различия между версиями и Snapshot V1/V2

- `question_version`: 96 записей, из них 0 EXPRESSION; сравнение версий одного задания для EXPRESSION невозможно.
- `exercise_references`: 0 snapshots V1/V2, включая все доступные базы.
- `content_snapshot`: 0 записей; `question.snapshot_id` заполнен у 0 из 95 вопросов.
- Сравнение `OptionSnapshot.text` между V1/V2 не выполнялось: снимков нет.

## 7. Непроверенные источники и ограничения полноты

1. **Production-БД не проверена.** Профиль prod требует ENV `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` (`application-prod.yml:8-12`); подключение не выполнялось.
2. **`backend/.env` не прочитан:** доступ заблокирован инструментом безопасности; обход не выполнялся.
3. **Внешние бэкапы/дампы production не предоставлены.**
4. **Локальная БД — не доказательство production-состава.** Отсутствие EXPRESSION в `schoolpoint` не означает, что в production нет historical-значений.
5. **История репозитория не содержит конкретных сохранённых строк correctAnswer** — только схемы, код и тестовые примеры.
6. **Снимки отсутствуют во всех доступных базах**, поэтому невозможна проверка исторических snapshot-строк.
7. **Данные других типов вопросов исключены** из форматного анализа.

## 8. Выводы для последующего решения PO

- Инвентаризация доступных локальных источников завершена и дала отрицательный результат: historical `EXPRESSION` correctAnswer вне whitelist не найдены.
- Инвентаризация не позволяет принять окончательное решение о политике обратной совместимости, так как production-данные и snapshot-архивы недоступны.
- Необходимо получить read-only доступ или выгрузку из production для:
  - `question_option` + `task`/`question_version`;
  - legacy `questions.correct_answer`;
  - `exercise_references.snapshot` V1/V2;
  - при наличии — CMF `content_snapshot`.
- Временное PO-решение не изменяется: новые и редактируемые значения проверяются по whitelist; неизменяемые исторические значения временно пропускаются без применения нового whitelist.
- **F-09 остаётся открытым** до завершения инвентаризации production-данных и последующего PO-решения.

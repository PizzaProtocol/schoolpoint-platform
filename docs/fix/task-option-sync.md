# TaskEntity ↔ QuestionOptionEntity synchronization

Дата: 2025-02-14  
Статус: Task-based модель синхронизирована; ошибки TaskEntity/QuestionOptionEntity/QuestionVersionEntity устранены. Полная сборка backend остаётся красной из-за 7 ошибок `InputAnswerResult` вне scope.

---

## 1. Целевая модель

Зафиксирована Task-based модель владения:

```text
QuestionVersionEntity 1 ── * TaskEntity 1 ── * QuestionOptionEntity
```

- `TaskEntity` — владелец опций (`@OneToMany(mappedBy = "task")`).
- `QuestionOptionEntity` имеет `@ManyToOne TaskEntity task` через `question_option.task_id`.
- Прямой связи `QuestionOptionEntity → QuestionVersionEntity` больше нет.
- `QuestionVersionEntity` не владеет опциями напрямую. Для обратной совместимости существующих mapper/snapshot/API-потребителей сохранён агрегирующий `getOptions()`: опции собираются из задач.
- БД: `question_option.task_id` — обязательный FK на `task.id`; legacy `question_option.question_version_id` удаляется новой миграцией.

---

## 2. Что проверено

| Объект | До | Результат |
|---|---|---|
| `QuestionOptionEntity.task` | Отсутствовал; была legacy-связь `questionVersion` | Добавлена Task-based связь `task_id` |
| `QuestionOptionEntity` constructor | Принимал `QuestionVersionEntity` | Принимает `TaskEntity` |
| `QuestionOptionEntity.getTask()` | Отсутствовал | Добавлен |
| `QuestionOptionEntity.assignOrderNumberFromTask(...)` | Отсутствовал | Добавлен с проверкой владельца и `orderNumber > 0` |
| `QuestionOptionEntity.getQuestionVersion()` | Существовал, но нигде не использовался | Удалён; доступ теперь через `getTask().getQuestionVersion()` |
| `QuestionVersionEntity.options` | Прямой `@OneToMany` на `QuestionOptionEntity` | Удалён |
| `QuestionVersionEntity.getOptions()` | Возвращал прямую коллекцию | Агрегирует `tasks[*].options` |
| `QuestionVersionEntity.addOption(...)` | Создавал опцию от версии | Compatibility-adapter, делегирует primary Task |
| `QuestionVersionEntity.copyAsDraft(...)` | Копировал только прямой список опций | Копирует задачи и их опции |
| `QuestionVersionEntity.primaryTask()` | Отсутствовал | Добавлен `Optional<TaskEntity>` (position = 1) |
| `TaskEntity.getPosition()` | Уже существовал | Без изменений |
| `TaskEntity` | Уже Task-based | Не изменялся |

---

## 3. Изменённые файлы

| Файл | Изменение |
|---|---|
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionOptionEntity.java` | Task-based `@ManyToOne` на `task_id`, конструктор `QuestionOptionEntity(TaskEntity, ...)`, `getTask()`, `assignOrderNumberFromTask(...)`; удалён неиспользуемый legacy `getQuestionVersion()`. |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionVersionEntity.java` | Удалён прямой `@OneToMany options`; `getOptions()` агрегирует опции задач; `addOption()` делегирует primary Task; `clearOptions()` очищает опции задач; добавлены `primaryTask()` и копирование задач с опциями в `copyAsDraft`. |
| `backend/src/main/resources/db/migration/V223__drop_legacy_question_version_id_from_question_option.sql` | Проверяет заполненность `task_id` и удаляет legacy FK/колонку `question_version_id`. |
| `docs/fix/task-option-sync.md` | Отчёт. |

`TaskEntity.java` не изменялся.

---

## 4. Миграции и стратегия данных

### Уже существовало

`V219__create_task_table_and_migrate_data.sql`:

- создаёт `task` с колонками `question_version_id`, `position`, `task_type`, `content`, `content_json`, `general_explanation`, `step_by_step_solution`, `created_at`, `updated_at`;
- создаёт одну `Task` на каждую `QuestionVersion` (`position = 1`);
- добавляет `question_option.task_id`;
- заполняет `task_id` через `question_option.question_version_id → task.question_version_id AND position = 1`;
- делает `task_id NOT NULL`, добавляет FK и уникальность `(task_id, order_number)`.

Поэтому создавать/дублировать эти миграции не требовалось.

### Новая миграция V223

Стратегия детерминирована существующим V219:

1. Проверить, что `question_option.task_id` существует и не содержит `NULL`.
2. Удалить legacy FK `fk_qo_question_version`.
3. Удалить legacy колонку `question_option.question_version_id`.

Дополнительное пересоздание Tasks или перенос данных не нужны: V219 уже выполнил 1:1 mapping для каждой QuestionVersion.

---

## 5. Ошибки компиляции

### Устранено

- 4 прямые ошибки в `TaskEntity`:
  - конструктор `QuestionOptionEntity(TaskEntity, ...)`;
  - `QuestionOptionEntity.getTask()`;
  - `QuestionOptionEntity.assignOrderNumberFromTask(...)`.
- 5 каскадных ошибок в `ExpressionQuestionAnswerService`/`SimpleValueQuestionAnswerService` из-за отсутствующего `QuestionVersionEntity.primaryTask()`.

Итого: **9 связанных с Task/Option ошибок компиляции устранено**.

### Осталось вне scope

Полный `./mvnw -DskipTests compile` всё ещё возвращает `BUILD FAILURE` из-за **7 ошибок в `InputAnswerResult`**:

| Файл | Кол-во |
|---|---|
| `ExpressionQuestionAnswerService.java` | 6 |
| `SimpleValueQuestionAnswerService.java` | 1 |

Они не относятся к TaskEntity/QuestionOptionEntity и не исправлялись согласно ограничениям. Новых ошибок не появилось.

---

## 6. Проверка

| Проверка | Результат |
|---|---|
| Целевая компиляция `TaskEntity`, `QuestionOptionEntity`, `QuestionVersionEntity` через `javac` | ✅ exit 0 |
| `QuestionEntityTest` (add/get options, publish validation, `copyAsDraft`, independence) | ✅ 25/25 |
| Frontend L_v1 regression suite | ✅ 269/269 |
| Backend verification regression suite | ✅ 253/253 |

---

## 7. Что осталось открытым

1. Полная сборка backend блокируется 7 ошибками `InputAnswerResult` в `ExpressionQuestionAnswerService` и `SimpleValueQuestionAnswerService`. Это отдельная задача вне scope.
2. `QuestionVersionResponse` пока остаётся flat-options DTO; агрегирующий `getOptions()` сохраняет текущий API без breaking change. Переход API на `List<TaskResponse>` — отдельный этап.
3. `QuestionVersionEntity.addOption()`/`getOptions()` оставлены как compatibility-adapter через `TaskEntity`, а не как прямое владение опциями.

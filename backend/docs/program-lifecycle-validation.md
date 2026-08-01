# Program Lifecycle — Architecture Validation (Option B)

> Финальная архитектурная проверка Option B (Business Archive) перед реализацией.

---

## Step 1: Влияние нового поля `is_archived`

### Где добавляется

`is_archived` добавляется **только в `Program`**, НЕ в `ContentBaseEntity`. Archive — бизнес-понятие, не все entity нуждаются в нём.

```java
// Program.java
@Column(name = "is_archived", nullable = false)
private Boolean isArchived = false;
```

### Влияние на каждый компонент

| Компонент | Влияние |
|---|---|
| **ContentBaseEntity** | **Не изменяется**. `is_archived` не добавляется в базовый класс. Архив — это бизнес-семантика конкретных entity, не инфраструктура. |
| **Program entity** | Добавляется `isArchived` (Boolean, default false). `archive(userId)` → `isArchived = true`. `restore(userId)` → `isArchived = false`. |
| **ProgramRepository** | **Ни один существующий запрос не меняется.** Все текущие query фильтруют `WHERE isDeleted = false`, что корректно включает archived-записи. |
| **Новый запрос (только если нужен)** | `findByIsArchivedTrueAndIsDeletedFalse()` — для UI-фильтра «показать архивные». |
| **JPA Queries (другие entity)** | **Не изменяются.** GradeSubject, Curriculum и другие entity не фильтруют по Program.isArchived при join через EntityGraph. JPA не добавляет фильтр на parent entity. |
| **GradeSubject queries** | `findByProgramIdAndIsDeletedFalse(programId)` — фильтрует isDeleted GradeSubject, НЕ Program. Работает как есть. |
| **Программный поиск (Program search)** | `educationRepository.search()` — фильтрует `isDeleted = false` на Program. **Archived Program будет найдена.** Это поведение корректно: archived ≠ скрыто. |
| **Pagination / Listing** | Без изменений. Если UI хочет скрыть archived по умолчанию — фронтенд добавляет `?showArchived=false` параметр, сервис опционально фильтрует. |
| **Soft Delete фильтры** | **Не затрагиваются.** `isDeleted` и `isArchived` — независимые флаги. Soft Delete queries работают как раньше. |
| **Frontend** | Меняется UI: Program может быть Active / Archived / Deleted. Нужны бейджи. Фильтры «активные», «архивные», «удалённые». |
| **Audit** | `PROGRAM_ARCHIVED` уже существует. `PROGRAM_RESTORED` нужно добавить (новый event, как в Iteration 3 для Curriculum). |
| **Permissions** | `PROGRAM_DEACTIVATE` — архив (уже существует). Нужен `PROGRAM_RESTORE` (новый). |

### Скрытые баги

**Потенциальная проблема**: метод `ProgramService.getProgram()` использует `findByIdAndIsDeletedFalse()`. Если Program archived (isArchived=true, isDeleted=false), этот метод **найдёт** её. Это корректно: archived Program — это не удалённая Program. Вопрос: какие операции должны быть доступны для archived Program?

| Операция | На archived Program | Поведение |
|---|---|---|
| `findById` | ✅ Доступна | Program видна |
| `update` | ❌ Блокировать | Нельзя редактировать архив |
| `publish` | ❌ Блокировать | Нельзя публиковать архив |
| `archive` | ❌ Уже archived | Идемпотентность |
| `delete` | ✅ Разрешена | Архив можно удалить |
| `restore` | ✅ Разрешена | Восстановить из архива |
| `create GradeSubject` | ❌ Блокировать | Нельзя создавать под archived Program |

**Скрытый баг**: Если `getProgram()` используется в `create GradeSubject` для валидации Program — нужно добавить проверку `!program.isArchived()`.

**Вывод**: Новых скрытых багов нет при условии, что все бизнес-операции проверяют `isArchived` где нужно.

---

## Step 2: Масштабируемость

### Потребуется ли `is_archived` для других entity?

GradeSubject, Curriculum, Topic, Lesson, Activity — **каждая entity решает сама**, нужен ли ей Archive.

| Entity | Нужен Archive? | Статус |
|---|---|---|
| **Program** | **Да** | Эта итерация |
| **GradeSubject** | Возможно (следующие итерации) | Может получить `isArchived` по тому же паттерну |
| **Curriculum** | **Уже есть** (`CurriculumStatus.ARCHIVED`) | Через status, не через isArchived |
| **Topic/Lesson/Activity** | Не требуется | Если Curriculum archived → иерархия неактивна |

### Последствия для GradeSubject

Если через год GradeSubject тоже нужен Archive:
1. Добавить `isArchived` в GradeSubject (не в ContentBaseEntity)
2. Тот же паттерн: `archive(userId)` → `isArchived = true`
3. Те же вопросы видимости
4. Те же проверки в бизнес-логике (нельзя создать Curriculum под archived GradeSubject)

**Никакой каскадной проблемы** — `isArchived` не добавляется в базовый класс. Каждая entity имеет свою независимую archived-логику.

---

## Step 3: Влияние на Restore

### Два состояния для Restore

```
1. Archived (isArchived=true, isDeleted=false)
   → restore(): isArchived = false

2. Deleted (isDeleted=true, isArchived=any)
   → restore(): isDeleted = false, deletedAt = null, 
     дополнительно if (isArchived) → isArchived = false
```

### Варианты реализации Restore

#### Вариант 3a: Единый `restore()`

```java
public void restore(Long userId) {
    if (isDeleted) {
        this.isDeleted = false;
        this.deletedAt = null;
    }
    this.isArchived = false;
    this.updatedBy = userId;
}
```

| Плюсы | Минусы |
|---|---|
| Простой API — один метод | Если удалённая Program была archived, после restore она становится active (isArchived сбрасывается). Может быть неожиданно. |
| Совместим с `ContentBaseEntity.restore()` | Затирает бизнес-факт «была archived» |
| Интуитивно понятен | |

#### Вариант 3b: Два метода

```java
public void restoreFromArchive(Long userId) {
    this.isArchived = false;
    this.updatedBy = userId;
}

public void restoreFromDeletion(Long userId) {
    // inherited from ContentBaseEntity
    super.restore(userId);
    // no isArchived change — keep original state
}
```

| Плюсы | Минусы |
|---|---|
| Точная семантика | Два метода — больше API |
| Восстанавливает в исходное состояние | ContentManager может запутаться, какой вызвать |
| Сохраняет историю (archived остаётся archived после restore из deleted) | Нужен отдельный endpoint для каждого варианта |

#### Рекомендация: **Единый `restore()`** (вариант 3a)

Аналогично Iteration 3 — `CurriculumRestore` просто очищает `isDeleted`. Для Program: очищаем и `isDeleted`, и `isArchived`. Restore всегда возвращает в Active. Просто, предсказуемо.

---

## Step 4: Пользовательский сценарий — полный цикл

| Шаг | Действие | Состояние Program |
|---|---|---|
| 0 | Исходное | Active (isArchived=false, isDeleted=false) |
| 1 | `archive()` | **Archived** (isArchived=true, isDeleted=false) |
| 2 | `restore()` | **Active** (isArchived=false, isDeleted=false) |
| 3 | `delete()` | **Deleted** (isArchived=false, isDeleted=true) |
| 4 | `restore()` | **Active** (isArchived=false, isDeleted=false) |
| 5 | `publish()` | **Active, published** (publishedVersion>0) |
| 6 | `unpublish()` | **Active, unpublished** (publishedVersion=null) |
| 7 | `archive()` | **Archived** (isArchived=true, isDeleted=false) |

**Все переходы однозначны. Неоднозначностей нет.**

**Проверка инвариантов**:
- `publish()` на archived → ❌ блокируется бизнес-логикой
- `archive()` на deleted → ❌ блокируется (isDeleted=true, нужно restore сначала)
- `archive()` на уже archived → ✅ идемпотентно (ничего не меняет)
- `delete()` на archived → ✅ разрешено (архив можно удалить)
- `restore()` на active → ✅ идемпотентно (ничего не меняет)

---

## Step 5: Влияние на UI

### Как пользователь различает состояния

| Состояние | Бейдж | Видимость в списках | Доступные действия |
|---|---|---|---|
| **Active** | (нет) | Все списки по умолчанию | Edit, Publish, Archive, Delete |
| **Archived** | 🏛 «Архивная» | Только при фильтре «показать архивные» | Restore, Delete |
| **Deleted** | 🗑 «Удалённая» | Только в корзине | Restore |

### Фильтры UI

| Фильтр | Что показывает |
|---|---|
| «Активные» (по умолчанию) | isArchived=false, isDeleted=false |
| «Архивные» | isArchived=true, isDeleted=false |
| «Удалённые» | isDeleted=true |
| «Все» | Любые |

### Бейджи UI

| Состояние | Бейдж | Цвет |
|---|---|---|
| Active | — | — |
| Published | «Опубликована» | Зелёный |
| Archived | «Архивная» | Серый/жёлтый |
| Deleted | «Удалена» | Красный |

---

## Step 6: Решает ли `is_archived` реальную бизнес-задачу?

**Да, решает.**

### Бизнес-задача

Пользователь должен иметь возможность:
1. **Завершить Program** после окончания учебного периода
2. **Сохранить доступ** ко всем данным (GradeSubject, Curriculum) под этой Program
3. **Отличить** завершённую Program от ошибочно удалённой
4. **Вернуться** к завершённой Program (restore), если нужно

### Почему `isDeleted` один не решает задачу

| Требование | `isDeleted` (Option A) | `isArchived` (Option B) |
|---|---|---|
| Program скрыта из списков | ✅ | ✅ (с фильтром) |
| GradeSubject видны | ✅ (JPA не фильтрует parent) | ✅ |
| Отличие от ошибочного удаления | ❌ **Нет различия** | ✅ Archived ≠ Deleted |
| Restore без потери контекста | ❌ Restore Curriculum блокируется | ✅ Program доступна для поиска |
| Возможность иметь Архив и Корзину | ❌ Только корзина | ✅ Два отдельных раздела |

### Если второе (только ради терминов)

Если бы задача была только в терминологии — тогда можно было бы просто **переименовать** `delete()` → `archive()` и убрать `delete()`.

Но задача шире: `is_archived` — это **бизнес-состояние** (program завершена), а `isDeleted` — **техническое состояние** (program скрыта). У них разная семантика, разные preconditions и разное поведение.

---

## Step 7: Decision Matrix

| Критерий | Option A (Archive = Soft Delete) | Option B (Business Archive) | Option C (ProgramStatus enum) |
|---|---|---|---|
| **Простота модели** | ⭐⭐⭐⭐⭐ (2 состояния) | ⭐⭐⭐⭐ (3 состояния) | ⭐⭐⭐ (5 состояний) |
| **Масштабируемость** | ⭐⭐ (нельзя отличить archive от delete) | ⭐⭐⭐⭐⭐ (паттерн для всех entity) | ⭐⭐⭐⭐ (но статус каждой entity свой) |
| **Совместимость с Soft Delete** | ⭐⭐⭐⭐ (использует isDeleted) | ⭐⭐⭐⭐⭐ (isDeleted и isArchived независимы) | ⭐⭐⭐⭐⭐ (status + isDeleted) |
| **Совместимость с Restore** | ⭐⭐⭐ (конфликт с Iteration 3 Curriculum Restore) | ⭐⭐⭐⭐⭐ (Program доступна, Restore Curriculum работает) | ⭐⭐⭐⭐⭐ (полный контроль) |
| **Стоимость внедрения** | ⭐⭐⭐⭐⭐ (миграция не нужна) | ⭐⭐⭐⭐ (миграция: 1 колонка) | ⭐⭐⭐ (миграция: новое поле + enum) |
| **Влияние на UI** | ⭐⭐ (2 состояния, путаница) | ⭐⭐⭐⭐ (3 состояния, понятно) | ⭐⭐⭐ (5 состояний, сложно) |
| **Влияние на API** | ⭐⭐⭐⭐ (archive=delete) | ⭐⭐⭐⭐ (archive новый endpoint) | ⭐⭐⭐ (много endpoint'ов) |
| **Долгосрочная поддержка** | ⭐⭐ (технический долг: conflating concepts) | ⭐⭐⭐⭐⭐ (чистая модель) | ⭐⭐⭐⭐ (но возможен overengineering) |
| **Консистентность с Curriculum** | ❌ (Curriculum archive ≠ delete) | ✅ (archive = бизнес-состояние) | ✅ (идентичный lifecycle) |

**Итог**: Option B лидирует по большинству критериев.

---

## Step 8: Финальная рекомендация

### Рекомендуется принять **Option B (Business Archive)** как архитектурный стандарт SchoolPoint.

### Формулировка решения

```
Archive — это бизнес-операция, переводящая Program в состояние «завершена».
Soft Delete — это техническая операция, скрывающая Program из системы.
Эти операции имеют разную семантику, разные preconditions и разное влияние на пользователя.

Вводится поле is_archived (Boolean, default false) в Program.
Archive Guard защищает переход Active → Archived.
Delete остаётся markDeleted().
Restore очищает оба флага (isArchived и isDeleted).
```

### Почему Option B — лучший выбор

| Проблема | Как Option B решает |
|---|---|
| Текущий `archive()` — технический долг | Archive = реальное бизнес-состояние |
| Archive ≠ Delete | Разные флаги, разная семантика |
| Curriculum Restore (Iteration 3) | Program archived = доступна для Restore Curriculum |
| Restore Program | Единый restore() очищает оба флага |
| UI-различие | 3 состояния: Active / Archived / Deleted |
| GradeSubject под archived Program | GradeSubject виден (JPA не фильтрует parent) |
| Масштабирование | Паттерн для GradeSubject и др. entity |

### Компромиссы

1. **Добавление поля** `is_archived` в Program — миграция `ALTER TABLE program ADD COLUMN is_archived BOOLEAN DEFAULT false`
2. **Проверка isArchived в бизнес-логике** — операции update, publish, create GradeSubject должны проверять isArchived
3. **UI-фильтры** — фронтенд получает параметр `showArchived` для списков
4. **Новое permission** `PROGRAM_RESTORE` — нужно добавить (аналог `CURRICULUM_RESTORE`)

### Что НЕ меняется

- ContentBaseEntity — без изменений
- Существующие repository queries — без изменений
- GradeSubject, Curriculum, Topic, Lesson, Activity — без изменений
- Soft Delete (isDeleted) — полностью сохранён как техническая операция
- Существующие Audit события — дополняются, но не ломаются
- Существующие Permissions — дополняются, но не ломаются

### Связь с Iteration 5 (Lifecycle Semantics ADR)

Option B становится фундаментом для Lifecycle ADR:
- Publish = бизнес-операция (publishedVersion)
- Unpublish = бизнес-операция (очистка publishedVersion)
- **Archive = бизнес-операция (isArchived)**
- Delete = техническая операция (isDeleted)
- Restore = техническая операция (очистка isArchived и/или isDeleted)

После утверждения этой модели можно реализовывать Program Archive Guard, и модель не потребует изменений при добавлении Lifecycle ADR.

---

## Decision Record

| Дата | Решение | Статус |
|---|---|---|
| 2026-07-25 | Program Archive = Business Archive (is_archived), NOT Soft Delete | **Утверждено** |
| 2026-07-25 | `is_archived` добавляется в Program, НЕ в ContentBaseEntity | **Утверждено** |
| 2026-07-25 | Restore очищает оба флага (isArchived и isDeleted) | **Утверждено** |
| 2026-07-25 | Существующие repository queries НЕ изменяются | **Утверждено** |
| 2026-07-25 | GradeSubject и др. entity НЕ получают is_archived в этой итерации | **Утверждено** |

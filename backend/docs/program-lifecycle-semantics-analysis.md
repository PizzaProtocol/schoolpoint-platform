# Program Lifecycle Semantics Analysis

> Основа для Lifecycle Semantics ADR (Iteration 5). Определяет точную семантику всех операций жизненного цикла Program до реализации Archive Guard.

---

## Step 1: Current Program Lifecycle Model

### Что есть сейчас

У Program **нет статуса**. Нет `ProgramStatus` enum. Единственные индикаторы состояния:

| Индикатор | Тип | Смысл |
|---|---|---|
| `publishedVersion` | `Integer` (nullable) | `null` = не опубликована, `>0` = опубликована |
| `snapshotId` | `UUID` (nullable) | UUID снимка CMF при публикации |
| `isDeleted` | `Boolean` | `false` = активна, `true` = мягко удалена |
| `deletedAt` | `Instant` (nullable) | Время удаления |

### Текущие операции ProgramService

| Операция | Что делает | Меняет поля | Меняет isDeleted? | Блокирующие проверки? |
|---|---|---|---|---|
| `create()` | Создаёт Program | Все поля | Нет (false) | Нет |
| `update()` | Изменяет поля | title, description, goals | Нет | Нет |
| `publish()` | Увеличивает версию, устанавливает publishedVersion | `currentVersion++`, `publishedVersion`, `snapshotId` | Нет | Нет |
| `archive()` | **Только unpublish** | `publishedVersion=null`, `snapshotId=null` | **Нет** | Нет |
| `delete()` | Soft delete | `isDeleted=true`, `deletedAt=now()` | **Да** | Нет |

### Текущие операции ProgramController

| Endpoint | Permission | Что вызывает |
|---|---|---|
| `POST /{id}/publish` | `PROGRAM_ACTIVATE` | `programService.publish()` |
| `POST /{id}/archive` | `PROGRAM_DEACTIVATE` | `programService.archive()` (unpublish) |
| `DELETE /{id}` | `PROGRAM_DELETE` | `programService.delete()` (markDeleted) |

---
## Step 2: Бизнес-семантика операций

### Publish

**Текущее поведение**: `program.incrementVersion()` + `program.publish(currentVersion, snapshotId, userId)`. Увеличивает версию и сохраняет publishedVersion.

**Что это значит бизнес-операционно**: Program готова к использованию в образовательном процессе. PublishedVersion — это зафиксированный снимок структуры Program на момент публикации.

**Изменяемые поля**: `currentVersion++`, `publishedVersion = currentVersion`, `snapshotId`.

**Ограничения после Publish**: Никаких. Program остаётся редактируемой. Publish — это не «заморозка», а только фиксация текущего состояния как «опубликованной версии». Можно продолжать редактирование, включая incrementVersion и повторный publish.

### Unpublish

**Текущее поведение**: `program.unpublish(userId)`. Очищает `publishedVersion` и `snapshotId`.

**Что это значит бизнес-операционно**: Program больше не имеет опубликованной версии. Это не делает Program недоступной — она остаётся видимой, редактируемой и пригодной для создания GradeSubject.

**Удаляет ли Program?** Нет.

**Становится ли Program недоступной?** Нет. Все репозитории фильтруют только по `isDeleted=false`. Unpublish не затрагивает isDeleted.

**Можно ли продолжать редактирование?** Да.

### Archive

**Текущее поведение**: вызывает `unpublish(userId)` и ничего больше. **Archive = Unpublish сегодня**.

**Что Archive НЕ делает сейчас**: не скрывает Program, не завершает жизненный цикл, не запрещает использование, не готовит к удалению.

**Проблема**: термин Archive создаёт ожидание, что Program переходит в неактивное состояние. Реальность — ничего не меняется, кроме очистки publishedVersion.

### Soft Delete (Delete)

**Текущее поведение**: `program.markDeleted(userId)`. Устанавливает `isDeleted=true`, `deletedAt=now()`.

**Это техническая или бизнес-операция?** Сегодня — ТОЛЬКО техническая. Нет проверок зависимостей, нет preconditions, нет бизнес-логики. Любой пользователь с `PROGRAM_DELETE` может удалить любую Program.

**Как влияет на пользователя**: Program исчезает из всех списков (все репозитории фильтруют `isDeleted=false`). GradeSubject, ссылающиеся на неё, становятся «сиротами» — их `program_id` указывает на несуществующую (с точки зрения запросов) запись.

### Restore

**Текущее поведение**: `ContentBaseEntity.restore(userId)`. Очищает `deletedAt` и `isDeleted=false`.

**Что восстанавливается?** Только мягко удалённая Program. Архивной Program не существует, так как Archive не меняет isDeleted.

**Есть ли restore в ProgramService?** **НЕТ**. В отличие от CurriculumService (который получил restore в Iteration 3), ProgramService не имеет restore-метода. Соответственно, нет `PROGRAM_RESTORED` / `PROGRAM_RESTORE_FAILED` audit-событий.

---

## Step 3: Матрица состояний

### Для Program

| Состояние | `isDeleted` | `publishedVersion` | Видима в списках? | Редактируема? | Можно создавать GradeSubject? | Можно publish? |
|---|---|---|---|---|---|---|
| **Draft** (создана, никогда не публиковалась) | false | null | Да | Да | Да | Да |
| **Published** | false | >0 | Да | Да | Да | Да |
| **Unpublished** (была опубликована, затем unpublish) | false | null | Да | Да | Да | Да |
| **Archived (сейчас)** | false | null (=unpublished) | Да | Да | Да | Да |
| **Soft Deleted** | true | любой | Нет | Нет | Нет | Нет |

### Для Curriculum (сравнение)

| Состояние | `isDeleted` | `status` | Видим в списках? | Редактируем? |
|---|---|---|---|---|
| **DRAFT** | false | DRAFT | Да | Да |
| **PUBLISHED** | false | PUBLISHED | Да | Нет (ожидается семантика) |
| **ARCHIVED** | false | ARCHIVED | Да | Нет (ожидается семантика) |
| **Soft Deleted** | true | любой | Нет | Нет |

### Ключевое наблюдение

У Program **3 различимых состояния**, но только **2 различимых бита**:

1. Активна, не опубликована: `isDeleted=false, publishedVersion=null`
2. Активна, опубликована: `isDeleted=false, publishedVersion>0`
3. Удалена: `isDeleted=true`

Состояния 1 и 2 имеют одинаковое поведение (видима, редактируема). Единственное различие — наличие опубликованной версии. Это не влияет на доступность.

У Curriculum **4 различимых состояния** (благодаря отдельному полю `status`):

1. DRAFT, не удалена
2. PUBLISHED, не удалена
3. ARCHIVED, не удалена
4. Soft Deleted (любой статус)

Разница между DRAFT, PUBLISHED и ARCHIVED — бизнес-семантическая и влияет на доступность операций.

---

## Step 4: Являются ли Archive и Soft Delete одной операцией?

### Анализ текущего кода

| Аспект | Archive (сейчас) | Delete (сейчас) |
|---|---|---|
| Английское название | `archive()` | `delete()` |
| Permission | `PROGRAM_DEACTIVATE` | `PROGRAM_DELETE` |
| Audit event | `PROGRAM_ARCHIVED` | `PROGRAM_DELETED` |
| Что делает | `unpublish()` | `markDeleted()` |
| Меняет `isDeleted`? | Нет | **Да** |
| Program недоступна после? | Нет | **Да** |
| Можно отменить? | Да (publish снова) | Да (restore) |

**Ответ: НЕТ, сегодня это разные операции.**

Но различие не в бизнес-семантике, а в **исторической случайности**. Archive — это незавершённая операция, которая должна была стать чем-то большим, но осталась как `unpublish`.

### Правильный вопрос

**Должны ли Archive и Soft Delete быть одной операцией в будущем?**

Ответ зависит от того, какую бизнес-семантику мы вкладываем в Archive. Если Archive — это «завершение жизненного цикла Program», то оно должно включать `markDeleted()`. Если Archive — это «временное скрытие с возможностью возврата», то это отдельная операция.

---

## Step 5: Почему текущий archive() делает только unpublish()?

### Гипотезы

**1. Историческое наследие** ← НАИБОЛЕЕ ВЕРОЯТНО

В V5 (legacy `program_curriculum`) была полноценная программа с `is_active` флагом. `archive()` мог деактивировать `program_curriculum`. При миграции на новую модель (V6+), Program получила `ContentBaseEntity` с `isDeleted`, но archive() остался как legacy-операция `unpublish()`.

**2. Незавершённая реализация**

Archive Guard никогда не был реализован. Кто-то начал, но остановился на `unpublish()`. Это объясняет, почему `PROGRAM_ARCHIVED` audit event уже существует, но делает не то, что ожидается.

**3. Сознательное решение — НЕТ**

Нет evidence в коде (комментариев, ADR, документации), что archive=unpublish было сознательным. Вероятнее всего, это технический долг.

**4. Доказательства**

| Факт | Указывает на |
|---|---|
| `PROGRAM_ARCHIVED` событие существует, но делает unpublish | Незавершённая работа |
| `PROGRAM_DEACTIVATE` permission привязан к archive | Планировалось, что archive = deactivate |
| Нет preconditions | Никто не проектировал Archive Guard |
| Iteration 3 добавила Curriculum Restore, но Program Restore отсутствует | Program lifecycle ещё не был проработан |

**Вывод**: `archive()` делает только `unpublish()` из-за **незавершённой реализации** (технический долг). Это не сознательное решение, не legacy-наследие, а разрыв между задумкой и реализацией.

---

## Step 6: Варианты архитектуры

### Option A: Archive = Soft Delete

**Суть**: Устраняем Archive как отдельную операцию. `POST /{id}/archive` становится синонимом `DELETE /{id}`. Или удаляем archive endpoint и оставляем только delete.

```
Publish
    ↓
Unpublish (отдельная операция, не Archive)
    ↓
Delete / Archive (= Soft Delete)
    ↓
Restore
```

**Плюсы**:
- Устраняет путаницу между Archive и Delete
- Программ становятся неактивными через isDeleted
- Restore возвращает Program в исходное состояние
- Простая модель: 2 состояния — активно и удалено
- Все существующие Audit события остаются валидными

**Минусы**:
- Теряется бизнес-смысл «архива» как промежуточного состояния между активным и удалённым
- Невозможно отличить «архивную» Program от «удалённой» (одинаковый isDeleted)
- Archive Guard нужен на DELETE, а не на archive
- Пользователи теряют возможность «мягко» скрыть Program

**Риски**:
- DELETE уже используется для «я хочу это безвозвратно удалить». Если Archive = Delete, пользователи могут бояться нажимать Archive.
- Audit: PROGRAM_ARCHIVED и PROGRAM_DELETED будут означать одно и то же.

### Option B: Archive = Business Archive (отдельное бизнес-состояние)

**Суть**: Вводим явное бизнес-состояние для Program. Archive переводит Program в специальное состояние, отличное и от удаления, и от публикации.

**Три варианта реализации**:

**B1 — С флагом `is_archived`**: Добавить `Boolean isArchived` поле.

```
Active (isDeleted=false, isArchived=false)
    ↓
Archived (isDeleted=false, isArchived=true)
    ↓
Deleted (isDeleted=true, isArchived=any)
```

**B2 — С enum `ProgramStatus`**: Добавить `ProgramStatus { ACTIVE, ARCHIVED }`.

```
ACTIVE → ARCHIVED → Soft Deleted
```

**B3 — Использовать `publishedVersion` как индикатор (текущее поведение плюс Preconditions)**

Оставить archive = unpublish, но добавить Archive Guard (preconditions). Разница между «не опубликована» и «архивирована» будет неразличима технически, но бизнес-процесс будет подразумевать, что после Archive Program больше не меняется.

**Не рекомендуется B3** — она не решает проблему семантики.

**Плюсы (B1/B2)**:
- Чёткое различие: Active → Archived → Deleted
- Archive Guard имеет смысл — защищает переход из Active в Archived
- Restore может восстанавливать как из Archived, так и из Deleted
- GradeSubject может проверять `isArchived` родительской Program
- Audit: PROGRAM_ARCHIVED означает реальный архив

**Минусы (B1/B2)**:
- Нужно новое поле в БД (миграция)
- Нужно обновить все JPA-запросы (фильтрация по isArchived)
- Усложнение модели — ещё одно состояние
- Нужно решить: влияет ли Archive на видимость в списках (GradeSubject с archived Program — показывать?)
- Нужно решить: можно ли редактировать Archived Program?

**Риски (B1/B2)**:
- Изменение схемы БД
- Регрессия в существующих запросах (все фильтруют по `isDeleted=false`, но не по `isArchived`)
- Конфликт с Iteration 3 Restore (Restore Curriculum проверяет Parent Program — если Program archived, а не deleted, Curriculum найдет Program, но это ок)

### Option C: Полное разделение — 5 операций

**Суть**: Каждая операция имеет уникальную семантику. Вводим полноценный статусный жизненный цикл как у Curriculum.

```
[Draft] ──publish──→ [Published] ──unpublish──→ [Draft]
   ↑                      │                          │
   │                      ├──archive──→ [Archived]    │
   │                      │              │           │
   │                      │              ├──restore──┘
   │                      │              │
   │                      └──delete─────→ [Soft Deleted]
   │                                        │
   └────────────restore─────────────────────┘
```

**Статусы Program (новый enum)**:
```
PROGRAM_STATUS: DRAFT, PUBLISHED, ARCHIVED
```

| Операция | Семантика | Куда переходит | Меняет isDeleted? |
|---|---|---|---|
| Publish | Зафиксировать версию | DRAFT → PUBLISHED | Нет |
| Unpublish | Отозвать опубликованную версию | PUBLISHED → DRAFT | Нет |
| Archive | Завершить активное использование | PUBLISHED/DRAFT → ARCHIVED | Нет |
| Delete | Техническое удаление (soft delete) | любой → DELETED | **Да** |
| Restore (from Deleted) | Восстановить из технического удаления | DELETED → исходный статус | Нет (isDeleted=false) |
| Restore (from Archived) | Реактивировать | ARCHIVED → DRAFT | Нет |

**Плюсы**:
- Максимально точная семантика
- Совместимость с Curriculum жизненным циклом
- Archive Guard защищает PUBLISHED/DRAFT → ARCHIVED
- Delete остаётся технической операцией
- Restore работает и для Archived, и для Deleted

**Минусы**:
- Сложность — 5 операций вместо 3
- Нужна миграция БД (новое поле status)
- Нужно обновить все запросы
- Пользователям сложнее понять жизненный цикл
- Нужно определить: можно ли редактировать ARCHIVED Program?

**Риски**:
- Overengineering — для Program не требуется такой сложный lifecycle
- Curriculum имеет 3 статуса, потому что КТП — core business entity. Program — структурная единица
- Избыточность: PUBLISHED vs DRAFT для Program редко имеет значение (Program публикуется редко)

---

## Step 7: Влияние на платформу

### Option A (Archive = Soft Delete)

| Компонент | Влияние |
|---|---|
| **Education System** | Не влияет. Program удаляется, EducationSystem не теряет ссылки (FK nullable, без cascade). |
| **Program** | Archive = Delete. Два действия становятся одним. |
| **GradeSubject** | `program_id` указывает на удалённую запись. GradeSubject становится «сиротой». Queries фильтруют `isDeleted=false` на Program — GradeSubject не будет найден при join через Program. |
| **Curriculum** | Непрямое влияние через GradeSubject. |
| **Topic/Lesson/Activity** | Непрямое. |
| **Draft** | Не влияет. Draft привязан к content_type/content_id, не к Program. |
| **Permissions** | `PROGRAM_DEACTIVATE` и `PROGRAM_DELETE` становятся дублирующими. Нужно объединить или удалить один. |
| **Audit** | `PROGRAM_ARCHIVED` и `PROGRAM_DELETED` — разные события с одинаковым эффектом. Можно оставить как есть (разные бизнес-сценарии). |
| **Restore** | Нужно добавить `PROGRAM_RESTORED` / `PROGRAM_RESTORE_FAILED` (как Iteration 3). |
| **Frontend** | Одна кнопка вместо двух. Меняется UX. |
| **API** | `POST /{id}/archive` и `DELETE /{id}` делают одно и то же. Нужно решить, что оставить. |

### Option B (Business Archive)

| Компонент | Влияние |
|---|---|
| **Education System** | Не влияет. |
| **Program** | Добавляется `isArchived` или `status`. Миграция БД. |
| **GradeSubject** | Нужно решить: показывать GradeSubject, если Program archived? Зависит от бизнес-правил. |
| **Curriculum** | Непрямое влияние. Если GradeSubject скрыт при archived Program, то Curriculum тоже не виден. |
| **Topic/Lesson/Activity** | Непрямое. |
| **Draft** | Не влияет. |
| **Permissions** | `PROGRAM_DEACTIVATE` = Archive, `PROGRAM_DELETE` = Delete. Разные permission для разных операций. Корректно. |
| **Audit** | `PROGRAM_ARCHIVED` = реальный архив. Корректно. |
| **Restore** | Restore из Deleted и Restore из Archived — разные операции. Нужно определить семантику. |
| **Frontend** | Три кнопки: Archive, Delete, Restore. Понятный UX. |
| **API** | `POST /{id}/archive` меняет статус, `DELETE /{id}` удаляет. Чёткое разделение. |
| **DB** | Миграция: `ALTER TABLE program ADD COLUMN is_archived BOOLEAN DEFAULT false`. |

### Option C (Полное разделение)

| Компонент | Влияние |
|---|---|
| **Education System** | Не влияет. |
| **Program** | Добавляется `ProgramStatus` enum. Миграция БД. Больше состояний. |
| **GradeSubject** | Нужно решить: валиден ли GradeSubject при PUBLISHED, DRAFT, ARCHIVED Program? |
| **Curriculum** | Косвенно. |
| **Draft** | Не влияет. |
| **Permissions** | `PROGRAM_ACTIVATE` = Publish, `PROGRAM_DEACTIVATE` = Archive, `PROGRAM_DELETE` = Delete, `PROGRAM_RESTORE` = Restore (новый). |
| **Audit** | `PROGRAM_RESTORED` нужно добавить. |
| **Restore** | Два типа restore: из Archived → DRAFT, из Deleted → оригинальный статус. |
| **Frontend** | 5 кнопок — сложный UX. |
| **API** | Много эндпоинтов. |
| **DB** | Миграция: `ALTER TABLE program ADD COLUMN status VARCHAR(20) DEFAULT 'DRAFT'`. |

---

## Step 8: Совместимость с предыдущими итерациями

### Iteration 1 — Soft Delete

**Option A**: Совместима. Archive = Delete — это как раз то, что должны были сделать в Iteration 1, но не сделали для Program.

**Option B**: Совместима. Soft Delete остаётся технической операцией. Business Archive — новая операция. Два разных механизма.

**Option C**: Совместима. Soft Delete — только техническое удаление. Lifecycle — бизнес-операции.

### Iteration 3 — Curriculum Restore

**Option A**: Конфликт. `CurriculumService.restore()` проверяет, что Program не удалена (`programRepository.findByIdAndIsDeletedFalse`). Если Archive = Delete, то после архивирования Program Curriculum Restore не сможет найти родительскую Program. Нужно менять логику Curriculum Restore.

**Option B**: Совместима. Curriculum Restore проверяет `isDeleted=false`, а не `isArchived`. Если Program archived (но не deleted), Curriculum Restore найдёт её.

**Option C**: Совместима (как Option B).

### Partial Unique Indexes (Iteration 1B)

Все варианты совместимы. Partial indexes не затрагиваются.

### Performance Baseline (Iteration 2)

Все варианты совместимы. Нет изменений производительности.

### Future Lifecycle ADR (Iteration 5)

**Option A**: Противоречит. Lifecycle ADR будет определять семантику всех операций. Если Archive = Delete, то ADR не сможет определить Archive как отдельное состояние.

**Option B**: Совместима. Является фундаментом для Lifecycle ADR.

**Option C**: Совместима. Является надстройкой над Option B для Curriculum-style lifecycle.

---

## Step 9: Рекомендация

### Выбранный вариант: **Option B — Business Archive**

Вводим бизнес-архив как отдельное состояние Program через поле `is_archived`.

**Жизненный цикл Program после изменений**:

```
[Active] ──archive──→ [Archived] ──restore──→ [Active]
    │                      │
    └──delete─────────────→ [Soft Deleted]
                               │
                     └──restore──→ [Active]
```

### Почему Option B лучше остальных

| Критерий | Option A | Option B | Option C |
|---|---|---|---|
| Archive Guard имеет смысл | ❌ (Delete Guard) | ✅ | ✅ |
| Restore из Archived | ✅ (но = Restore из Deleted) | ✅ | ✅ |
| Различие Archive / Delete | ❌ | ✅ | ✅ |
| Простота модели | ✅ | ✅ | ❌ (сложно) |
| Миграция БД | ❌ (не нужна) | ✅ (минимальная) | ❌ (большая) |
| Совместимость с Curriculum Restore | ❌ | ✅ | ✅ |
| Совместимость с Iteration 3 | ❌ | ✅ | ✅ |
| Понятность для пользователя | ❌ (путаница) | ✅ | ❌ (сложно) |
| Масштабирование на GradeSubject | ✅ | ✅ | ❌ (overengineering) |

### Какие проблемы Option B решает

1. **Archive vs Delete**: чёткое различие. Archive — бизнес-операция завершения. Delete — техническое удаление.
2. **Archive Guard**: защищает переход Active → Archived, проверяя зависимости.
3. **Curriculum Restore (Iteration 3)**: Restore Curriculum может найти родительскую Program, если она archived, но не удалена.
4. **Restore Program**: можно восстановить как из Archived, так и из Deleted.
5. **Audit**: PROGRAM_ARCHIVED означает реальный архив, PROGRAM_DELETED — удаление. Нет путаницы.

### Какие компромиссы принимаются

1. **Дополнительное поле в БД**: `is_archived BOOLEAN DEFAULT false`. Миграция.
2. **Обновление запросов**: все запросы, которые должны исключать archived Program, нужно обновить (или решить, что archived Program видна в списках).
3. **Определение видимости**: нужно решить, видна ли archived Program в общих списках. Рекомендация: **не видна по умолчанию**, но доступна через фильтр «показать архивные».
4. **Restore из Archived vs Restore из Deleted**: `restore()` для Archived возвращает Program в Active. `restore()` для Deleted сначала восстанавливает isDeleted, затем нужно решить — в Active или Archived (рекомендация: в Active).

### Почему не Option C

Option C (Curriculum-style lifecycle с ProgramStatus DRAFT/PUBLISHED/ARCHIVED) — это **overengineering** для Program. Разница между DRAFT и PUBLISHED для Program не имеет бизнес-смысла: Program редко публикуется в том же смысле, что Curriculum. Program — структурная единица, а не учебный контент. Ей достаточно двух состояний: Active и Archived.

### Почему не Option A

Option A (Archive = Delete) создаёт конфликт с Iteration 3 (Curriculum Restore проверяет, что Program не удалена). Кроме того, стирает бизнес-различие между «я закончил использовать эту программу» и «я хочу это удалить». Пользователи потеряют возможность архивировать Program без потери доступа к Curriculum.

### Масштабирование на платформу

Option B естественно масштабируется:
- **GradeSubject**: может получить такой же lifecycle (Active → Archived → Deleted)
- **Curriculum**: уже имеет lifecycle (DRAFT → PUBLISHED → ARCHIVED) — это superset Option B
- **ProgramCurriculum** (будущее): тот же паттерн

### Следующий шаг

После утверждения семантики переходим к **модификации ProgramService.archive()**:
1. Добавить поле `is_archived` в Program
2. Archive = проверка Preconditions + установка `is_archived=true` + `unpublish()`
3. Delete = Soft Delete (markDeleted)
4. Restore = очистка is_archived (если archived) или isDeleted (если удалена)

Archive Guard будет защищать переход **Active → Archived**, а не Active → Deleted.

---

## Decision Log

| Решение | Значение |
|---|---|
| Archive ≠ Soft Delete | Разные бизнес-операции |
| Archive = Business Archive | Отдельное состояние is_archived |
| Delete = Soft Delete | Только техническая операция |
| Restore восстанавливает из обоих состояний | Из Archived → Active, из Deleted → Active |
| Program НЕ нужен Curriculum-style lifecycle | DRAFT/PUBLISHED/ARCHIVED избыточен для Program |
| GradeSubject может получить аналогичный lifecycle | Но в отдельной итерации |

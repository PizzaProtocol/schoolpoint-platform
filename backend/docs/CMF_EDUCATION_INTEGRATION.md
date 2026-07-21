# CMF-Education Integration Architecture

## 1. Назначение документа

Этот документ отвечает на вопрос: **Как CMF и Education Domain работают вместе?**

Документ определяет:
- Кто создает Draft
- Кто владеет опубликованной версией
- Где живет Version
- Кто хранит Snapshot
- Как происходит публикация
- Как создается новая версия
- Что видит пользователь при независимой публикации

Этот документ является **финальной проверкой** перед переходом к Database Model.

---

## 2. Разрешение противоречия Program ↔ GradeSubject

### 2.1. Проблема

Текущая модель содержит противоречие:
- Program содержит Curriculum (Entity)
- GradeSubject может существовать без Program (опциональная связь)
- GradeSubject имеет programId (опционально)

Это создает неясность: зачем тогда Program?

### 2.2. Решение

**Program — это метаданные, а не контейнер.**

Новая модель:
- **Program** — это метаданные программы (название, описание, цели)
- **GradeSubject** — это самостоятельный агрегат, который ссылается на Program по ID
- **Curriculum** — это Entity внутри GradeSubject (не внутри Program)

**Обоснование:**
- Program не содержит GradeSubject напрямую
- GradeSubject может существовать без Program (опциональная связь)
- Program — это способ группировки GradeSubject по программам
- Curriculum — это учебный план для конкретного класса в рамках GradeSubject

### 2.3. Новая структура

```
Program (Aggregate Root)
├── programId: Long
├── title: String
├── description: String
├── goals: String
└── auditInfo: AuditInfo

GradeSubject (Aggregate Root)
├── gradeSubjectId: Long
├── programId: Long (опциональная ссылка на Program)
├── subjectId: Long (ссылка на Subject из Dictionary)
├── gradeId: Long (ссылка на Grade из Dictionary)
├── code: String
├── title: String
├── description: String
├── curricula: List<Curriculum> (Entity)
└── auditInfo: AuditInfo

Curriculum (Entity внутри GradeSubject)
├── curriculumId: Long
├── gradeSubjectId: Long (ссылка на GradeSubject)
├── gradeLevel: String
├── title: String
├── hours: Integer
└── sortOrder: Integer
```

### 2.4. Последствия

- Program — это метаданные, не контейнер
- GradeSubject — самостоятельный агрегат
- Curriculum — Entity внутри GradeSubject
- Связь GradeSubject → Program опциональная
- Program может существовать без GradeSubject (например, для описания программы)
- GradeSubject может существовать без Program (например, для разовых курсов)

---

## 3. Модель версионирования

### 3.1. Проблема

Если каждый агрегат публикуется независимо, возникает вопрос:
- Program v1 опубликована
- Lesson v2 опубликован отдельно
- Что видит пользователь?

### 3.2. Решение

**Snapshot-based versioning (независимое версионирование)**

Каждый агрегат:
- Имеет собственную версию
- Хранит собственный ContentSnapshot
- Публикуется независимо
- Пользователь видит **композицию последних опубликованных версий**

**Пример:**
- Program v1 (опубликована 01.01.2024)
- GradeSubject v1 (опубликован 01.01.2024)
- Topic v1 (опубликован 01.01.2024)
- Lesson v2 (опубликован 15.01.2024)

Пользователь видит:
- Program v1
- GradeSubject v1
- Topic v1
- Lesson v2

Это **нормально** и **ожидаемо**.

### 3.3. Обоснование

**Почему независимое версионирование?**

1. **Гибкость:** Можно обновить Lesson, не пересоздавая всю Program
2. **Производительность:** Не нужно пересоздавать все версии при изменении одного элемента
3. **Масштабируемость:** Каждый агрегат управляет своей версией
4. **DDD-совместимость:** Каждый агрегат независим

**Почему не composite versioning?**

1. **Сложность:** Tree версий слишком сложная
2. **Производительность:** Изменение Lesson требует пересоздания версий Topic, GradeSubject, Program
3. **Жесткость:** Нельзя обновить Lesson без обновления всей Program

### 3.4. Модель данных

**Каждый агрегат хранит:**
- `currentVersion: Integer` — номер текущей версии
- `publishedVersion: Integer` — номер опубликованной версии
- `draftVersion: Integer` — номер рабочей версии (если есть)

**ContentSnapshot хранится в CMF:**
- CMF хранит все ContentSnapshot
- Education Domain хранит только ссылки на Snapshot (snapshotId)
- При публикации CMF создает Snapshot и возвращает snapshotId

---

## 4. Взаимодействие CMF и Education Domain

### 4.1. Кто создает Draft?

**Education Domain создает Draft через CMF.**

**Поток:**
1. Пользователь создает Lesson
2. Education Domain создает Lesson (агрегат, получает lessonId)
3. Education Domain вызывает CMF: `DraftService.createDraft(ContentType.LESSON, lessonId, lessonData)`
4. CMF создает Draft с заполненным ContentReference (contentType + contentId)
5. CMF сохраняет связь (contentType + contentId → Draft) в своей базе данных

**Ответственность:**
- Education Domain — создает агрегат
- CMF — создает Draft и хранит связь с агрегатом

**Важно:** Education Domain не хранит draftId. Draft всегда находится через CMF по (contentType, contentId).

### 4.2. Кто владеет опубликованной версией?

**Education Domain владеет опубликованной версией.**

**Поток:**
1. CMF публикует Draft
2. CMF создает ContentSnapshot (Entity с snapshotId)
3. CMF генерирует событие: `DraftPublishedEvent(contentType, contentId, snapshotId, versionNumber)`
4. Education Domain обрабатывает событие
5. Education Domain сохраняет `snapshotId` и `versionNumber` в агрегате

**Ответственность:**
- CMF — создает Snapshot
- Education Domain — хранит ссылку на Snapshot (snapshotId)

### 4.3. Где живет Version?

**Version живет в CMF как ContentSnapshot.**

**Поток:**
1. CMF хранит ContentSnapshot (immutable)
2. Education Domain хранит ссылку на Snapshot (snapshotId)
3. При необходимости Education Domain запрашивает Snapshot из CMF

**Ответственность:**
- CMF — хранит Snapshot
- Education Domain — хранит ссылку

### 4.4. Кто хранит Snapshot?

**CMF хранит Snapshot.**

**Поток:**
1. При публикации CMF создает ContentSnapshot
2. CMF сохраняет Snapshot в своей базе данных
3. CMF возвращает snapshotId в Education Domain
4. Education Domain сохраняет snapshotId в агрегате

**Ответственность:**
- CMF — хранит Snapshot
- Education Domain — хранит snapshotId

### 4.5. Как происходит публикация?

**Публикация — это совместный процесс CMF и Education Domain.**

**Поток:**
1. Пользователь инициирует публикацию
2. Education Domain вызывает CMF: `PublishingService.publish(draftId)`
3. CMF проверяет workflow (Draft должен быть APPROVED)
4. CMF создает ContentSnapshot
5. CMF обновляет состояние Draft (PUBLISHED)
6. CMF генерирует событие: `DraftPublishedEvent(draftId, snapshotId, versionNumber)`
7. Education Domain обрабатывает событие
8. Education Domain обновляет агрегат: `publishedVersion = versionNumber`, `snapshotId = snapshotId`

**Ответственность:**
- CMF — проверяет workflow, создает Snapshot, обновляет Draft
- Education Domain — обновляет агрегат

### 4.6. Как создается новая версия Lesson?

**Создание новой версии — это редактирование опубликованного Lesson.**

**Поток:**
1. Пользователь открывает опубликованный Lesson
2. Education Domain загружает Lesson (с snapshotId)
3. Education Domain вызывает CMF: `DraftService.createDraftFromSnapshot(snapshotId)`
4. CMF загружает ContentSnapshot по snapshotId
5. CMF создает новый Draft на основе Snapshot (с тем же contentId)
6. CMF сохраняет связь (contentType + contentId → новый Draft)
7. Пользователь редактирует Draft через CMF
8. При публикации CMF создает новый Snapshot
9. CMF генерирует событие: `DraftPublishedEvent(contentType, contentId, newSnapshotId, versionNumber)`
10. Education Domain обновляет Lesson: `publishedVersion = versionNumber`, `snapshotId = newSnapshotId`

**Ответственность:**
- CMF — создает Draft из Snapshot, хранит связь с агрегатом
- Education Domain — управляет агрегатом

**Важно:** Education Domain не хранит draftId. Новый Draft находится через CMF по (contentType, contentId).

### 4.7. Что происходит при публикации Program?

**Публикация Program — это публикация метаданных Program.**

**Поток:**
1. Пользователь инициирует публикацию Program
2. Education Domain вызывает CMF: `PublishingService.publish(draftId)`
3. CMF публикует Program
4. CMF генерирует событие: `DraftPublishedEvent(draftId, snapshotId, versionNumber)`
5. Education Domain обновляет Program: `publishedVersion = versionNumber`, `snapshotId = snapshotId`

**Важно:**
- Публикация Program **НЕ** публикует GradeSubject
- GradeSubject публикуются независимо
- Пользователь видит Program v1, но GradeSubject могут быть разных версий

### 4.8. Что происходит при публикации Topic?

**Публикация Topic — это публикация метаданных Topic.**

**Поток:**
1. Пользователь инициирует публикацию Topic
2. Education Domain вызывает CMF: `PublishingService.publish(draftId)`
3. CMF публикует Topic
4. CMF генерирует событие: `DraftPublishedEvent(draftId, snapshotId, versionNumber)`
5. Education Domain обновляет Topic: `publishedVersion = versionNumber`, `snapshotId = snapshotId`

**Важно:**
- Публикация Topic **НЕ** публикует Lesson
- Lesson публикуются независимо
- Пользователь видит Topic v1, но Lesson могут быть разных версий

### 4.9. Что происходит при публикации Lesson?

**Публикация Lesson — это публикация Lesson со всеми Activity.**

**Поток:**
1. Пользователь инициирует публикацию Lesson
2. Education Domain вызывает CMF: `PublishingService.publish(draftId)`
3. CMF публикует Lesson (включая все Activity)
4. CMF генерирует событие: `DraftPublishedEvent(draftId, snapshotId, versionNumber)`
5. Education Domain обновляет Lesson: `publishedVersion = versionNumber`, `snapshotId = snapshotId`

**Важно:**
- Публикация Lesson публикует **все Activity** как часть Lesson
- Activity не публикуются отдельно
- Lesson — это граница публикации

---

## 5. Детальные сценарии

### 5.1. Сценарий: Создание нового Lesson

**Действия:**
1. Пользователь создает Lesson
2. Education Domain создает Lesson (агрегат, получает lessonId)
3. Education Domain вызывает CMF: `DraftService.createDraft(ContentType.LESSON, lessonId, lessonData)`
4. CMF создает Draft (статус: DRAFT) с заполненным ContentReference
5. CMF сохраняет связь (LESSON + lessonId → Draft)

**Результат:**
- Lesson создан (агрегат)
- Draft создан (в CMF)
- Статус Draft: DRAFT
- Связь LESSON + lessonId → Draft хранится в CMF

### 5.2. Сценарий: Редактирование Draft

**Действия:**
1. Пользователь открывает Draft
2. Education Domain загружает Lesson
3. Education Domain вызывает CMF: `DraftService.getDraftByContentReference(ContentType.LESSON, lessonId)`
4. CMF находит Draft по связи (LESSON + lessonId) и возвращает Draft с данными
5. Пользователь редактирует Draft
6. Пользователь сохраняет Draft
7. Education Domain вызывает CMF: `DraftService.updateDraft(draftId, newData)`
8. CMF обновляет Draft

**Результат:**
- Draft обновлен (в CMF)
- Lesson (агрегат) не изменен

### 5.3. Сценарий: Отправка на проверку

**Действия:**
1. Пользователь отправляет Draft на проверку
2. Education Domain вызывает CMF: `WorkflowService.transition(draftId, "submit")`
3. CMF проверяет workflow (DRAFT → SUBMITTED)
4. CMF обновляет статус Draft: SUBMITTED
5. CMF генерирует событие: `DraftSubmittedEvent(contentType, contentId)`

**Результат:**
- Статус Draft: SUBMITTED
- Lesson (агрегат) не изменен

### 5.4. Сценарий: Одобрение и публикация

**Действия:**
1. Рецензент одобряет Draft
2. Education Domain вызывает CMF: `WorkflowService.transition(draftId, "approve")`
3. CMF обновляет статус Draft: APPROVED
4. Пользователь инициирует публикацию
5. Education Domain вызывает CMF: `PublishingService.publish(draftId)`
6. CMF проверяет workflow (APPROVED → PUBLISHED)
7. CMF создает ContentSnapshot (Entity с snapshotId)
8. CMF обновляет статус Draft: PUBLISHED
9. CMF генерирует событие: `DraftPublishedEvent(contentType, contentId, snapshotId, versionNumber)`
10. Education Domain обрабатывает событие
11. Education Domain обновляет Lesson: `publishedVersion = versionNumber`, `snapshotId = snapshotId`

**Результат:**
- Draft опубликован (в CMF)
- Snapshot создан (в CMF)
- Lesson обновлен (в Education Domain)
- Пользователь видит Lesson v1

### 5.5. Сценарий: Редактирование опубликованного Lesson

**Действия:**
1. Пользователь открывает опубликованный Lesson
2. Education Domain загружает Lesson (с `snapshotId`)
3. Education Domain вызывает CMF: `DraftService.createDraftFromSnapshot(snapshotId)`
4. CMF загружает Snapshot
5. CMF создает новый Draft на основе Snapshot (с тем же contentId)
6. CMF сохраняет связь (LESSON + lessonId → новый Draft)
7. Пользователь редактирует Draft
8. Пользователь отправляет на проверку
9. Рецензент одобряет
10. Пользователь публикует
11. CMF создает новый Snapshot (v2)
12. CMF генерирует событие: `DraftPublishedEvent(contentType, contentId, newSnapshotId, versionNumber=2)`
13. Education Domain обновляет Lesson: `publishedVersion = 2`, `snapshotId = newSnapshotId`

**Результат:**
- Lesson v2 опубликован
- Snapshot v2 создан
- Пользователь видит Lesson v2

### 5.6. Сценарий: Независимая публикация Lesson

**Действия:**
1. Program v1 опубликована (01.01.2024)
2. GradeSubject v1 опубликован (01.01.2024)
3. Topic v1 опубликован (01.01.2024)
4. Lesson v1 опубликован (01.01.2024)
5. Пользователь редактирует Lesson
6. Lesson v2 опубликован (15.01.2024)

**Результат:**
- Пользователь видит:
  - Program v1
  - GradeSubject v1
  - Topic v1
  - Lesson v2

**Это нормально.** Каждый агрегат имеет свою версию.

---

## 6. Таблица ответственности

| Операция | CMF | Education Domain |
|----------|-----|------------------|
| Создание агрегата | — | ✅ Создает агрегат |
| Создание Draft | ✅ Создает Draft | ✅ Вызывает CMF |
| Редактирование Draft | ✅ Хранит данные | ✅ Вызывает CMF |
| Отправка на проверку | ✅ Обновляет статус | ✅ Вызывает CMF |
| Одобрение | ✅ Обновляет статус | ✅ Вызывает CMF |
| Публикация | ✅ Создает Snapshot | ✅ Обновляет агрегат |
| Хранение Snapshot | ✅ Хранит Snapshot | ✅ Хранит snapshotId |
| Загрузка Snapshot | ✅ Возвращает Snapshot | ✅ Запрашивает Snapshot |
| Создание Draft из Snapshot | ✅ Создает Draft | ✅ Вызывает CMF |

---

## 7. Модель данных

### 7.1. Education Domain (агрегат)

```
Lesson (Aggregate Root)
├── lessonId: Long
├── topicId: Long
├── title: String
├── description: String
├── estimatedMinutes: Integer
├── sortOrder: Integer
├── activities: List<Activity>
├── currentVersion: Integer (номер текущей версии)
├── publishedVersion: Integer (номер опубликованной версии)
├── snapshotId: UUID (ссылка на Snapshot в CMF, опционально)
└── auditInfo: AuditInfo
```

**Важно:** Lesson не хранит draftId. Draft находится через CMF по (contentType, contentId).

### 7.2. CMF (Draft)

```
Draft (Aggregate Root)
├── draftId: Long
├── contentReference: ContentReference (contentType, contentId)
├── contentType: ContentType
├── workflowState: WorkflowState
├── ownership: Ownership
├── visibility: Visibility
├── contentData: ContentData (JSON)
└── auditInfo: AuditInfo
```

### 7.3. CMF (ContentSnapshot)

```
ContentSnapshot (Entity)
├── snapshotId: UUID
├── contentType: ContentType
├── contentId: Long
├── versionNumber: Integer
├── data: ContentData (JSON)
├── publishedAt: Instant
├── publishedById: Long
└── snapshotHash: String
```

**Важно:** ContentSnapshot — это Entity (имеет snapshotId), а не Value Object.

---

## 8. Проверка непротиворечивости

### 8.1. Нет ли противоречий в создании Draft?

**✅ Нет противоречий.**
- Education Domain создает агрегат
- CMF создает Draft
- CMF хранит связь (contentType, contentId → Draft)
- Education Domain не хранит draftId

### 8.2. Нет ли противоречий в публикации?

**✅ Нет противоречий.**
- CMF создает Snapshot
- CMF генерирует событие
- Education Domain обновляет агрегат

### 8.3. Нет ли противоречий в версионировании?

**✅ Нет противоречий.**
- Каждый агрегат имеет свою версию
- Snapshot хранится в CMF
- Education Domain хранит snapshotId

### 8.4. Нет ли противоречий в независимой публикации?

**✅ Нет противоречий.**
- Каждый агрегат публикуется независимо
- Пользователь видит композицию последних версий
- Это нормально и ожидаемо

### 8.5. Нет ли противоречий в Program ↔ GradeSubject?

**✅ Нет противоречий.**
- Program — метаданные, не контейнер
- GradeSubject — самостоятельный агрегат
- Curriculum — Entity внутри GradeSubject
- Связь GradeSubject → Program опциональная

---

## 9. Финальный вердикт

✅ **CMF-Education Integration Architecture непротиворечива.**

**Архитектуру можно замораживать и переходить к Database Model.**

### Ключевые решения:

1. **Program — метаданные, не контейнер**
2. **GradeSubject — самостоятельный агрегат**
3. **Curriculum — Entity внутри GradeSubject**
4. **Независимое версионирование (Snapshot-based)**
5. **CMF хранит Snapshot, Education Domain хранит snapshotId**
6. **Пользователь видит композицию последних опубликованных версий**
7. **Каждый агрегат публикуется независимо**
8. **Education Domain не хранит draftId** — Draft находится через CMF по (contentType, contentId)
9. **ContentSnapshot — Entity** (имеет snapshotId), а не Value Object
10. **ContentReference всегда содержит contentId** — агрегат создается до Draft

### Следующий шаг:

**Database Model** — проектирование схемы базы данных для CMF и Education Domain.

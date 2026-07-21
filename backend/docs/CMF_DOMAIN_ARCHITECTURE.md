# CMF Domain Architecture

## 1. Обзор Bounded Context

### 1.1. Назначение

Content Management Framework (CMF) — инфраструктурный bounded context, обеспечивающий управление жизненным циклом любого образовательного контента.

CMF **не знает** предметную область образования. Он не знает, что такое Topic, Lesson, Quiz или Question. CMF предоставляет универсальные механизмы:

- Управление рабочими копиями (Draft)
- Управление процессом рецензирования (ModerationTask)
- Конфигурируемые workflow
- Управление владением (Ownership)
- Управление видимостью (Visibility)
- Публикация (Publishing)

### 1.2. Границы контекста

**Входит в CMF:**
- Draft и его жизненный цикл
- ModerationTask и процесс рецензирования
- Workflow конфигурации
- Ownership модель
- Visibility модель
- Publishing механизм
- ContentType Registry
- ContentSnapshot (снимок при публикации)

**Не входит в CMF:**
- Topic, Lesson, Quiz, Question (Education Domain)
- Program, Curriculum, GradeSubject (Education Domain)
- Роли и permissions (RBAC Context)
- Пользователи (Identity Context)
- Оценки и прогресс (Assessment Context)

### 1.3. Зависимости

```
CMF → RBAC (однонаправленная, через Policy)
CMF ← Education Domain (Education Domain использует CMF)
CMF → Identity (получает информацию о пользователях)
```

CMF **не зависит** от Education Domain. Взаимодействие происходит через контракты:
- `ContentType` (enum)
- `ContentReference` (value object)
- `ContentSnapshot` (value object)
- `ContentTypeRegistry` (domain service)

---

## 2. Агрегаты

### 2.1. Draft (Aggregate Root)

**Назначение:** Рабочая копия контента. Основное рабочее пространство автора.

**Ответственность:**
- Хранение рабочих данных контента
- Управление собственным жизненным циклом через Workflow
- Хранение ownership информации
- Хранение visibility настроек
- Фиксация audit trail
- Создание ContentSnapshot при публикации

**Границы:**
- Draft живет своей жизнью, независимо от опубликованного контента
- Draft может существовать без опубликованного контента (новый материал)
- Draft может существовать вместе с опубликованным контентом (редактирование)
- При удалении Draft опубликованный контент не затрагивается

**Состав:**

```
Draft (Aggregate Root)
│
├── draftId: Long                          // уникальный идентификатор
├── contentReference: ContentReference     // ссылка на контент (тип + ID)
├── contentType: ContentType               // тип контента (TOPIC, LESSON, ...)
│
├── workflowState: WorkflowState           // текущее состояние workflow
├── workflowHistory: List<WorkflowTransition>  // история переходов
│
├── ownership: Ownership                   // информация о владении
├── visibility: Visibility                 // настройки видимости
├── auditInfo: AuditInfo                   // аудиторская информация
│
├── contentData: ContentData               // рабочие данные контента
│
└── version: Long                          // optimistic lock
```

**Инварианты:**
- Draft имеет ровно одно текущее состояние workflow
- Draft имеет ровно одного автора (author не может быть null)
- Draft в состоянии PUBLISHED не может быть отредактирован (только через создание нового Draft)
- Draft в состоянии UNDER_REVIEW не может быть отредактирован автором
- ContentReference заполняется при создании Draft и не изменяется
- ContentReference.contentId не может быть null (агрегат создается до Draft)
- При переходе в PUBLISHED создается ContentSnapshot

**Жизненный цикл Draft:**

```
                    ┌──────────────────────────────────────────────┐
                    │                                              │
                    ▼                                              │
┌─────────┐    ┌──────────┐    ┌───────────────┐    ┌──────────┐ │
│  DRAFT   │───▶│SUBMITTED │───▶│UNDER_REVIEW   │───▶│ APPROVED │ │
│          │    │          │    │               │    │          │ │
└─────────┘    └──────────┘    └───────────────┘    └──────────┘ │
     ▲                                │                   │       │
     │                                ▼                   ▼       │
     │                    ┌───────────────────┐    ┌──────────┐   │
     └────────────────────│CHANGES_REQUESTED  │    │PUBLISHED │───┘
                          │                   │    │          │
                          └───────────────────┘    └──────────┘
                                                       │
                                                       ▼
                                                  ┌──────────┐
                                                  │ ARCHIVED │
                                                  │          │
                                                  └──────────┘
                                                       │
                                                       ▼
                                                  ┌─────────┐
                                                  │  DRAFT   │ (restore)
                                                  └─────────┘
```

**Допустимые переходы:**

| Из | В | Действие | Инициатор |
|----|---|----------|-----------|
| DRAFT | SUBMITTED | submit | Автор |
| SUBMITTED | UNDER_REVIEW | assign_reviewer | Система / Администратор |
| UNDER_REVIEW | APPROVED | approve | Рецензент |
| UNDER_REVIEW | CHANGES_REQUESTED | request_changes | Рецензент |
| UNDER_REVIEW | REJECTED | reject | Рецензент |
| CHANGES_REQUESTED | DRAFT | resubmit | Автор |
| CHANGES_REQUESTED | SUBMITTED | submit | Автор |
| APPROVED | PUBLISHED | publish | Публикатор |
| PUBLISHED | ARCHIVED | archive | Публикатор / Владелец |
| ARCHIVED | DRAFT | restore | Публикатор / Владелец |

**Запрещенные переходы:**
- PUBLISHED → DRAFT напрямую (только через ARCHIVED)
- APPROVED → DRAFT напрямую (только через PUBLISHED)
- Любой → DRAFT, кроме CHANGES_REQUESTED → DRAFT и ARCHIVED → DRAFT

---

### 2.2. ModerationTask (Aggregate Root)

**Назначение:** Задача рецензирования. Фиксирует процесс проверки контента рецензентом.

**Ответственность:**
- Хранение информации о задаче рецензирования
- Фиксация решений рецензента
- Хранение комментариев
- Управление собственным жизненным циклом

**Границы:**
- ModerationTask создается при отправке Draft на проверку
- ModerationTask привязан к конкретному Draft
- ModerationTask может иметь нескольких рецензентов (future)
- При удалении Draft ModerationTask также удаляется

**Состав:**

```
ModerationTask (Aggregate Root)
│
├── taskId: Long                           // уникальный идентификатор
├── draftId: Long                          // ссылка на Draft
├── contentType: ContentType               // тип контента
│
├── status: ModerationStatus               // статус задачи
│   // PENDING, ASSIGNED, IN_PROGRESS, COMPLETED, CANCELLED
│
├── reviewer: ReviewerInfo                 // информация о рецензенте
├── decisions: List<ModerationDecision>    // список решений
├── comments: List<ModerationComment>      // список комментариев
│
├── createdAt: Instant                     // дата создания
├── completedAt: Instant                   // дата завершения
│
└── version: Long                          // optimistic lock
```

**Инварианты:**
- ModerationTask всегда привязан к существующему Draft
- ModerationTask имеет хотя бы одно решение при статусе COMPLETED
- Решение не может быть изменено после фиксации (immutable)
- Комментарий не может быть добавлен после завершения задачи

---

## 3. Сущности (Entities)

### 3.1. WorkflowTransition (Entity, часть Draft)

**Назначение:** Фиксация одного перехода состояния Draft.

**Состав:**

```
WorkflowTransition (Entity)
│
├── transitionId: Long
├── fromState: WorkflowState
├── toState: WorkflowState
├── action: String                         // действие (submit, approve, ...)
├── actorId: Long                          // кто выполнил
├── comment: String                        // комментарий (опционально)
├── timestamp: Instant                     // когда выполнен
```

### 3.2. ModerationDecision (Entity, часть ModerationTask)

**Назначение:** Фиксация решения рецензента.

**Состав:**

```
ModerationDecision (Entity)
│
├── decisionId: Long
├── reviewerId: Long                       // кто принял решение
├── decision: DecisionType                 // APPROVED, REJECTED, CHANGES_REQUESTED
├── comment: String                        // комментарий к решению
├── timestamp: Instant                     // когда принято
```

### 3.3. ModerationComment (Entity, часть ModerationTask)

**Назначение:** Комментарий к задаче рецензирования.

**Состав:**

```
ModerationComment (Entity)
│
├── commentId: Long
├── authorId: Long                         // автор комментария
├── text: String                           // текст комментария
├── createdAt: Instant                     // дата создания
├── parentCommentId: Long                  // родительский комментарий (опционально)
```

---

## 4. Объекты-значения (Value Objects)

### 4.1. ContentReference

**Назначение:** Ссылка на контент. Связывает CMF с Education Domain.

**Состав:**

```
ContentReference (Value Object)
│
├── contentType: ContentType               // тип контента
└── contentId: Long                        // идентификатор агрегата (не может быть null)
```

**Инварианты:**
- contentType не может быть null
- contentId не может быть null (агрегат создается до Draft)
- ContentReference не изменяется после создания Draft

### 4.2. ContentType (Enum)

**Назначение:** Тип контента. Регистрируется через ContentTypeRegistry.

**Важно:** ContentType содержит только Aggregate Roots. Entities (Curriculum, Activity) не имеют собственных Draft и публикуются в составе Snapshot родительского Aggregate Root.

```
ContentType (Enum)
│
├── PROGRAM                                // Education Domain (Aggregate Root)
├── GRADE_SUBJECT                          // Education Domain (Aggregate Root)
├── TOPIC                                  // Education Domain (Aggregate Root)
├── LESSON                                 // Education Domain (Aggregate Root)
├── QUIZ                                   // Assessment Context (Aggregate Root)
├── QUESTION                               // Assessment Context (Aggregate Root)
├── MEDIA                                  // Media Context (Aggregate Root)
└── PUBLICATION                            // Communication Context (Aggregate Root)
```

**Исключенные типы:**
- CHAPTER — удален из модели
- CURRICULUM — Entity внутри GradeSubject, не имеет Draft
- ACTIVITY — Entity внутри Lesson, не имеет Draft

### 4.3. Ownership (Value Object)

**Назначение:** Информация о владении контентом.

**Состав:**

```
Ownership (Value Object)
│
├── authorId: Long                         // автор (создатель)
├── publisherId: Long                      // публикатор (опционально, заполняется при публикации)
└── ownerType: OwnerType                   // тип владельца
    // USER, SCHOOL, ORGANIZATION, SYSTEM
├── ownerId: Long                          // идентификатор владельца (опционально)
```

**Инварианты:**
- authorId не может быть null
- authorId не изменяется после создания
- publisherId заполняется при публикации
- ownerType и ownerId могут быть null (владелец = автор по умолчанию)

### 4.4. Visibility (Value Object)

**Назначение:** Настройки видимости контента.

**Состав:**

```
Visibility (Value Object)
│
└── scope: VisibilityScope
    // PRIVATE, CLASS, SCHOOL, PUBLIC
```

**Инварианты:**
- scope имеет значение по умолчанию (PRIVATE)
- scope может быть изменен владельцем в любой момент

### 4.5. WorkflowState (Value Object)

**Назначение:** Текущее состояние workflow.

**Состав:**

```
WorkflowState (Value Object)
│
├── status: WorkflowStatus                 // текущий статус
│   // DRAFT, SUBMITTED, UNDER_REVIEW, CHANGES_REQUESTED,
│   // APPROVED, PUBLISHED, ARCHIVED, REJECTED
│
└── lastTransitionAt: Instant              // дата последнего перехода
```

### 4.6. AuditInfo (Value Object)

**Назначение:** Аудиторская информация.

**Состав:**

```
AuditInfo (Value Object)
│
├── createdAt: Instant                     // дата создания
├── updatedAt: Instant                     // дата последнего изменения
├── createdById: Long                      // кто создал
└── lastModifiedById: Long                 // кто последний изменил
```

### 4.7. ContentSnapshot (Entity)

**Назначение:** Immutable снимок данных Draft в момент публикации. Хранится в CMF как самостоятельная сущность с собственной идентичностью.

**Обоснование Entity:** ContentSnapshot имеет собственный идентификатор (snapshotId), хранится в базе данных и переиспользуется при создании новых Draft из опубликованных версий. Несмотря на immutable-природу, наличие identity делает его Entity.

**Состав:**

```
ContentSnapshot (Entity)
│
├── snapshotId: UUID                       // уникальный идентификатор snapshot
├── contentType: ContentType               // тип контента
├── contentId: Long                        // идентификатор агрегата
├── versionNumber: Integer                 // номер версии
├── data: ContentData                      // данные контента (JSON)
├── publishedAt: Instant                   // дата публикации
├── publishedById: Long                    // кто опубликовал
└── snapshotHash: String                   // хеш для проверки целостности
```

**Инварианты:**
- ContentSnapshot immutable после создания
- versionNumber уникален в пределах одного ContentType + ContentId
- snapshotHash вычисляется при создании и не изменяется
- snapshotId генерируется при создании и не изменяется

### 4.8. ContentData (Value Object)

**Назначение:** Рабочие данные контента. Хранятся как JSON (jsonb в PostgreSQL).

**Состав:**

```
ContentData (Value Object)
│
├── payload: Map<String, Object>           // данные в формате JSON
└── schema: String                         // схема данных (для валидации)
```

**Примечание:** ContentData — универсальный контейнер. Конкретная интерпретация данных зависит от ContentType и осуществляется в Education Domain.

### 4.9. ReviewerInfo (Value Object)

**Назначение:** Информация о рецензенте.

**Состав:**

```
ReviewerInfo (Value Object)
│
├── reviewerId: Long                       // идентификатор рецензента
├── assignedAt: Instant                    // дата назначения
└── assignedById: Long                     // кто назначил
```

### 4.10. DecisionType (Enum)

```
DecisionType (Enum)
│
├── APPROVED
├── REJECTED
├── CHANGES_REQUESTED
```

### 4.11. ModerationStatus (Enum)

```
ModerationStatus (Enum)
│
├── PENDING                                // ожидает назначения рецензента
├── ASSIGNED                               // рецензент назначен
├── IN_PROGRESS                            // рецензент работает
├── COMPLETED                              // рецензирование завершено
├── CANCELLED                              // задача отменена
```

### 4.12. OwnerType (Enum)

```
OwnerType (Enum)
│
├── USER
├── SCHOOL
├── ORGANIZATION
├── SYSTEM
```

### 4.13. VisibilityScope (Enum)

```
VisibilityScope (Enum)
│
├── PRIVATE                                // только автор
├── CLASS                                  // только класс
├── SCHOOL                                 // только школа
├── PUBLIC                                 // все
```

---

## 5. Доменные сервисы

### 5.1. WorkflowEngine (Domain Service)

**Назначение:** Управление переходами состояний Draft.

**Ответственность:**
- Проверка допустимости перехода
- Выполнение перехода
- Фиксация перехода в истории
- Генерация доменных событий

**Методы:**

```
WorkflowEngine
│
├── canTransition(draft: Draft, action: String): boolean
├── transition(draft: Draft, action: String, actorId: Long): Draft
├── getAvailableActions(draft: Draft): List<String>
└── getWorkflowDefinition(contentType: ContentType): WorkflowDefinition
```

**Зависимости:**
- WorkflowDefinitionRepository (конфигурации workflow)
- DomainEventPublisher

**Примечание:** WorkflowEngine **не знает** про RBAC. Он проверяет только допустимость перехода по правилам workflow. Проверка permissions осуществляется в ContentPolicy (Education Domain).

### 5.2. PublishingService (Domain Service)

**Назначение:** Публикация Draft. Координация процесса публикации.

**Ответственность:**
- Создание ContentSnapshot из Draft (с генерацией snapshotId)
- Активация ContentSnapshot
- Обновление состояния Draft
- Генерация доменных событий

**Методы:**

```
PublishingService
│
├── publish(draft: Draft, publisherId: Long): ContentSnapshot
├── archive(draft: Draft, actorId: Long): Draft
├── restore(draft: Draft, actorId: Long): Draft
└── getNextVersionNumber(contentType: ContentType, contentId: Long): Integer
```

**Важно:** При публикации создается ContentSnapshot (Entity) с уникальным snapshotId. Education Domain получает snapshotId через доменное событие DraftPublishedEvent.

**Зависимости:**
- WorkflowEngine
- DraftRepository
- ContentSnapshotRepository
- DomainEventPublisher

### 5.3. ModerationService (Domain Service)

**Назначение:** Управление процессом рецензирования.

**Ответственность:**
- Создание ModerationTask
- Назначение рецензента
- Фиксация решения
- Обновление состояния Draft на основе решения

**Методы:**

```
ModerationService
│
├── createTask(draftId: Long): ModerationTask
├── assignReviewer(taskId: Long, reviewerId: Long, assignedById: Long): ModerationTask
├── submitDecision(taskId: Long, decision: DecisionType, comment: String, reviewerId: Long): ModerationTask
├── addComment(taskId: Long, authorId: Long, text: String): ModerationTask
└── cancelTask(taskId: Long, actorId: Long): ModerationTask
```

**Зависимости:**
- ModerationTaskRepository
- DraftRepository
- WorkflowEngine
- DomainEventPublisher

### 5.4. OwnershipService (Domain Service)

**Назначение:** Управление владением.

**Ответственность:**
- Передача владения
- Изменение владельца
- Фиксация истории владения

**Методы:**

```
OwnershipService
│
├── transferOwnership(draftId: Long, newOwnerId: Long, actorId: Long): Draft
├── changeOwnerType(draftId: Long, ownerType: OwnerType, ownerId: Long, actorId: Long): Draft
└── getOwnershipHistory(draftId: Long): List<OwnershipChange>
```

### 5.5. VisibilityService (Domain Service)

**Назначение:** Управление видимостью.

**Ответственность:**
- Изменение видимости
- Проверка доступности контента для пользователя

**Методы:**

```
VisibilityService
│
├── changeVisibility(draftId: Long, scope: VisibilityScope, actorId: Long): Draft
└── isVisible(draft: Draft, userId: Long, userContext: UserContext): boolean
```

### 5.6. ContentTypeRegistry (Domain Service)

**Назначение:** Реестр типов контента. Связывает CMF с Education Domain.

**Ответственность:**
- Регистрация типов контента
- Предоставление информации о типах
- Хранение конфигурации для каждого типа

**Методы:**

```
ContentTypeRegistry
│
├── register(contentType: ContentType, info: ContentTypeInfo): void
├── get(contentType: ContentType): ContentTypeInfo
├── getAll(): List<ContentTypeInfo>
└── isRegistered(contentType: ContentType): boolean
```

**ContentTypeInfo:**

```
ContentTypeInfo (Value Object)
│
├── contentType: ContentType
├── workflowName: String                   // имя конфигурации workflow
├── validatorClass: Class                  // класс валидатора
└── factoryClass: Class                    // класс фабрики
```

---

## 6. Доменные события

### 6.1. Draft Events

| Событие | Описание | Триггер |
|---------|----------|---------|
| `DraftCreatedEvent` | Draft создан | Создание Draft |
| `DraftUpdatedEvent` | Draft обновлен | Изменение данных Draft |
| `DraftSubmittedEvent` | Draft отправлен на проверку | Действие submit |
| `DraftApprovedEvent` | Draft одобрен | Действие approve |
| `DraftRejectedEvent` | Draft отклонен | Действие reject |
| `DraftChangesRequestedEvent` | Запрошены изменения | Действие request_changes |
| `DraftPublishedEvent` | Draft опубликован | Действие publish |
| `DraftArchivedEvent` | Draft архивирован | Действие archive |
| `DraftRestoredEvent` | Draft восстановлен | Действие restore |
| `DraftDeletedEvent` | Draft удален | Удаление Draft |

### 6.2. Moderation Events

| Событие | Описание | Триггер |
|---------|----------|---------|
| `ModerationTaskCreatedEvent` | Задача рецензирования создана | Создание ModerationTask |
| `ModerationTaskAssignedEvent` | Рецензент назначен | Назначение рецензента |
| `ModerationTaskCompletedEvent` | Рецензирование завершено | Фиксация решения |
| `ModerationTaskCancelledEvent` | Задача отменена | Отмена задачи |

### 6.3. Ownership & Visibility Events

| Событие | Описание | Триггер |
|---------|----------|---------|
| `OwnershipChangedEvent` | Владение изменено | Передача владения |
| `VisibilityChangedEvent` | Видимость изменена | Изменение видимости |

### 6.4. Формат событий

Все события имеют единую структуру:

```
ContentDomainEvent (Abstract)
│
├── eventId: UUID
├── eventType: String
├── timestamp: Instant
├── aggregateId: Long
├── aggregateType: String
├── actorId: Long
└── payload: Map<String, Object>
```

---

## 7. Репозитории

### 7.1. DraftRepository

```
DraftRepository
│
├── save(draft: Draft): Draft
├── findById(draftId: Long): Optional<Draft>
├── findByContentReference(ref: ContentReference): Optional<Draft>
├── findByContentTypeAndContentId(contentType: ContentType, contentId: Long): Optional<Draft>
├── findByAuthor(authorId: Long): List<Draft>
├── findByStatus(status: WorkflowStatus): List<Draft>
├── findByContentType(contentType: ContentType): List<Draft>
├── delete(draftId: Long): void
└── countByAuthorAndStatus(authorId: Long, status: WorkflowStatus): Long
```

### 7.2. ContentSnapshotRepository

```
ContentSnapshotRepository
│
├── save(snapshot: ContentSnapshot): ContentSnapshot
├── findById(snapshotId: UUID): Optional<ContentSnapshot>
├── findByContentTypeAndContentId(contentType: ContentType, contentId: Long): List<ContentSnapshot>
├── findLatestByContentTypeAndContentId(contentType: ContentType, contentId: Long): Optional<ContentSnapshot>
├── findByVersionNumber(contentType: ContentType, contentId: Long, versionNumber: Integer): Optional<ContentSnapshot>
└── deleteByContentTypeAndContentId(contentType: ContentType, contentId: Long): void
```

### 7.3. ModerationTaskRepository

```
ModerationTaskRepository
│
├── save(task: ModerationTask): ModerationTask
├── findById(taskId: Long): Optional<ModerationTask>
├── findByDraftId(draftId: Long): List<ModerationTask>
├── findByReviewer(reviewerId: Long): List<ModerationTask>
├── findByStatus(status: ModerationStatus): List<ModerationTask>
├── findPendingTasks(): List<ModerationTask>
└── deleteByDraftId(draftId: Long): void
```

### 7.4. WorkflowDefinitionRepository

```
WorkflowDefinitionRepository
│
├── findByName(name: String): Optional<WorkflowDefinition>
├── findByContentType(contentType: ContentType): Optional<WorkflowDefinition>
└── save(definition: WorkflowDefinition): WorkflowDefinition
```

---

## 8. Фабрики

### 8.1. DraftFactory

**Назначение:** Создание Draft.

**Методы:**

```
DraftFactory
│
├── create(contentType: ContentType, contentId: Long, authorId: Long, data: ContentData): Draft
├── createFromSnapshot(snapshotId: UUID, authorId: Long): Draft
└── createClone(source: Draft, authorId: Long): Draft
```

**Важно:** При создании Draft обязательно передается contentId (ID агрегата из Education Domain). Draft не может быть создан без contentId.

### 8.2. ModerationTaskFactory

**Назначение:** Создание ModerationTask.

**Методы:**

```
ModerationTaskFactory
│
├── create(draftId: Long, contentType: ContentType): ModerationTask
└── createWithReviewer(draftId: Long, contentType: ContentType, reviewerId: Long, assignedById: Long): ModerationTask
```

---

## 9. Инварианты

### 9.1. Draft Invariants

| ID | Инвариант | Проверка |
|----|-----------|----------|
| INV-D-001 | Draft имеет ровно одно текущее состояние | При каждом изменении |
| INV-D-002 | authorId не может быть null | При создании |
| INV-D-003 | contentType не может быть null | При создании |
| INV-D-004 | contentId не может быть null | При создании |
| INV-D-005 | Draft в состоянии PUBLISHED не может быть отредактирован | При редактировании |
| INV-D-006 | Draft в состоянии UNDER_REVIEW не может быть отредактирован автором | При редактировании |
| INV-D-007 | ContentReference не изменяется после создания | При изменении |
| INV-D-008 | При переходе в PUBLISHED создается ContentSnapshot | При публикации |
| INV-D-009 | WorkflowTransition фиксируется при каждом переходе | При переходе |
| INV-D-010 | Переходы_states соответствуют WorkflowDefinition | При переходе |

### 9.2. ModerationTask Invariants

| ID | Инвариант | Проверка |
|----|-----------|----------|
| INV-M-001 | ModerationTask привязан к существующему Draft | При создании |
| INV-M-002 | ModerationTask имеет хотя бы одно решение при COMPLETED | При завершении |
| INV-M-003 | Решение не может быть изменено после фиксации | При изменении |
| INV-M-004 | Комментарий не может быть добавлен после завершения | При добавлении |

### 9.3. ContentSnapshot Invariants

| ID | Инвариант | Проверка |
|----|-----------|----------|
| INV-S-001 | ContentSnapshot immutable после создания | При изменении |
| INV-S-002 | versionNumber уникален в пределах ContentType + ContentId | При создании |
| INV-S-003 | snapshotHash вычисляется при создании | При создании |
| INV-S-004 | snapshotId генерируется при создании и не изменяется | При создании |
| INV-S-005 | contentType и contentId не могут быть null | При создании |

---

## 10. Интеграция с Education Domain

### 10.1. Контракт интеграции

CMF предоставляет Education Domain следующие контракты:

**ContentType (Enum):**
Education Domain регистрирует свои типы контента в ContentTypeRegistry.

**ContentReference (VO):**
Связывает Draft с конкретным контентом в Education Domain.

**ContentSnapshot (VO):**
Передается из CMF в Education Domain при публикации. Education Domain создает версию на основе ContentSnapshot.

**ContentTypeRegistry (Domain Service):**
Education Domain регистрирует свои типы и конфигурации.

### 10.2. Поток данных при создании контента

```
1. Education Domain создает Aggregate Root (получает contentId)
2. Education Domain вызывает CMF: DraftFactory.create(ContentType, contentId, authorId, data)
3. CMF создает Draft с заполненным ContentReference (contentType + contentId)
4. CMF возвращает draftId
5. Автор редактирует Draft через CMF
6. CMF обновляет Draft
7. Автор отправляет Draft на проверку
8. CMF обновляет статус Draft (SUBMITTED)
9. CMF генерирует DraftSubmittedEvent
```

**Важно:** Education Domain не хранит draftId. Связь (contentType, contentId → Draft) хранится в CMF.

### 10.3. Поток данных при публикации

```
1. CMF (Draft, status=APPROVED)
2. Публикатор инициирует публикацию
3. CMF (PublishingService.publish)
4. CMF создает ContentSnapshot (Entity с snapshotId)
5. CMF обновляет статус Draft (PUBLISHED)
6. CMF генерирует DraftPublishedEvent (с snapshotId, versionNumber)
7. Education Domain обрабатывает событие
8. Education Domain сохраняет snapshotId и versionNumber в агрегате
```

### 10.4. Поток данных при редактировании опубликованного

```
1. Education Domain загружает агрегат (с snapshotId)
2. Education Domain вызывает CMF: DraftFactory.createFromSnapshot(snapshotId, authorId)
3. CMF загружает ContentSnapshot
4. CMF создает новый Draft на основе Snapshot (с тем же contentId)
5. CMF возвращает draftId
6. Автор редактирует Draft через CMF
7. Повторный цикл workflow
```

**Важно:** Новый Draft создается с тем же contentId, что и оригинальный. Education Domain не хранит draftId.

### 10.5. Регистрация типов контента

Education Domain регистрирует типы при старте приложения:

```
@PostConstruct
public void registerContentTypes() {
    contentTypeRegistry.register(ContentType.TOPIC, ContentTypeInfo.builder()
        .contentType(ContentType.TOPIC)
        .workflowName("educational_content_workflow")
        .validatorClass(TopicValidator.class)
        .factoryClass(TopicFactory.class)
        .build());

    contentTypeRegistry.register(ContentType.LESSON, ContentTypeInfo.builder()
        .contentType(ContentType.LESSON)
        .workflowName("educational_content_workflow")
        .validatorClass(LessonValidator.class)
        .factoryClass(LessonFactory.class)
        .build());

    // ... остальные типы
}
```

---

## 11. Context Map

### 11.1. CMF в контексте системы

```
┌─────────────────────────────────────────────────────────────────────┐
│                         SchoolPoint                                   │
│                                                                       │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────┐           │
│  │   Identity   │    │     RBAC     │    │     CMF      │           │
│  │   Context    │    │   Context    │    │   Context    │           │
│  │              │    │              │    │              │           │
│  │ User         │    │ Permission   │    │ Draft        │           │
│  │ Auth         │    │ Role         │    │ Moderation   │           │
│  │              │    │ Grant        │    │ Workflow     │           │
│  └──────┬───────┘    └──────┬───────┘    └──────┬───────┘           │
│         │                   │                   │                    │
│         │          ACL      │          ACL      │           ACL      │
│         └──────────────────►└──────────────────►│                    │
│         │                   │                   │                    │
│         │                   │    Conformist     │                    │
│         │                   └──────────────────►│                    │
│         │                   │                   │                    │
│         │                   │                   │  Customer-Supplier │
│         │                   │                   ├──────────────────► │
│         │                   │                   │                    │
│  ┌──────┴───────┐    ┌─────┴────────┐    ┌─────┴────────┐          │
│  │  Education   │    │  Assessment  │    │    Media     │          │
│  │   Domain     │    │   Context    │    │   Context    │          │
│  │   Context    │    │              │    │              │          │
│  │              │    │ Quiz         │    │ Media        │          │
│  │ Topic        │    │ Question     │    │              │          │
│  │ Lesson       │    │ Exercise     │    │              │          │
│  │ Program      │    │              │    │              │          │
│  └──────────────┘    └──────────────┘    └──────────────┘          │
│                                                                       │
└─────────────────────────────────────────────────────────────────────┘
```

### 11.2. Типы отношений

| Отношение | Тип | Описание |
|-----------|-----|----------|
| CMF → RBAC | ACL | CMF использует permissions через Policy |
| CMF → Identity | Conformist | CMF использует userId без модификации |
| Education → CMF | Customer-Supplier | Education Domain — клиент CMF |
| Assessment → CMF | Customer-Supplier | Assessment Context — клиент CMF |
| Media → CMF | Customer-Supplier | Media Context — клиент CMF |

---

## 12. Workflow Configuration

### 12.1. WorkflowDefinition (Entity)

**Назначение:** Конфигурация workflow для конкретного типа контента.

**Состав:**

```
WorkflowDefinition (Entity)
│
├── definitionId: Long
├── name: String                         // имя workflow
├── contentType: ContentType             // тип контента
├── states: List<WorkflowStateDefinition>  // определения состояний
├── transitions: List<TransitionDefinition>  // определения переходов
└── active: boolean                      // активна ли конфигурация
```

### 12.2. WorkflowStateDefinition (Value Object)

```
WorkflowStateDefinition (Value Object)
│
├── status: WorkflowStatus
├── name: String
├── description: String
├── isInitial: boolean
├── isFinal: boolean
└── editable: boolean                    // можно ли редактировать в этом состоянии
```

### 12.3. TransitionDefinition (Value Object)

```
TransitionDefinition (Value Object)
│
├── fromStatus: WorkflowStatus
├── toStatus: WorkflowStatus
├── action: String                       // действие (submit, approve, ...)
├── name: String
├── description: String
└── automatic: boolean                   // автоматический переход
```

### 12.4. Конфигурация educational_content_workflow

```yaml
name: educational_content_workflow
contentType: [TOPIC, LESSON, CHAPTER, ACTIVITY]

states:
  - status: DRAFT
    name: "Черновик"
    isInitial: true
    editable: true

  - status: SUBMITTED
    name: "Отправлен на проверку"
    editable: false

  - status: UNDER_REVIEW
    name: "На рецензировании"
    editable: false

  - status: CHANGES_REQUESTED
    name: "Требуется доработка"
    editable: true

  - status: APPROVED
    name: "Одобрен"
    editable: false

  - status: REJECTED
    name: "Отклонен"
    isFinal: true
    editable: false

  - status: PUBLISHED
    name: "Опубликован"
    isFinal: true
    editable: false

  - status: ARCHIVED
    name: "Архивирован"
    isFinal: true
    editable: false

transitions:
  - from: DRAFT
    to: SUBMITTED
    action: submit
    name: "Отправить на проверку"

  - from: SUBMITTED
    to: UNDER_REVIEW
    action: assign_reviewer
    name: "Назначить рецензента"

  - from: UNDER_REVIEW
    to: APPROVED
    action: approve
    name: "Одобрить"

  - from: UNDER_REVIEW
    to: CHANGES_REQUESTED
    action: request_changes
    name: "Запросить изменения"

  - from: UNDER_REVIEW
    to: REJECTED
    action: reject
    name: "Отклонить"

  - from: CHANGES_REQUESTED
    to: SUBMITTED
    action: resubmit
    name: "Повторно отправить"

  - from: CHANGES_REQUESTED
    to: DRAFT
    action: revert
    name: "Вернуть в черновик"

  - from: APPROVED
    to: PUBLISHED
    action: publish
    name: "Опубликовать"

  - from: PUBLISHED
    to: ARCHIVED
    action: archive
    name: "Архивировать"

  - from: ARCHIVED
    to: DRAFT
    action: restore
    name: "Восстановить"
```

---

## 13. Открытые вопросы

| # | Вопрос | Статус |
|---|--------|--------|
| 1 | Хранить ContentData как JSON (jsonb) или использовать типизированные таблицы? | Требует решения |
| 2 | Нужен ли отдельный агрегат для WorkflowDefinition или достаточно Value Object? | Требует решения |
| 3 | Поддержка параллельного рецензирования (несколько рецензентов одновременно)? | Future |
| 4 | Нужен ли механизм блокировки Draft при редактировании (pessimistic lock)? | Требует решения |
| 5 | Как обрабатывать удаление Draft, находящегося на рецензировании? | Требует решения |
| 6 | Нужен ли механизм автосохранения Draft на уровне домена? | Требует решения |

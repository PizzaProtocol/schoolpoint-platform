# Архитектура As-Is: 02.1 «Управление учебным контентом»

## 0. Назначение, область и источники

**Назначение.** Документ систематизирует фактическую архитектуру реализации продуктовой области 02.1 по результатам принятого отчёта инвентаризации. Он предназначен разработчику, который впервые знакомится с текущей реализацией, и описывает компоненты, их ответственности, связи и подтверждённые сценарии.

**Область наблюдения.** Backend-модули `education`, `assessment`, `cmf`, `media`, legacy-модуль `question`, pk support-модули `authorization`/`common`; frontend-фичи `content-studio`, `task-editor`, `question-editor`, `student`, `media`, а также общие API-клиенты и маршрутизация; JPA-модели и SQL-миграции как описание истории схемы.

**Источники (по приоритету):**

1. `docs/audit/02-1-as-is-inventory.md` — принятый отчёт As-Is (структура, факты, доказательства).
2. Непосредственно исходный код по адресам типа `путь:строки — класс/метод`, приведённым ниже.
3. `backend/src/main/resources/db/migration/*.sql` и JPA `@Entity`/`@Table` — только история структуры и ORM-отображение.
4. `docs/ai` — только уже описанные архитектурные сведения и зафиксированные расхождения; новые решения из этих файлов не выводятся.

**Ограничения достоверности.** Протокол `.ai/instructions/SCHOOLPOINT_AI_TEAM_PROTOCOL.md:4` — версия 1.0, расхождений нет. Фактическая схема работающей БД и данные разрешений не читались; JPA-модель и миграции не являются подтверждением текущего состояния БД. Тесты, сборки и миграции не запускались. Документ не содержит To-Be, gap-анализа, рекомендаций и не разрешает зафиксированные противоречия.

**Обозначения статуса утверждений:** **[П]** подтверждено кодом; **[Ч]** частично подтверждено; **[С]** сосуществующий механизм без выбора канонического; **[Н]** не подтверждено / не исследовано.

---

## 1. Общая архитектурная структура

### 1.1. Слои

| Слой | Ответственность | Компоненты | Подтверждение |
|---|---|---|---|
| Frontend-представление | Навигация по Content Studio, экраны библиотеки/редактора, формы вопроса, student-карточки, медиа-страницы | `ContentStudioLayout`, `ContentStudioRoutes`, `ExercisesPage`, `ExerciseEditorPage`, `QuestionComposer`, `StudentSnapshotQuestionCard`, `MediaManagementPage` | `frontend/src/features/content-studio/layout/ContentStudioLayout.tsx:10-21,48-70`; `frontend/src/features/workspaces/ContentStudioRoutes.tsx:25-29,86-97`; `frontend/src/features/content-studio/exercises/pages/ExercisesPage.tsx:47-49`; `frontend/src/features/student/components/StudentSnapshotQuestionCard.tsx:220-245`; `frontend/src/features/media/pages/MediaManagementPage.tsx:29-84` |
| Frontend-контракты и клиент | Централизованные пути API, типизированный HTTP-клиент, задачи RBAC на маршрутах | `API_ENDPOINTS`, `ApiClient`, `exercisesApi`, `questionsApi`, `PermissionGuard` | `frontend/src/shared/api/endpoints.ts:109-126,147-173,200-205`; `frontend/src/shared/api/client/ApiClient.ts:107-134,240`; `frontend/src/features/content-studio/exercises/api/exercises.api.ts:21-121`; `frontend/src/features/content-studio/questions/api/questions.api.ts:11-72`; `frontend/src/features/workspaces/ContentStudioRoutes.tsx:88-97` |
| HTTP API | Контроллеры, разметка маршрутов, method-level `@PreAuthorize`, DTO | `ExerciseController`, `QuestionBankController`, `DraftController`, `PublishingController`, `WorkflowController`, `MediaAssetController`, `StudentLessonController`, `SnapshotQuestionAttemptController` | `backend/src/main/java/ru/ildar/schoolpoint/education/controller/ExerciseController.java:23-129`; `backend/src/main/java/ru/ildar/schoolpoint/assessment/controller/QuestionBankController.java:41-171`; `backend/src/main/java/ru/ildar/schoolpoint/cmf/controller/DraftController.java:22-100`; `backend/src/main/java/ru/ildar/schoolpoint/cmf/controller/PublishingController.java:17-55`; `backend/src/main/java/ru/ildar/schoolpoint/cmf/controller/WorkflowController.java:12-90`; `backend/src/main/java/ru/ildar/schoolpoint/media/controller/MediaAssetController.java:37-162`; `backend/src/main/java/ru/ildar/schoolpoint/education/controller/StudentLessonController.java:34-63`; `backend/src/main/java/ru/ildar/schoolpoint/education/controller/SnapshotQuestionAttemptController.java:28-70` |
| Прикладной слой | Оркестрация операций, транзакции, проверки school/owner-контекста, вызов домена и портов | `ExerciseCommandService`, `ExerciseQueryService`, `ExerciseLibraryService`, `QuestionBankService`, `QuestionCommandService`, `QuestionVersionService`, `ProgramDraftFactory`, `ActivityCommandService`, `StudentExerciseSnapshotService`, `WorkflowService`, `PublishingService`, `MediaUploadService` | `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ExerciseCommandService.java:42-61,62-125`; `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/service/QuestionBankService.java:18-110`; `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ProgramDraftFactory.java:139-166`; `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ActivityCommandService.java:185-217`; `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/StudentExerciseSnapshotService.java:62-63,81,113`; `backend/src/main/java/ru/ildar/schoolpoint/cmf/application/service/WorkflowService.java:16-20,26-150`; `backend/src/main/java/ru/ildar/schoolpoint/cmf/application/service/PublishingService.java:36-71`; `backend/src/main/java/ru/ildar/schoolpoint/media/application/service/MediaUploadService.java:76-127` |
| Домен | Инварианты сущностей, переходы статусов, версии, копирование, ограничение изменения снимка моделью и ORM | `Exercise`, `QuestionEntity`, `QuestionVersionEntity`, `TaskEntity`, `QuestionOptionEntity`, `ExerciseReference`, `Draft`, `ContentSnapshot`, `MediaAsset` | `backend/src/main/java/ru/ildar/schoolpoint/education/domain/model/Exercise.java:119-145`; `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionEntity.java:207-260`; `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionVersionEntity.java:176-221,473-615`; `backend/src/main/java/ru/ildar/schoolpoint/education/domain/model/ExerciseReference.java:11-98`; `backend/src/main/java/ru/ildar/schoolpoint/cmf/domain/model/Draft.java:53-194`; `backend/src/main/java/ru/ildar/schoolpoint/cmf/domain/model/ContentSnapshot.java:12-70`; `backend/src/main/java/ru/ildar/schoolpoint/media/domain/model/MediaAsset.java:20-97` |
| Инфраструктура / хранение | JPA-репозитории, port-адаптация, school-scoped запросы, JSONB-снимки, файловое хранилище | `ExerciseRepository implements ExercisePersistencePort`, `ContentSnapshotRepository`, `ExerciseReferenceRepository`, `MediaStorage` (локальная ФС в V1) | `backend/src/main/java/ru/ildar/schoolpoint/education/application/port/out/ExercisePersistencePort.java:21`; `backend/src/main/java/ru/ildar/schoolpoint/education/infrastructure/repository/ExerciseRepository.java:21-34,266-317`; `backend/src/main/java/ru/ildar/schoolpoint/cmf/infrastructure/repository/ContentSnapshotRepository.java:16-35`; `backend/src/main/java/ru/ildar/schoolpoint/education/infrastructure/repository/ExerciseReferenceRepository.java:12-25`; `backend/src/main/java/ru/ildar/schoolpoint/media/application/service/MediaStorage.java:24-40`; `backend/src/main/java/ru/ildar/schoolpoint/media/infrastructure/storage/LocalFileStorage.java:26-35`; `backend/src/main/java/ru/ildar/schoolpoint/media/domain/model/MediaAsset.java:20-24`; `backend/src/main/resources/db/migration/V8__create_cmf.sql:3-36`; `backend/src/main/resources/db/migration/V174__create_exercise_references_table.sql:16-31` |

### 1.2. Модульный состав и направление зависимостей

- **[П]** `education` — владелец `Exercise`, активностей урока и CoW-фабрики; зависит от `assessment` (вопросы) и `cmf` (`VisibilityScope`): `backend/src/main/java/ru/ildar/schoolpoint/education/domain/model/Exercise.java:7-9,75-77`; `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ProgramDraftFactory.java:329-359`.
- **[П]** `assessment` — владелец вопросов/версий/заданий/вариантов; прикладные сервисы зависят от `education.application.port.out.ExercisePersistencePort`, то есть от абстракции контейнера-упражнения: `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/service/QuestionCommandService.java:41,59`; `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/service/QuestionAuthorizationService.java:14,38`; `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/service/InputQuestionAnswerService.java:45,151-154,350-353`.
- **[П]** `cmf` — общий draft/workflow/snapshot-механизм; `ContentType` не содержит `EXERCISE`: `backend/src/main/java/ru/ildar/schoolpoint/cmf/domain/enums/ContentType.java:3-12`; entities — `backend/src/main/java/ru/ildar/schoolpoint/cmf/domain/model/Draft.java:15-21`, `backend/src/main/java/ru/ildar/schoolpoint/cmf/domain/model/ContentSnapshot.java:12-19`.
- **[П]** `media` — метаданные файлов и доступ; сервисы зависят от `ExercisePersistencePort` для проверки видимости упражнения: `backend/src/main/java/ru/ildar/schoolpoint/media/application/service/MediaUploadService.java:11,52`; `backend/src/main/java/ru/ildar/schoolpoint/media/application/service/AudioStreamAccessPolicy.java:9,42,54`.
- **[П]** `question` — legacy-модель вопросов, сосуществующая с assessment: `backend/src/main/java/ru/ildar/schoolpoint/question/entity/QuestionEntity.java`; `backend/src/main/java/ru/ildar/schoolpoint/question/controller/QuestionController.java:16-41`; `backend/src/main/resources/db/migration/V11__create_legacy_questions.sql:3-63`.
- **[П]** `authorization`/`common` — PBAC-константы, school/context, аудит, базовая сущность: `backend/src/main/java/ru/ildar/schoolpoint/authorization/security/model/PermissionCode.java:215-248,287-289`; `backend/src/main/java/ru/ildar/schoolpoint/common/entity/ContentBaseEntity.java:29-81`; `backend/src/main/java/ru/ildar/schoolpoint/context/SchoolContext.java:5-14`.

Ключевая архитектурная особенность: домен 02.1 не изолирован в одном модуле. Один и тот же `Exercise` используется authoring-потоками и потоками урока/ученика — это зафиксировано как факт, без решения о разделении (`docs/audit/02-1-as-is-inventory.md`, §2).

---

## 2. Доменная модель и связи

### 2.1. Exercise-агрегат **[П]**

```
Exercise (Long id, table exercise)
 ├─ createdBy / updatedBy / status / visibilityScope / schoolId
 └─ 1:N QuestionEntity (UUID id, table question)
      └─ 1:N QuestionVersionEntity (UUID id, table question_version)
           └─ 1:N TaskEntity (UUID id, table task)
                └─ 1:N QuestionOptionEntity (UUID id, table question_option)
```

- `Exercise extends ContentBaseEntity`: аудит, optimistic lock, soft-delete унаследованы от `ContentBaseEntity` (`backend/src/main/java/ru/ildar/schoolpoint/common/entity/ContentBaseEntity.java:29-60`); поля `backend/src/main/java/ru/ildar/schoolpoint/education/domain/model/Exercise.java:30-77`; конструктор задаёт `DRAFT`, `PRIVATE`, владельца (`backend/src/main/java/ru/ildar/schoolpoint/education/domain/model/Exercise.java:79-95`).
- `ExerciseStatus {DRAFT, PUBLISHED, ARCHIVED}` и `ExerciseType {QUIZ, TASK, FLASHCARDS, GAME, SIMULATION}`: `backend/src/main/java/ru/ildar/schoolpoint/education/domain/model/ExerciseStatus.java:6-10`, `backend/src/main/java/ru/ildar/schoolpoint/education/domain/model/ExerciseType.java:6-12`.
- `QuestionEntity` хранит `createdBy`, `currentVersion`, `publishedVersion`, `snapshotId`, soft-delete и ссылку на Exercise (`backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionEntity.java:43-90`); публикуется только текущая DRAFT-версия (`backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionEntity.java:248-260`).
- `QuestionVersionEntity` хранит контент версии, `status`, `contentScope`, `contentJson`, `answerFeedbackMode`, теги и задачи (`backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionVersionEntity.java:34-124`); валидация перед публикацией — `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionVersionEntity.java:473-615`.
- `TaskEntity` — «задание внутри вопроса» с `position`, `content`, `contentJson`, `generalExplanation`, `stepByStepSolution` и options (`backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/TaskEntity.java:29-75`); модель появилась в V219 (`backend/src/main/resources/db/migration/V219__create_task_table_and_migrate_data.sql:21-64`).
- `QuestionOptionEntity` обязательно принадлежит `TaskEntity`; legacy-связь с `QuestionVersionEntity` выводится из task (`backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionOptionEntity.java:18-41,68-91`).

### 2.2. CMF-агрегат **[С]**

- `Draft` — общий черновик с `contentType/contentId`, workflow status, ownership, visibility и `contentData JSONB` (`backend/src/main/java/ru/ildar/schoolpoint/cmf/domain/model/Draft.java:15-51`); уникальность `(content_type, content_id)` — `backend/src/main/resources/db/migration/V8__create_cmf.sql:16-36`.
- `ContentSnapshot` — снимок опубликованного draft: UUID, version number, JSONB data, hash (`backend/src/main/java/ru/ildar/schoolpoint/cmf/domain/model/ContentSnapshot.java:12-70`). Метод `isImmutable()` возвращает `true` (`backend/src/main/java/ru/ildar/schoolpoint/cmf/domain/model/ContentSnapshot.java:68-70`) — это декларация модели, а не подтверждение физической защиты записи от изменения в БД. Миграция `backend/src/main/resources/db/migration/V8__create_cmf.sql:3-14` создаёт таблицу `content_snapshot`, но не зафиксирована как имеющая DB-level запрет на UPDATE; фактическая схема БД не читалась.
- `ContentType` перечисляет `PROGRAM, GRADE_SUBJECT, TOPIC, LESSON, QUIZ, QUESTION, MEDIA, PUBLICATION` — `backend/src/main/java/ru/ildar/schoolpoint/cmf/domain/enums/ContentType.java:3-12`; `EXERCISE` отсутствует.
- Вывод о том, что CMF является «каноническим» механизмом для 02.1, не подтверждён; сосуществуют три механизма жизненного цикла (§6).

### 2.3. Snapshot-агрегат Exercise Reference **[П]**

- `ExerciseReference` (`backend/src/main/java/ru/ildar/schoolpoint/education/domain/model/ExerciseReference.java:11-98`) хранит `originalExerciseId` (только provenance, без FK), `activityId`, `capturedAt`, `snapshotSchemaVersion`, `snapshot JSONB updatable=false`; класс не имеет mutation-методов. Снимок предназначен для фиксации содержимого активности; модель и ORM ограничивают его изменение, но абсолютная неизменяемость на уровне БД не подтверждена.
- `ExerciseSnapshotV1/V2` — Java-record, не JPA-сущности; V2 содержит `QuestionSnapshotV2.tasks[]` и V1-совместимые `options[]` (`backend/src/main/java/ru/ildar/schoolpoint/education/domain/model/ExerciseSnapshotV2.java:25-125`); сборка — `ExerciseSnapshotFactory.buildSnapshotV1/buildSnapshotV2` (`backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ExerciseSnapshotFactory.java:45-146`).
- Хранение: `exercise_references` с FK на activity, partial unique index и `activity.exercise_reference_id` (`backend/src/main/resources/db/migration/V174__create_exercise_references_table.sql:16-60`; `backend/src/main/resources/db/migration/V210__exercise_reference_partial_unique_index.sql:33-46`).
- Снимок — единственный источник для отображения активности учеником по снимку: `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/StudentExerciseSnapshotService.java:360-489`; тесты стабильности содержимого снимка при изменении исходника — `backend/src/test/java/ru/ildar/schoolpoint/education/application/service/ActivityQueryServiceSnapshotImmutabilityTest.java:84-86,160-162,216-218,312-314`.

### 2.4. Медиа и вложения **[П]**

- `MediaAsset extends ContentBaseEntity`: метаданные файла, `storageKey`, `sha256`, `assetType`, связь с lesson (с V178 — nullable), `orphanedAt` (`backend/src/main/java/ru/ildar/schoolpoint/media/domain/model/MediaAsset.java:20-71,94-97`; `backend/src/main/resources/db/migration/V141__create_media_asset.sql:6-24`; `backend/src/main/resources/db/migration/V178__create_pdf_exercise_tables.sql:8-11`).
- `PdfExerciseDocumentEntity` и `ExerciseAudioDocumentEntity` связывают упражнение/вопрос и медиа-актив, хранят `binaryAvailable`, soft-delete и аудит (`backend/src/main/java/ru/ildar/schoolpoint/education/domain/model/pdf/PdfExerciseDocumentEntity.java:38-129`; `backend/src/main/java/ru/ildar/schoolpoint/education/domain/model/audio/ExerciseAudioDocumentEntity.java:41-106`).
- Lesson-less активы создаются для PDF/изображений/аудио упражнения: `backend/src/main/java/ru/ildar/schoolpoint/media/application/service/MediaUploadService.java:109-127,142-190,205-228`.

### 2.5. Legacy-линия **[С]**

`question_packs`, `questions`, `student_question_attempts` и сущности `question/entity/*` сосуществуют с assessment-моделью (`backend/src/main/resources/db/migration/V11__create_legacy_questions.sql:3-63`; `backend/src/main/java/ru/ildar/schoolpoint/question/entity/QuestionEntity.java`; `backend/src/main/java/ru/ildar/schoolpoint/question/controller/QuestionController.java:16-41`). Каноничность ни одной из моделей в инвентаризации не установлена.

---

## 3. Разделение ответственности Backend

### 3.1. Controller → Application → Domain → Infrastructure **[П]**

- `ExerciseController` содержит только маршрутизацию, `@PreAuthorize` и вызовы `ExerciseQueryService`/`ExerciseCommandService` (`backend/src/main/java/ru/ildar/schoolpoint/education/controller/ExerciseController.java:23-30,32-129`).
- `ExerciseCommandService` — `@Service`, `@Transactional`; инжектирует `ExercisePersistencePort`, доменные репозитории, `SchoolContext`, `PermissionResolver`, маппер (`backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ExerciseCommandService.java:42-61`); бизнес-операции — `create/update/publish/unpublish/archive/delete/copy` (`backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ExerciseCommandService.java:62-125,127-192,195-264,611-674`).
- `ExerciseRepository` — package-private JPA-репозиторий, реализующий `ExercisePersistencePort`; Javadoc прямо требует от application-слоя зависеть от порта, опасные операции заблокированы (`backend/src/main/java/ru/ildar/schoolpoint/education/infrastructure/repository/ExerciseRepository.java:21-40`).
- Доменная логика в сущностях: `Exercise.publish/unpublish/archive` (`backend/src/main/java/ru/ildar/schoolpoint/education/domain/model/Exercise.java:119-145`), `QuestionEntity.publishVersion/createDraftFromCurrent/addDraftCopyOf` (`backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionEntity.java:207-260`), `Draft.submit/approve/archive` (`backend/src/main/java/ru/ildar/schoolpoint/cmf/domain/model/Draft.java:60-147`).
- Маппирование и DTO: `ExerciseMapper`, `QuestionMapper`, `DraftMapper` (используются в сервисах: `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ExerciseCommandService.java:52`, `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/service/QuestionCommandService.java:62`, `backend/src/main/java/ru/ildar/schoolpoint/cmf/application/service/DraftService.java:29`).

### 3.2. Межмодульные связи **[П]**

- `assessment → education`: `QuestionAuthorizationService` и `QuestionCommandService` зависят от `ExercisePersistencePort` (`backend/src/main/java/ru/ildar/schoolpoint/assessment/application/service/QuestionAuthorizationService.java:38`; `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/service/QuestionCommandService.java:59`).
- `education → assessment`: `ProgramDraftFactory.copyQuestions` работает с `AssessmentQuestionRepository` и `QuestionEntity` (`backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ProgramDraftFactory.java:329-359`); `Exercise.questions` — `@OneToMany` к `QuestionEntity` (`backend/src/main/java/ru/ildar/schoolpoint/education/domain/model/Exercise.java:75-77`).
- `media → education`: проверка доступности упражнения через `ExercisePersistencePort.findByIdAndSchoolIdVisible` (`backend/src/main/java/ru/ildar/schoolpoint/media/application/service/AudioStreamAccessPolicy.java:42,54`).
- `cmf` не связан с exercise-типом через `ContentType` (`backend/src/main/java/ru/ildar/schoolpoint/cmf/domain/enums/ContentType.java:3-12`) — связь с authoring-контентом 02.1 не подтверждена **[Н]**.

---

## 4. API и взаимодействие Frontend ↔ Backend

### 4.1. Группы API **[П]**

| Группа | Базовый путь | Контроллер / операции |
|---|---|---|
| Exercise library | `/api/v1/exercises` | `GET` список с фильтрами, `GET/{id}`, `POST`, `PUT/{id}`, publish/unpublish/archive/restore/restore-deleted, `DELETE/{id}`, `POST/{id}/copy` — `backend/src/main/java/ru/ildar/schoolpoint/education/controller/ExerciseController.java:23-129` |
| Exercise classification | `/api/v1/exercises/{exerciseId}/{grades,topics,tags}` | `backend/src/main/java/ru/ildar/schoolpoint/education/controller/ExerciseLibraryController.java:18-71` |
| Questions | `/api/v1/questions` | CRUD, версии, publish/archive, смена exercise, bulk — `backend/src/main/java/ru/ildar/schoolpoint/assessment/controller/QuestionBankController.java:41-171` |
| Tags | `/api/v1/tags` | `backend/src/main/java/ru/ildar/schoolpoint/assessment/controller/TagController.java:18-43` |
| CMF drafts/publishing/workflow | `/api/v1/drafts`, `/api/v1/content-snapshots`, `/api/v1/moderation-tasks` | `backend/src/main/java/ru/ildar/schoolpoint/cmf/controller/DraftController.java:22-100`, `backend/src/main/java/ru/ildar/schoolpoint/cmf/controller/PublishingController.java:17-55`, `backend/src/main/java/ru/ildar/schoolpoint/cmf/controller/WorkflowController.java:12-90`, `backend/src/main/java/ru/ildar/schoolpoint/cmf/controller/ModerationController.java:20-102` |
| Media | `/api/v1/lessons/{lessonId}/assets`, `/api/v1/assets/...`, `/api/admin/media/...` | `backend/src/main/java/ru/ildar/schoolpoint/media/controller/MediaAssetController.java:37-162`; `backend/src/main/java/ru/ildar/schoolpoint/media/controller/admin/AdminMediaAssetRegistryController.java:29-81` |
| Student snapshot | `/api/v1/topics/{topicId}/lessons/{lessonId}/activities/student`, `/api/v1/student/exercise-references/...` | `backend/src/main/java/ru/ildar/schoolpoint/education/controller/StudentLessonController.java:34-63`, `backend/src/main/java/ru/ildar/schoolpoint/education/controller/SnapshotQuestionAttemptController.java:28-70` |

### 4.2. Фронтенд-слой **[П]**

- `API_ENDPOINTS` централизует пути: exercise — `frontend/src/shared/api/endpoints.ts:147-173`; questions/snapshot — `frontend/src/shared/api/endpoints.ts:200-205`; student lesson/assets — `frontend/src/shared/api/endpoints.ts:109-126`.
- `ApiClient` создаёт axios-инстанс, регистрирует request/response interceptors и экспортирует singleton (`frontend/src/shared/api/client/ApiClient.ts:107-134,240`). Контекстные заголовки обрабатываются через `useContextStore` (импорт `frontend/src/shared/api/client/ApiClient.ts:18`) — детальная логика заголовков в этом документе не раскрывается **[Ч]**.
- api-модули: `exercisesApi.list/create/update/publish/unpublish/archive/restore/copy/getGrades/setGrades/...` (`frontend/src/features/content-studio/exercises/api/exercises.api.ts:21-121`); `questionsApi.listByExercise/create/updateVersion/createNewVersion/publishVersion/delete` (`frontend/src/features/content-studio/questions/api/questions.api.ts:11-72`).
- Frontend-RBAC: `PermissionGuard` на exercise-маршрутах (`frontend/src/features/workspaces/ContentStudioRoutes.tsx:88-97`); бэкенд — method-level `@PreAuthorize` с `PermissionCode.*` (`backend/src/main/java/ru/ildar/schoolpoint/education/controller/ExerciseController.java:34,60,70,82,89,96,103,110,118,126`; `backend/src/main/java/ru/ildar/schoolpoint/assessment/controller/QuestionBankController.java:53,81,100,108,119,126,134,142,150,157,164,171`).

---

## 5. Реализация Content Studio

| Компонент | Ответственность | Связи | Подтверждение |
|---|---|---|---|
| `ContentStudioLayout` | Общий каркас, breadcrumbs, секции навигации; Javadoc указывает «чисто навигационная механика, бизнес-логики не содержит» | `Outlet`, `AcademicContextBar`, `frontend/src/app/router/routes.ts:179,339` | `frontend/src/features/content-studio/layout/ContentStudioLayout.tsx:10-26,37-70` |
| `ContentStudioRoutes` | Маршруты Content Studio, `AcademicContextGuard`, `PermissionGuard` | `ExercisesPage`, `ExerciseEditorPage`, `DraftsPage`, `TaskEditorPage` | `frontend/src/features/workspaces/ContentStudioRoutes.tsx:25-29,86-97,130-162` |
| `ExercisesPage` / `useExercises` | Список упражнений, поиск/фильтры, bulk delete, permission-зависимые действия | `exercisesApi`, `API_ENDPOINTS.content.exercises` | `frontend/src/features/content-studio/exercises/pages/ExercisesPage.tsx:47-49,64-88,186-204`; `frontend/src/features/content-studio/exercises/hooks/useExercises.ts:6-12,27-48` |
| `ExerciseEditorPage` | Authoring упражнения: метаданные, видимость, вопросы, PDF/IMAGE-черновики, publish/unpublish | `questionsApi`, `exercisesApi`, `QuestionComposer`, `PdfQuestionComposer`, `ImageQuestionComposer` | `frontend/src/features/content-studio/exercises/pages/ExerciseEditorPage.tsx:127-150,287-325,386-597,816-924,1119-1127,1289,1891-1921` |
| `QuestionComposer` (реэкспорт из `question-editor/composer`) | Составление payload вопроса; единственный источник для create/update — `buildQuestionPayloadFields` | `frontend/src/features/content-studio/exercises/components/questionPayload.ts:1-41`, `questionsApi` | `frontend/src/features/content-studio/exercises/components/QuestionComposer.tsx:3-5`; `frontend/src/features/content-studio/exercises/components/questionPayload.ts:1-41,56-90` |
| `VisibilitySelect` | Выбор `VisibilityScope` в UI | `VISIBILITY_SCOPE_OPTIONS` | `frontend/src/features/content-studio/exercises/components/VisibilitySelect.tsx:15-39`; `frontend/src/features/content-studio/exercises/types/Exercise.ts:93-108` |
| `DraftsPage` | Заглушка: «Единая очередь черновиков. Будет реализовано в Sprint 3» | маршрут `drafts` | `frontend/src/features/drafts/pages/DraftsPage.tsx:4-9`; `frontend/src/features/workspaces/ContentStudioRoutes.tsx:130-131` |
| `MediaManagementPage`, admin media pages | Администрирование файлов/документов/хранилища | `/api/admin/media/*`, `MEDIA_ASSET_VIEW` | `frontend/src/features/media/pages/MediaManagementPage.tsx:68-84`; `frontend/src/features/media/pages/AdminMediaAssetsPage.tsx:90`; `frontend/src/features/media/pages/AdminMediaDocumentPage.tsx:27`; `frontend/src/features/media/pages/AdminMediaStoragePage.tsx:72`; `frontend/src/features/workspaces/SystemAdminRoutes.tsx:35-42` |

**Архитектурный факт [П]:** authoring exercise-контента и управление уроком находятся в одном workspace, но используют разные backend-агрегаты: exercise — через `ExerciseController`, урок/документ — через `LessonController`/`LessonDocumentController` (`backend/src/main/java/ru/ildar/schoolpoint/education/controller/LessonDocumentController.java:15-52`).

---

## 6. Жизненный цикл и публикация

Сосуществуют три механизма **[С]**; ни один не объявлен каноническим.

1. **Exercise status** — `DRAFT → PUBLISHED → ARCHIVED`, операции в домене `Exercise.publish/unpublish/archive/unarchive`, прикладной слой `ExerciseCommandService.publish/unpublish/archive/restore` (`backend/src/main/java/ru/ildar/schoolpoint/education/domain/model/Exercise.java:119-145`; `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ExerciseCommandService.java:195-249`). Soft-delete отдельно через `markDeleted` (`backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ExerciseCommandService.java:253-264`).
2. **Question versioning** — `QuestionEntity.createDraftFromCurrent()` создаёт draft из последней PUBLISHED-версии; `publishVersion` разрешён только для текущей DRAFT-версии (`backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionEntity.java:207-260`); прикладной слой добавляет валидацию INPUT/FILL_GAPS (`backend/src/main/java/ru/ildar/schoolpoint/assessment/application/service/QuestionVersionService.java:45-69`).
3. **CMF workflow + snapshot** — `Draft.submit → SUBMITTED → UNDER_REVIEW → APPROVED → PUBLISHED`, `archive → ARCHIVED`, `restore → DRAFT`; переходы в `Draft` и `WorkflowService`, публикация создаёт `ContentSnapshot` (`backend/src/main/java/ru/ildar/schoolpoint/cmf/domain/model/Draft.java:60-147`; `backend/src/main/java/ru/ildar/schoolpoint/cmf/application/service/WorkflowService.java:26-150`; `backend/src/main/java/ru/ildar/schoolpoint/cmf/application/service/PublishingService.java:36-71`).

Ограничения доступа workflow: семь методов имеют method-level `@PreAuthorize` со строковыми authority `DRAFT_SUBMIT`, `DRAFT_ASSIGN_REVIEWER`, `DRAFT_APPROVE`, `DRAFT_REVIEW`, `DRAFT_ARCHIVE`, `DRAFT_RESTORE` (`backend/src/main/java/ru/ildar/schoolpoint/cmf/controller/WorkflowController.java:22,32,42,52,63,74,84`); домен проверяет только ожидаемый статус (`backend/src/main/java/ru/ildar/schoolpoint/cmf/domain/model/Draft.java:60-147,188-194`); object-level author/reviewer-проверки не найдены, имена authority не найдены в `PermissionCode.java` и миграциях — фактические назначения не подтверждены **[Н]**.

---

## 7. Видимость, доступность и поиск

- **[П]** `VisibilityScope` содержит `PRIVATE, CLASS, SCHOOL, PUBLIC, RESTRICTED` (`backend/src/main/java/ru/ildar/schoolpoint/cmf/domain/enums/VisibilityScope.java:3-9`); у Exercise поле `visibility_scope` по умолчанию `PRIVATE` (`backend/src/main/java/ru/ildar/schoolpoint/education/domain/model/Exercise.java:71-73`; `backend/src/main/resources/db/migration/V168__add_exercise_subject_purpose_language_visibility.sql:37-39`).
- **[П]** JPQL-предикат репозитория: DRAFT виден владельцу; не-DRAFT — если `visibilityScope != PRIVATE` или владелец; плюс school scope `schoolId = current OR schoolId IS NULL` и `isDeleted=false` (`backend/src/main/java/ru/ildar/schoolpoint/education/infrastructure/repository/ExerciseRepository.java:268-288`). Предикат применяется к `findById`, поиску и фильтрам (`backend/src/main/java/ru/ildar/schoolpoint/education/infrastructure/repository/ExerciseRepository.java:275-317`).
- **[П]** Проверка school/owner на запись: `assertCanModify/assertCanDelete/assertCanCopy` в `ExerciseCommandService` (`backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ExerciseCommandService.java:288-329`); чтение subresource — `ExerciseLibraryService.assertCanRead/assertCanModify` (`backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ExerciseLibraryService.java:170-214`).
- **[П]** Поиск и фильтрация: `ExerciseController.findAll` принимает `search/type/status/topicId/subjectId/gradeId` (`backend/src/main/java/ru/ildar/schoolpoint/education/controller/ExerciseController.java:32-48`); `ExerciseQueryService.findByFilters` вызывает visibility-aware запросы (`backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ExerciseQueryService.java:45-69`); тесты видимости — `backend/src/test/java/ru/ildar/schoolpoint/education/security/ExerciseVisibilityFilteringTest.java:128-328`.
- **[П]** `PUBLIC` не означает global cross-school доступ в коде: запросы дополнительно ограничиваются school scope (`backend/src/main/java/ru/ildar/schoolpoint/education/infrastructure/repository/ExerciseRepository.java:275-317`). Архитектурное намерение этой комбинации не подтверждено **[Н]**.
- **[Ч]** Отдельная страница `/content/library` не зарегистрирована в роутере, хотя константа определена (`frontend/src/app/router/routes.ts:179`; `frontend/src/features/workspaces/ContentStudioRoutes.tsx` — поиск `library` без совпадений).

---

## 8. Копирование, повторное использование и CoW

| Механизм | Назначение | Что копируется | Подтверждение |
|---|---|---|---|
| `ExerciseCommandService.copy` **[П]** | Создание независимой копии упражнения в текущем school context | Новый `code`, заголовок `+ " (копия)"`, `createdBy=userId`, метаданные, связи grade/topic/tag. В прочитанном методе нет копирования вопросов | `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ExerciseCommandService.java:611-674`; `assertCanCopy` — `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ExerciseCommandService.java:315-329`; тесты — `backend/src/test/java/ru/ildar/schoolpoint/education/security/ExerciseCopyAuthorizationTest.java:102-190` |
| `ProgramDraftFactory` CoW **[П]** | Независимая копия exercise внутри черновика программы | Exercise, его grade/topic/tag, вопросы, версии, задачи, options; создаётся `ExerciseReference` V2 | `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ProgramDraftFactory.java:139-166,176-284,287-322,329-359`; тесты — `backend/src/test/java/ru/ildar/schoolpoint/education/integration/ProgramDraftIntegrationTest.java:514,603` |
| Доменные copy-методы **[П]** | Копирование версии вопроса и состава | `QuestionEntity.addDraftCopyOf` → `QuestionVersionEntity.copyAsDraft` → `copyTasksFrom` → `TaskEntity(..., source)` и options с новыми UUID | `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionEntity.java:227-246`; `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionVersionEntity.java:176-221`; `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/TaskEntity.java:111-133` |
| Снимок вместо живой ссылки **[П]** | Стабильность содержимого активности | Снимок фиксирует содержимое активности в JSONB; изменение через модель и ORM ограничено, абсолютная неизменяемость на уровне БД не подтверждена; исходник используется только как provenance | `backend/src/main/java/ru/ildar/schoolpoint/education/domain/model/ExerciseReference.java:11-98`; `backend/src/main/resources/db/migration/V174__create_exercise_references_table.sql:4-13`; `backend/src/test/java/ru/ildar/schoolpoint/education/application/service/ActivityQueryServiceSnapshotImmutabilityTest.java:84-86,160-162,216-218,312-314` |

Вызов `ProgramDraftFactory.copyActivities()` не обновляет `usageCount`; обновление есть в `ActivityCommandService` (`backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ActivityCommandService.java:55,108`). Это зафиксированное расхождение с документацией, не разрешённое в архитектурном документе.

---

## 9. Хранение PDF, аудио, изображений и медиа

- **[П]** Метаданные файла — `media_asset`; физические байты — `MediaStorage`, в V1 локальная ФС (`backend/src/main/java/ru/ildar/schoolpoint/media/domain/model/MediaAsset.java:20-24`; `backend/src/main/resources/db/migration/V141__create_media_asset.sql:6-29`).
- **[П]** `backend/src/main/resources/db/migration/V178__create_pdf_exercise_tables.sql:8-54` создал `pdf_exercise_documents` и `pdf_exercise_fields`, сняв `NOT NULL` с `media_asset.lesson_id`; `backend/src/main/resources/db/migration/V180__link_pdf_documents_to_questions.sql:6-20` добавил связь с `question` и частичный unique index; `backend/src/main/resources/db/migration/V183__add_title_to_pdf_exercise_documents.sql:6-22` выполнил backfill `title`; `backend/src/main/resources/db/migration/V185__create_pdf_exercise_annotations.sql:6-27` и `backend/src/main/resources/db/migration/V187__add_text_box_to_pdf_exercise_annotations.sql:5-14` добавили annotations и `TEXT_BOX`; `backend/src/main/resources/db/migration/V188__create_pdf_exercise_attempt.sql:10-25` создал `pdf_exercise_attempt`.
- **[П]** V193 создал `exercise_audio_documents`; V212 сделал `media_asset_id` nullable и добавил `binary_available`; V218 добавил `deleted_by` (`backend/src/main/resources/db/migration/V193__create_exercise_audio_documents.sql:14`; `backend/src/main/resources/db/migration/V212__exercise_nullable_media_asset.sql:5-12`; `backend/src/main/resources/db/migration/V218__add_deleted_by_to_exercise_documents.sql:1-2`).
- **[П]** `MediaUploadService` создаёт lesson-less активы для PDF/изображения/аудио упражнения (`backend/src/main/java/ru/ildar/schoolpoint/media/application/service/MediaUploadService.java:109-127,142-190,205-228`).
- **[П]** Frontend-точки: `ExerciseAudioSection`, `ExerciseAudioPlaybackPanel`, `PdfQuestionComposer`, `usePdfExerciseDocuments`, endpoints `frontend/src/shared/api/endpoints.ts:160-173`.
- **[Н]** Отдельный API standalone-ресурса как единицы контента 02.1 не подтверждён; доступные admin-операции описаны в `backend/src/main/java/ru/ildar/schoolpoint/media/controller/admin/AdminMediaAssetRegistryController.java:29-81`.

---

## 10. Сосуществование Exercise-модели и CMF

| Аспект | Exercise-линия | CMF-линия | Статус |
|---|---|---|---|
| Единица хранения | `Exercise` + `QuestionEntity`/`TaskEntity` | `Draft` с `(content_type, content_id)` и `contentData JSONB` | **[С]** |
| Жизненный цикл | `ExerciseStatus`, версии вопроса | `WorkflowStatus` + `ContentSnapshot` | **[С]** |
| Публикация | `ExerciseCommandService.publish`, `QuestionVersionService.publishVersion` | `PublishingService.publish` | **[С]** |
| Снимок | `ExerciseReference.snapshot`: фиксация содержимого активности, изменение через модель/ORM ограничено | `ContentSnapshot.data`: фиксация опубликованного контента, изменение через модель/ORM ограничено; для обоих случаев абсолютная неизменяемость на уровне БД не подтверждена | **[С]** |
| Тип контента | `ExerciseType` | `ContentType` без `EXERCISE` | **[П]** расхождение зафиксировано, не разрешено |
| Frontend | `ExercisesPage`, `ExerciseEditorPage` | `DraftsPage` — заглушка; вызовов `/api/v1/drafts` в `frontend/src/features` не найдено | **[П]** |

Архитектурное решение о том, какой механизм считать основным для 02.1, в инвентаризации отсутствует; этот документ не выбирает канонический путь.

---

## 11. Подтверждённые сквозные сценарии

В этом разделе подробно разобраны четыре сквозных сценария. Полный перечень из семи подтверждённых сценариев приведён в §14.

### 11.1. Authoring и публикация упражнения **[П]**

`ExercisesPage` → `exercisesApi.create` → `POST /api/v1/exercises` → `ExerciseController.create` → `ExerciseCommandService.create` → `Exercise` + связи grade/topic/tag → `questionsApi.create` → `POST /api/v1/questions` → `QuestionBankService`/`QuestionCommandService` → `POST /api/v1/exercises/{id}/publish` → `ExerciseCommandService.publish` → `Exercise.publish`.  
Подтверждение: `frontend/src/features/content-studio/exercises/api/exercises.api.ts:21-35,74-76`; `frontend/src/features/content-studio/questions/api/questions.api.ts:26-35`; `backend/src/main/java/ru/ildar/schoolpoint/education/controller/ExerciseController.java:57-85`; `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ExerciseCommandService.java:62-125,195-203`; `backend/src/main/java/ru/ildar/schoolpoint/education/domain/model/Exercise.java:119-122`.

### 11.2. Привязка упражнения и student-отображение по снимку **[П]**

`ActivityCommandService.createExerciseReference` (soft-delete старого reference → `ExerciseSnapshotFactory.buildSnapshotV2` → сериализация → save `ExerciseReference` → `activity.exerciseReferenceId`) → `StudentLessonController.getStudentActivities` → `StudentExerciseSnapshotService` → student-safe DTO → `POST .../attempts` → `SnapshotQuestionAttemptController` → `SnapshotQuestionAttemptService`.  
Подтверждение: `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ActivityCommandService.java:185-217`; `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ExerciseSnapshotFactory.java:109-146`; `backend/src/main/java/ru/ildar/schoolpoint/education/controller/StudentLessonController.java:44-63`; `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/StudentExerciseSnapshotService.java:81,113,360-489`; `backend/src/main/java/ru/ildar/schoolpoint/education/controller/SnapshotQuestionAttemptController.java:47-70`; идемпотентность — `backend/src/main/resources/db/migration/V221__add_idempotency_key_to_student_question_attempts.sql:8-40`, `frontend/src/features/student/hooks/useSubmitSnapshotAnswer.ts:12-44`.

### 11.3. CoW при создании черновика программы **[П]**

`ProgramDraftFactory.copyActivities` → `createCoWExercise` → `copyQuestions` → `addDraftCopyOf` → `createExerciseReferenceV2`. Источник остаётся PUBLISHED, копия получает новые ID, снимок фиксирует содержимое на момент копирования; изменение через модель и ORM ограничено, абсолютная неизменяемость на уровне БД не подтверждена.  
Подтверждение: `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ProgramDraftFactory.java:139-166,176-284,287-359`; `backend/src/test/java/ru/ildar/schoolpoint/education/integration/ProgramDraftIntegrationTest.java:514,603`.

### 11.4. CMF workflow **[П]**

`WorkflowController.submit/assignReviewer/approve/requestChanges/reject/archive/restore` → `WorkflowService` → `Draft`-переход + аудит; `PublishingService.publish` создаёт `ContentSnapshot`.  
Подтверждение: `backend/src/main/java/ru/ildar/schoolpoint/cmf/controller/WorkflowController.java:20-90`; `backend/src/main/java/ru/ildar/schoolpoint/cmf/application/service/WorkflowService.java:26-150`; `backend/src/main/java/ru/ildar/schoolpoint/cmf/application/service/PublishingService.java:36-71`; `backend/src/main/java/ru/ildar/schoolpoint/cmf/domain/model/Draft.java:60-147`.

---

## 12. Технические ограничения и архитектурные особенности

1. **[П]** School context обязателен для создания/копирования exercise: `ExerciseCommandService.create/copy` выбрасывает `AccessDeniedException` без school context, если нет system-прав (`backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ExerciseCommandService.java:62-67,611-615`).
2. **[П]** `ExerciseRepository` блокирует unsafe `findAll`/`saveAll`/`deleteAll` для multi-tenancy изоляции (`backend/src/main/java/ru/ildar/schoolpoint/education/infrastructure/repository/ExerciseRepository.java:21-40,50-107`).
3. **[П]** Soft-delete и оптимистическая блокировка унаследованы от `ContentBaseEntity` (`backend/src/main/java/ru/ildar/schoolpoint/common/entity/ContentBaseEntity.java:34-60,65-81`).
4. **[П]** Ограничение изменения снимка на уровне домена и ORM: `ExerciseReference` не имеет setter/update-методов, а колонка `snapshot` объявлена `updatable=false` (`backend/src/main/java/ru/ildar/schoolpoint/education/domain/model/ExerciseReference.java:62-64,95-98`). Это подтверждает отсутствие mutation-путей через доменную модель и ORM, но не доказывает абсолютную неизменяемость данных на уровне БД.
5. **[П]** Идемпотентность snapshot-submit обеспечивается ключом и partial unique index (`backend/src/main/resources/db/migration/V221__add_idempotency_key_to_student_question_attempts.sql:8-40`), ротация ключа — на клиенте (`frontend/src/features/student/hooks/useSubmitSnapshotAnswer.ts:12-44`).
6. **[П]** PBAC на уровне API; часть CMF-authority — строковые литералы, не найденные в `PermissionCode.java` и миграциях (`backend/src/main/java/ru/ildar/schoolpoint/cmf/controller/WorkflowController.java:22,32,42,52,63,74,84`).
7. **[П]** Незакоммиченные в Git миграции V210/V219/V220/V221 и Java-файлы Task/snapshot присутствуют в рабочем дереве; фактическая схема БД не подтверждена (`docs/audit/02-1-as-is-inventory.md`, §1, §6.2).
8. **[С]** Три механизма жизненного цикла и два snapshot-механизма сосуществуют; ни один не выбран каноническим.
9. **[П]** Зафиксированные противоречия не разрешены: `ExerciseService` в docs, `snapshot.exerciseId`, `usageCount` в CoW (`docs/audit/02-1-as-is-inventory.md`, §10.1).
10. **[Н]** Не подтверждены: фактическая схема БД, назначения `DRAFT_*` authority, отдельная сущность theory/интерактивного элемента/standalone-ресурса, намерение относительно `/content/library`.

---

## 13. Сводная карта архитектурных компонентов

| Компонент | Назначение | Связи | Статус |
|---|---|---|---|
| `Exercise` + `ExerciseCommandService`/`QueryService`/`LibraryService` | Операции авторства и библиотеки упражнений | Controller → Service → `ExercisePersistencePort` → `ExerciseRepository`; CMF `VisibilityScope`; assessment-вопросы | **[П]** |
| `QuestionEntity`/`QuestionVersionEntity`/`TaskEntity`/`QuestionOptionEntity` | Модель вопроса, версий, заданий и ответов | Принадлежит Exercise; используется snapshot factory, program CoW, потоками ученика | **[П]** |
| `ExerciseReference` + `ExerciseSnapshotV1/V2` + `ExerciseSnapshotFactory` | Фиксация содержимого активности в снимке; изменение через модель/ORM ограничено | Activity, StudentExerciseSnapshotService, SnapshotQuestionAttemptService | **[П]** |
| `ProgramDraftFactory` | Copy-on-Write при создании черновика программы | Exercise, Questions, ExerciseReference | **[П]** |
| `CMF Draft/Workflow/Publishing` | Общий черновик, workflow, snapshot публикации | `/api/v1/drafts`, `ContentSnapshot`; с exercise-типом связи не подтверждено | **[С]** |
| `MediaAsset` + `PdfExerciseDocumentEntity` + `ExerciseAudioDocumentEntity` | Файлы и вложения упражнения | Exercise/Question, MediaUploadService, admin API | **[П]** |
| `ContentStudioLayout`/`Routes` + exercise/question UI | Интерфейс авторской работы | `exercisesApi`, `questionsApi`, проверки RBAC | **[П]** |
| `StudentLessonController`/`StudentExerciseSnapshotService` | Чтение контента учеником из снимка | ExerciseReference, lesson access guard | **[П]** |
| `ApiClient`/`API_ENDPOINTS` | Единый HTTP-контракт frontend | Все feature-API | **[П]** |
| Legacy `question/*` | Параллельная модель вопросов/попыток | Student legacy endpoints | **[С]** |

## 14. Перечень подтверждённых сквозных сценариев

§14 содержит полный перечень из семи сценариев; четыре из них подробно разобраны в §11.

1. Создание упражнения и вопросов → публикация упражнения (§11.1).
2. Привязка упражнения к активности → снимок, фиксирующий содержимое активности → student-отображение → ответ с идемпотентностью (§11.2).
3. CoW-копия exercise и вопросов при создании черновика программы (§11.3).
4. CMF workflow и публикация с `ContentSnapshot` (§11.4).
5. Поиск/фильтрация exercise с visibility-предикатом (§7).
6. Копирование exercise через `POST /api/v1/exercises/{id}/copy` (§8).
7. Загрузка PDF/аудио/изображений как lesson-less медиа и привязка к упражнению (§9).

## 15. Нерешённые архитектурные вопросы из инвентаризации

1. Доступен ли безопасный источник чтения фактической схемы БД?
2. Каково фактическое состояние БД относительно незакоммиченных V210/V219/V220/V221?
3. Какая из двух формулировок про `snapshot.exerciseId` принята?
4. Должен ли `ProgramDraftFactory.copyActivities()` обновлять `usageCount`?
5. Является ли отсутствие маршрута `/content/library` намеренным?
6. Существует ли отдельная сущность/таблица/API для теоретических и справочных материалов?
7. Существует ли интерактивный элемент как отдельная единица контента 02.1?
8. Существует ли API standalone-ресурса как единицы контента 02.1?
9. Какие разрешения фактически назначены для строковых authority `DRAFT_*`?

Эти вопросы перенесены из `docs/audit/02-1-as-is-inventory.md` §10.3 без разрешения и без перехода к проектированию.

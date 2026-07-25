# GAP-анализ архитектуры модуля «Учебные программы»

## Введение

Данный документ — продолжение архитектурного аудита. В отличие от инвентаризации (отчёт №1), здесь анализируется **готовность архитектуры к будущим сценариям развития**: версионирование, публикация, маркетплейс, импорт/экспорт, AI, learning path, адаптивное обучение.

Каждый раздел содержит:
- **Факт** — что есть в кодовой базе
- **GAP** — чего не хватает для целевого сценария
- **Риск** — насколько это критично

---

## Раздел 1. Модульные зависимости и циклические связи

### 1.1. Граф зависимостей (направленный)

```
                    ┌───────────┐
                    │    cmf    │  (чистый — не зависит ни от кого)
                    └───────────┘

                    ┌───────────┐
            ┌──────►│ education │◄──────┐
            │       └─────┬─────┘       │
            │             │             │
            │             ▼             │
            │       ┌───────────┐       │
            │       │ subjects  │       │
            │       └─────┬─────┘       │
            │             │             │
            │             ▼             │
            │       ┌───────────┐       │
            │       │ subject_  │       │
            │       │ dictionary│       │
            │       └───────────┘       │
            │                           │
            ▼                           │
       ┌───────────┐                   │
       │ school ───┤                   │
       └───────────┘                   │
                                       │
       ┌───────────┐                   │
       │assessment─┼──► education ─────┘
       └───────────┘
                                       │
       ┌───────────┐   ┌───────────┐   │
       │   grade ◄─┼───┤  course   │   │
       └─────┬─────┘   └───────────┘   │
             │                         │
             ▼                         │
       ┌───────────┐                   │
       │ dictionary│◄──── subjects ────┘
       └─────┬─────┘
             │
             ▼
       ┌───────────┐
       │ subjects  │  (цикл!)
       └───────────┘
```

### 1.2. Найденные циклы

**Цикл 1:** `grade` ↔ `course`
- `grade/service/GradeLookupService.java` импортирует `course.repository.CourseRepository`
- `course/service/CourseService.java` импортирует `grade.entity.CourseEntity`
- Причина: `CourseEntity` физически лежит в `grade.entity`, но используется `course` модулем

**Цикл 2:** `subjects` ↔ `dictionary`
- `subjects/service/SubjectService.java` импортирует `dictionary.learningarea.*`
- `dictionary/learningarea/service/LearningAreaService.java` импортирует `subjects.repository.SubjectRepository`
- Причина: взаимные ссылки между Subject (справочник) и LearningArea (справочник)

### 1.3. GAP-оценка

| Аспект | Текущий статус | GAP | Риск |
|--------|---------------|-----|------|
| Clean architecture (layers) | Функциональные модули, не слои | Нет жёсткого разделения на domain/application/infrastructure между модулями | Средний |
| Ацикличность | 2 цикла | `grade`↔`course`, `subjects`↔`dictionary` | Средний |
| Изоляция bounded context | Нет физической изоляции (monolith) | Все модули в одном JAR, общая БД, общие Entity | Высокий |
| cmf изоляция | ✅ cmf ни от кого не зависит | Идеальный кандидат для выделения в отдельный сервис | Низкий |

---

## Раздел 2. DDD: Bounded Context, Aggregate Roots, Entity/Value Object

### 2.1. Bounded Contexts

| Bounded Context | Пакет | Aggregate Roots | Статус |
|----------------|-------|----------------|--------|
| **Education** | `education` | `Program`, `GradeSubject`, `Lesson` | ⚠️ Topic и Activity имеют свои репозитории (нарушение) |
| **Assessment** | `assessment` | `QuestionEntity`, `QuizEntity`, `QuizAttemptEntity`, `TagEntity` | ⚠️ QuestionVersionEntity имеет свой репозиторий |
| **Grade** | `grade` | `GradeEntity`, `CourseEntity` | ❓ CourseEntity физически в grade, но логически в course |
| **Course** | `course` | Нет своего AR | ❌ Фасад над CourseEntity из grade |
| **Content (CMF)** | `cmf` | `Draft`, `ContentSnapshot` | ✅ Чистый |
| **Dictionary** | `dictionary` | `EducationSystemEntity`, `SubjectTypeEntity` | ⚠️ Нет чётких границ |
| **School** | `school` | `SchoolEntity` | ✅ |
| **Subjects** | `subjects` | `SubjectEntity` (в subject_dictionary) | ⚠️ Entity живёт вне пакета |

### 2.2. Нарушения DDD в Education Context

| Entity | Имеет свой Repository? | Cascade ALL (родитель)? | DDD-роль | Нарушение |
|--------|----------------------|------------------------|-----------|-----------|
| **Program** | ✅ | Нет | **Aggregate Root** | Нет |
| **GradeSubject** | ✅ | Curriculum (ALL) | **Aggregate Root** | Нет |
| **Curriculum** | ✅ | Нет (ребёнок GradeSubject) | Entity (должен быть) | **Имеет репозиторий = нарушение** |
| **Topic** | ✅ | Нет (не ребёнок GradeSubject) | **Свой AR?** | **Нет cascade от родителя, имеет репозиторий** |
| **Lesson** | ✅ | Activity (ALL) | **Aggregate Root** | Нет |
| **Activity** | ✅ | Нет (ребёнок Lesson) | Entity (должен быть) | **Имеет репозиторий = нарушение** |

**Факт:** Иерархия неоднородна. `GradeSubject` владеет `Curriculum` (cascade), но не владеет `Topic`. При этом `Topic` имеет свой репозиторий, что делает его самостоятельным aggregate root, хотя логически он — часть `GradeSubject`.

### 2.3. Ссылки между AR через JPA (а не по ID)

DDD требует ссылаться на другой Aggregate Root только по его ID. Текущая реализация использует прямые JPA `@ManyToOne`:
- `GradeSubject.program` — `@ManyToOne Program` (нужен `programId: Long`)
- `Topic.gradeSubject` — `@ManyToOne GradeSubject` (нужен `gradeSubjectId: Long`)
- `Lesson.topic` — `@ManyToOne Topic` (нужен `topicId: Long`)
- `QuestionEntity.activity` — `@ManyToOne Activity` (**cross-context!** — Activity из education)

**Риск:** Прямые JPA-ссылки между AR создают неявные графы загрузки, усложняют выделение модулей в отдельные сервисы и увеличивают риск N+1.

### 2.4. GAP-оценка

| DDD-аспект | Текущий статус | GAP | Риск |
|-----------|---------------|-----|------|
| Aggregate границы | 6 AR, но 3 entity имеют свои репозитории | Topic, Curriculum, Activity, QuestionVersionEntity | Средний |
| Ссылки между AR по ID | Нет — везде JPA @ManyToOne | Нарушение инкапсуляции AR | Высокий (при микросервисах) |
| Cross-context ссылки | QuestionEntity → Activity (@ManyToOne) | Assessment знает о JPA-структуре Education | Средний |
| Value Objects | Только `CurriculumStatus`, `EducationSystem` (record) | Мало VO для образовательной модели | Низкий |

---

## Раздел 3. Инварианты

### 3.1. Таблица инвариантов создания

| Сущность | Обязательные предшественники | Nullable? | Нарушение? |
|----------|------------------------------|-----------|------------|
| **Program** | EducationSystem | **Да** (FK nullable) | Program может быть без EducationSystem |
| **GradeSubject** | Program — **Да** (nullable) | Оба program nullable | GradeSubject может быть без Program |
| | Subject — **Нет** | | ✅ |
| | Grade — **Нет** | | ✅ |
| **Curriculum** | GradeSubject — **Нет** | | ✅ |
| **Topic** | GradeSubject — **Нет** | | ✅ |
| **Lesson** | Topic — **Нет** | | ✅ |
| **Activity** | Lesson — **Нет** | | ✅ |

### 3.2. Таблица инвариантов удаления

| Удаление | Каскад на детей? | Проверка детей? | Результат |
|----------|-----------------|-----------------|-----------|
| **Program** | Нет (нет @OneToMany) | Нет | ✅ Soft-delete — успешно. GradeSubject с `program_id` указывают на deleted program |
| **GradeSubject** | Curriculum (cascade ALL, orphanRemoval) | Нет | ✅ Soft-delete — успешно. Curriculum не затрагивается (cascade только на hard delete) |
| **Topic** | Нет (нет @OneToMany) | Нет | ✅ Soft-delete — успешно. Lesson продолжают ссылаться на удалённый Topic |
| **Lesson** | Activity (cascade ALL) | Нет | ✅ Аналогично |
| **EducationSystem** | Нет | Нет | ✅ Soft-delete. Program с `education_system_id` висят в воздухе |

**Факт:** Ни одно удаление не проверяет существование детей. Soft-delete делает каскады JPA бесполезными. После удаления Program → GradeSubject остаётся с `program_id`, указывающим на мягко удалённую запись. Это **допустимо**, только если все join-запросы явно фильтруют `isDeleted = false`.

### 3.3. Проблема: Soft-delete + DB UNIQUE CONSTRAINT

**Факт:** Все `existsBy*` в репозиториях фильтруют `isDeleted = false`. Но уникальные ограничения в БД (`uk_grade_subject_program_code` и др.) проверяют **все** записи, включая удалённые.

**Сценарий ошибки:**
1. Создан GradeSubject с code="MATH-9" в Program A
2. GradeSubject удалён (soft-delete)
3. Попытка создать новый GradeSubject с code="MATH-9" в Program A
4. ✅ Application-layer check: `existsByProgramIdAndCodeAndIsDeletedFalse` → false (пропускает)
5. ❌ Database: `INSERT` → `DataIntegrityViolationException` (duplicate key)

**Риск:** **Высокий.** Это production-баг. Приложение выбросит 500 ошибку вместо понятного сообщения.

### 3.4. Status lifecycle (Curriculum)

```
DRAFT ──► PUBLISHED ──► ARCHIVED
         (нет пути назад)
```

- `DRAFT → PUBLISHED`: ✅ разрешено
- `PUBLISHED → ARCHIVED`: ✅ разрешено
- `ARCHIVED → DRAFT`: ❌ **нельзя**
- `ARCHIVED → PUBLISHED`: ❌ **нельзя**

**GAP:** Нет `restore()` или `unpublish()` для Curriculum. После архивации Curriculum можно только удалить или создать новый. Нет перехода `draft → submitted → review → publish` (как в CMF).

### 3.5. Program vs Curriculum: несогласованность lifecycle

| Аспект | Program | Curriculum |
|--------|---------|------------|
| Статус | Нет enum (только `publishedVersion` nullable) | `CurriculumStatus` (DRAFT/PUBLISHED/ARCHIVED) |
| publish() | ✅ `incrementVersion() + set publishedVersion` | ✅ `setStatus(PUBLISHED)` |
| archive() | ✅ `clear publishedVersion + snapshotId` | ✅ `setStatus(ARCHIVED)` |
| restore() | ❌ Нет | ❌ Нет (но `CURRICULUM_RESTORE` permission существует) |
| Snapshot | ✅ `snapshotId` | ✅ `snapshotId` |

**Факт:** Permission `CURRICULUM_RESTORE` (1276) существует, но метод restore() не реализован в CurriculumService.

---

## Раздел 4. Транзакционные границы

### 4.1. Текущий паттерн

Все 7 сервисов используют согласованный паттерн:
```java
@Service
@Transactional(readOnly = true)   // класс
public class XxxService {
    public List<Xxx> search(...)    // readOnly
    public Xxx findById(...)        // readOnly

    @Transactional                  // override
    public Xxx create(...) {        // write
        // 1. валидация
        // 2. сохранение
        // 3. audit
    }
}
```

### 4.2. Каждая операция — одна транзакция

| Операция | Шаги в одной транзакции | Атомарность |
|----------|------------------------|-------------|
| `ProgramService.create()` | validate → save → audit | ✅ |
| `LessonService.moveToTopic()` | load lesson → load new topic → validate code → save → audit | ✅ |
| `CurriculumService.publish()` | load → validate status → publish → save → audit | ✅ |

**Все мутирующие операции атомарны.** Аудит публикуется через `ApplicationEventPublisher` внутри той же транзакции, но обрабатывается асинхронно после коммита (`@TransactionalEventListener(phase = AFTER_COMMIT, propagation = REQUIRES_NEW)`).

### 4.3. GAP: Нет составных операций

| Сценарий | Текущая реализация | Должно быть |
|----------|-------------------|-------------|
| Импорт целой программы с темами/уроками | N отдельных API-вызовов | Одна транзакционная операция |
| Публикация программы со всеми вложенными entity | Только Program.publish() | Каскадная публикация GradeSubject → Topic → Lesson |
| Копирование программы (duplicate) | Нет | Одна транзакция |
| Удаление программы с каскадом на GradeSubject/Topic/Lesson/Activity | Нет (soft-delete по одному) | Bulk-операция |

**Риск:** При импорте/копировании через текущие API, каждый entity создаётся отдельным HTTP-запросом и отдельной транзакцией. При сбое на 5-м шаге из 20, откатить предыдущие 4 нельзя. Это **ограничение архитектуры**, а не баг.

---

## Раздел 5. API Taxonomy

### 5.1. Классификация endpoints

| Тип | Количество | Примеры |
|-----|-----------|---------|
| **CRUD** | 25 | `POST /programs`, `PUT /topics/:id`, `DELETE /lessons/:id` |
| **Search** | 12 | `GET /programs?search=`, `GET /curriculums/by-grade-subject/:id` |
| **Domain Action** | 5 | `POST /programs/:id/publish`, `POST /curriculums/:id/archive`, `POST /lessons/:id/move` |

### 5.2. GAP: Что не покрыто API

| Доменное действие | Статус |
|-------------------|--------|
| publish (Program) | ✅ |
| archive (Program) | ✅ |
| publish (Curriculum) | ✅ |
| archive (Curriculum) | ✅ |
| move (Lesson → другой Topic) | ✅ |
| restore (Curriculum из ARCHIVED) | ❌ (permission есть, метода нет) |
| restore (Program из archived) | ❌ |
| duplicate/copy (Program) | ❌ |
| duplicate/copy (Topic) | ❌ |
| import (CSV/Excel) | ❌ |
| export (JSON/Excel) | ❌ |
| version diff (сравнение версий) | ❌ |
| bulk delete | ❌ |
| reorder (bulk sortOrder update) | ❌ |

---

## Раздел 6. Производительность

### 6.1. N+1 проблема

| Endpoint | Запросов на страницу (N=20) | Риск |
|----------|---------------------------|------|
| `GET /grade-subjects?programId=X` | **1 + N** (curricula) | **HIGH** — EntityGraph не включает curricula для list-запросов |
| `GET /lessons?topicId=X` | **1 + N** (activities) | **HIGH** — EntityGraph не включает activities для list-запросов |
| `GET /grade-subjects/:id` | **1** | ✅ EntityGraph полный |
| `GET /lessons/:id` | **1** | ✅ EntityGraph полный |
| `GET /programs` | **1** | ✅ |
| `GET /curriculums` | **1** | ✅ (лучший — 4-level EntityGraph) |
| `GET /topics` | **1** | ✅ |
| `GET /activities` | **1** | ✅ |

**Детали:** `GradeSubjectMapper.toResponse()` маппит `gradeSubject.getCurricula()` (lazy collection), что для списка из 20 GradeSubject даёт 1 + 20 запросов. Аналогично для Lesson и activities.

**Совпадение с frontend:** Дерево ProgramTree загружает детей лениво (только при раскрытии узла), поэтому N+1 на backend не проявляется при типичном использовании. Но если фронтенд запрашивает `GET /grade-subjects?programId=X`, N+1 возникает.

### 6.2. Глубина join-ов

`CurriculumRepository` — лучший: 4 LEFT JOIN в одном EntityGraph:
```
curriculum → gradeSubject → program
                            → subject
                            → grade
```

При 1000 Curriculum в одной программе, этот запрос загрузит все данные одним SQL. **Потенциально тяжёлый** для БД, но правильный с точки зрения производительности.

### 6.3. Потенциальные узкие места при росте

| Сценарий | Узкое место |
|----------|-------------|
| 100 000 Program | `search()` с `LIKE '%query%'` на title — **full table scan** |
| 1 000 000 Activity | Каждая иерархия: Program → GradeSubject → Topic → Lesson → Activity — **5 join** |
| 10 000 Curriculum в одной GradeSubject | pagination без индекса по `grade_subject_id + sort_order`? Сейчас есть уникальный индекс |
| Параллельное редактирование | `@Version` (optimistic lock) — конфликт приведёт к `OptimisticLockException` и 409 |

---

## Раздел 7. Артефакты

### 7.1. DTO и объекты передачи данных

| Слой | Файлы | Статус |
|------|-------|--------|
| Request DTO (education) | 12 (Create + Update для 6 entity) | ✅ |
| Response DTO (education) | 7 (по одному на entity) | ✅ |
| MapStruct mappers | 6 | ✅ |
| **Legacy DTO (subject)** | 8 | ❌ Не используются |

### 7.2. Legacy-артефакты (полный список)

| Артефакт | Тип | Решение |
|----------|-----|---------|
| `subject/` пакет (весь) | Java package | Удалить |
| `curriculum/` пакет (пустой) | Java package | Удалить |
| `grade/entity/CourseEntity` | Entity (не в своём модуле) | Переместить в `course/entity` |
| `grade/repository/GradeCourseRepository` | Repository (дубль) | Удалить |
| `chapter` таблица | DB table | Удалить |
| `grade` таблица (из V6) | DB table | Удалить |
| `subject` таблица (дубль) | DB table | Удалить |
| `QuestionVersionEntity.updateLegacyHierarchy()` | Method | Stage 3 |
| `CreateQuestionRequest.subjectId/topicId/chapterId` | Fields | Stage 3 |
| `GRADE_SUBJECT_*` permissions (deprecated) | Permission codes | V56 marked deprecated |
| `GRADE_VIEW/CREATE/EDIT/APPROVE/REJECT` (deprecated) | Permission codes | V56 marked deprecated |

---

## Раздел 8. Готовность к будущим сценариям

### 8.1. Curriculum Builder (Конструктор учебных программ)

| Требование | Статус | GAP |
|-----------|--------|-----|
| Иерархический редактор (Program → Topic → Lesson → Activity) | ✅ ProgramTree на фронтенде | — |
| Drag-and-drop reorder | ❌ | Только sortOrder через update |
| Bulk operations (add/delete/reorder) | ❌ | Каждый entity — отдельный API вызов |
| Поиск/фильтрация по всем уровням | ✅ Search API | — |
| Шаблоны программ | ❌ | Нет concept templates |

### 8.2. Versioning (Версионирование)

| Требование | Статус | GAP |
|-----------|--------|-----|
| currentVersion / publishedVersion | ✅ Program, GradeSubject, Topic, Lesson | Нет у Activity, нет у Curriculum |
| snapshotId → ContentSnapshot | ✅ | — |
| CMF Draft → Workflow → Publish | ✅ | Не интегрирован с education API напрямую |
| Version diff | ❌ | Нет сравнения версий |
| Multiple draft branches | ❌ | Только один currentVersion |
| Rollback to previous version | ❌ | Нет API для отката |

**Ключевое наблюдение:** Версионирование есть на уровне entity, но нет user-facing API для работы с версиями (создать черновик, переключиться между версиями, сравнить). CMF предоставляет инфраструктуру, но верхнеуровневый API не реализован.

### 8.3. Publishing (Публикация)

| Требование | Статус | GAP |
|-----------|--------|-----|
| publish() API | ✅ Program, Curriculum | — |
| Условная публикация (publish только если валидно) | ❌ | Нет pre-publish validation |
| Scheduled publishing | ❌ | Нет даты публикации |
| Multi-environment (draft/staging/production) | ❌ | Нет |
| Publishing approval workflow | ✅ CMF Moderation | Не интегрирован с education UI |

### 8.4. Marketplace (Маркетплейс программ)

| Требование | Статус | GAP |
|-----------|--------|-----|
| Export program → portable format | ❌ | Нет |
| Import program from portable format | ❌ | Нет |
| Version catalog | ❌ | Нет |
| Program metadata (author, version, description, tags) | ⚠️ Частично (title, description, goals) | Мало мета-данных (нет версии автора, рейтинга, тегов) |
| Program dependencies (prerequisites) | ❌ | Нет |
| Cross-education-system compatibility | ❌ | Program привязана к EducationSystem |

### 8.5. Import/Export

| Требование | Статус | GAP |
|-----------|--------|-----|
| Export Program → JSON | ❌ | Нет |
| Export Program → Excel/CSV | ❌ | Нет |
| Import from JSON | ❌ | Нет |
| Import from Excel | ❌ | Нет |
| Bulk import Topics/Lessons | ❌ | Нет |

**Зависимость от других ограничений:** Импорт/экспорт требует решения для транзакционных границ (см. раздел 4.3) — импорт целой программы должен быть атомарным.

### 8.6. AI Integration

| Требование | Статус | GAP |
|-----------|--------|-----|
| AI generates Topic list for GradeSubject | ❌ | Нет API для AI |
| AI generates Lesson plan | ❌ | Нет |
| AI generates Activity content (quiz questions) | ❌ | Нет |
| Structured content export (JSON) for AI training | ❌ | Нет |
| Content tagging / classification | ❌ | Нет ML-ready метаданных |
| Embeddings storage | ❌ | Нет |

**Текущая модель может быть AI-ready**, так как контент иерархически структурирован (Program → GradeSubject → Topic → Lesson → Activity) и есть чёткая классификация (ActivityType: QUIZ/MEDIA/TASK/ASSIGNMENT). Но нет API для bulk-экспорта структурированного контента.

### 8.7. Learning Path (Индивидуальный учебный план)

| Требование | Статус | GAP |
|-----------|--------|-----|
| Student → Program assignment | ❌ | Нет связи Student ↔ Program |
| Personalised Topic ordering | ❌ | Нет |
| Prerequisite Topic → Topic | ❌ | Нет |
| Progress tracking (Topic completion %) | ❌ | Нет |
| Adaptive Topic skipping | ❌ | Нет |
| Flexible curriculum per student | ❌ | Curriculum жёстко привязан к GradeSubject |

### 8.8. Adaptive Learning (Адаптивное обучение)

| Требование | Статус | GAP |
|-----------|--------|-----|
| Activity difficulty levels | ⚠️ Есть `DifficultyLevel` в assessment | Не связан с Activity в education |
| Student performance → content recommendation | ❌ | Нет |
| Branching (if student passes quiz → skip topic) | ❌ | Нет |
| A/B testing content variants | ❌ | Нет |

---

## Раздел 9. Итоговая матрица GAP

| Область | Текущий статус | Риск для будущего |
|---------|---------------|-------------------|
| **Domain Model** | ✅ Полная иерархия Program → Activity | Низкий |
| **Aggregate Boundaries** | ⚠️ Topic, Curriculum, Activity имеют репозитории | Средний |
| **Module Dependencies** | ⚠️ 2 циклические зависимости | Средний |
| **Transaction Boundaries** | ⚠️ Нет составных операций (импорт/копирование) | Высокий |
| **Versioning** | ⚠️ Есть на уровне entity, нет user-facing API | Средний |
| **Publishing** | ⚠️ publish/archive есть, approval workflow есть в CMF | Низкий |
| **Curriculum Builder** | ✅ ProgramTree на фронтенде, нет drag-and-drop и bulk | Средний |
| **Import/Export** | ❌ Полностью отсутствует | **Высокий** |
| **Marketplace** | ❌ Полностью отсутствует | **Высокий** |
| **AI Integration** | ❌ Нет API, но структура данных AI-ready | Средний |
| **Learning Path** | ❌ Нет связи Student ↔ Program | **Высокий** |
| **Adaptive Learning** | ❌ Полностью отсутствует | **Высокий** |
| **Performance (N+1)** | ⚠️ 2 известных N+1 (GradeSubject.list, Lesson.list) | Средний |
| **Soft-delete + UNIQUE bug** | ❌ **Production bug** | **Критический** |
| **Content version diff** | ❌ Полностью отсутствует | Низкий |
| **Cross-Program content reuse** | ❌ Topic/Lesson уникальны в рамках GradeSubject | Средний |
| **Multi-language content** | ❌ i18n только для UI, не для данных | Высокий |

---

## Раздел 10. Ответы на ключевые вопросы

### Вопрос: Может ли одна программа иметь несколько версий?

**Факт:** Да. `Program` имеет `currentVersion: Integer`, `publishedVersion: Integer` и `snapshotId: UUID`. CMF `ContentSnapshot` хранит архив версий. В коде есть `publish()` и `archive()`. 

**Но:** Нет user-facing API для:
- Просмотра списка версий
- Отката к предыдущей версии
- Создания черновика на основе опубликованной версии
- Сравнения двух версий

**Вывод:** Инфраструктура (поля в БД + CMF) готова на 70%. UI и API — на 10%.

---

### Вопрос: Может ли один предмет использоваться в нескольких программах без дублирования?

**Факт:** `SubjectEntity` (таблица `subject_dictionary`) — единый справочник. `GradeSubject` ссылается на него через `@ManyToOne`. Один Subject может быть в нескольких Program через разные GradeSubject.

**Но:** `GradeSubject` имеет уникальное ограничение `(program_id, code)`. Код (`MATH-9`) не может повторяться в одной программе, но может в разных. `GradeSubject` также имеет `(subject_id, grade_id)` — Subject+Grade уникальны глобально, что **запрещает** одному и тому же предмету в одном классе быть в разных программах.

**Вывод:** ✅ Subject переиспользуется. GradeSubject — нет (ограничение по subject+grade).

---

### Вопрос: Можно ли повторно использовать Topic/Lesson в разных программах?

**Факт:** `Topic` имеет уникальное ограничение `(grade_subject_id, code)`. Topic привязан к конкретному GradeSubject. `Lesson` — к конкретному Topic. Нет механизма shared Topics.

**Но:** Есть `currentVersion/publishedVersion/snapshotId`, что позволяет теоретически сделать Topic независимым.

**Вывод:** ❌ Сейчас Topic/Lesson не переиспользуются. Для маркетплейса это ограничение — нужен механизм shared content.

---

### Вопрос: Есть ли механизм ветвления (draft → published → archived)?

**Факт:** CMF предоставляет полный workflow: `DRAFT → SUBMITTED → UNDER_REVIEW → APPROVED → PUBLISHED → ARCHIVED`. Education entity имеют только `CurriculumStatus` (DRAFT → PUBLISHED → ARCHIVED).

**Но:** Education сервисы НЕ используют CMF workflow для своих операций publish/archive. `ProgramService.publish()` просто устанавливает `publishedVersion`, не создавая Draft и не проходя moderation в CMF.

**Вывод:** ⚠️ Ветвление есть в CMF, но education API не интегрировано с ним на уровне workflow. publish() — это прямое изменение статуса, а не проход через approval pipeline.

---

### Вопрос: Где проходят границы агрегатов и транзакций?

**Факт:** 
- **Aggregate границы:** `Program`, `GradeSubject` (с `Curriculum`), `Topic` (нарушение), `Lesson` (с `Activity`), `QuestionEntity`, `QuizEntity`, `QuizAttemptEntity`
- **Транзакционные границы:** Каждый public-метод сервиса — одна транзакция

**Вывод:** Границы есть, но:
- `Topic` — неопределённый статус (ни свой AR, ни ребёнок)
- Нет транзакций, покрывающих несколько AR (например, `publishProgram + publishAllGradeSubjects`)
- Нет bulk-транзакций

---

### Вопрос: Какие места станут узким местом при росте?

| Место | Причина | При каком объёме |
|-------|---------|------------------|
| **Soft-delete + UNIQUE constraint** | DB error при реюзе кода удалённой сущности | Сразу после первого soft-delete и recreate |
| **N+1 на GradeSubject.list** | EntityGraph не включает curricula | Любой список > 1 |
| **N+1 на Lesson.list** | EntityGraph не включает activities | Любой список > 1 |
| **LIKE search** | `%query%` без полнотекстового индекса | > 10,000 Program |
| **CurriculumRepository 4-join** | Один запрос грузит 4 таблицы | > 10,000 Curriculum в одной GradeSubject (page size мал) |
| **Soft-delete накопление** | isDeleted = false на всех join-ах | > 1,000,000 soft-deleted записей |
| **Отсутствие индекса на isDeleted** | Нет составных индексов (parent_id + isDeleted) | Любой размер |

---

## Раздел 11. Рекомендации по приоритетам

### Критические (исправить до начала разработки)

| # | Проблема | Решение |
|---|----------|---------|
| 1 | **Soft-delete + UNIQUE constraint conflict** | Сделать составные уникальные индексы с `isDeleted` (PostgreSQL partial unique index: `CREATE UNIQUE INDEX ... WHERE is_deleted = false`) |
| 2 | **N+1 на GradeSubject.list и Lesson.list** | Добавить `"curricula"` и `"activities"` в EntityGraph для list-запросов. Либо создать отдельный LightMapper без коллекций |

### Высокий приоритет

| # | Проблема | Решение |
|---|----------|---------|
| 3 | **CourseEntity не в своём модуле** | Переместить в `course/entity`, удалить `GradeCourseRepository` |
| 4 | **Цикл subjects ↔ dictionary** | Изолировать: `LearningAreaService` не должен знать о SubjectRepository. Использовать Domain Events для подсчёта |
| 5 | **Topic — неопределённый aggregate** | Решить: либо сделать Topic частью GradeSubject (cascade ALL, удалить репозиторий), либо признать AR |
| 6 | **ActivityService без audit** | Добавить `audit.record().commit()` |
| 7 | **Legacy `subject/` package** | Удалить полностью |

### Средний приоритет

| # | Проблема | Решение |
|---|----------|---------|
| 8 | **Нет user-facing version API** | Добавить API для просмотра версий, отката, diff |
| 9 | **Curriculum — нет restore** | Реализовать `CurriculumService.restore()` |
| 10 | **Program — нет status enum** | Унифицировать lifecycle: Program должен иметь статус, как Curriculum |
| 11 | **Cross-context @ManyToOne QuestionEntity → Activity** | Заменить на `activityId: UUID`, удалить JPA-связь |
| 12 | **CourseService — blanket @Transactional** | Добавить `readOnly = true` на класс, override на write-методы |
| 13 | **ActivityType как String** | Рассмотреть enum или ссылочную таблицу |
| 14 | **Нет bulk-операций** | Добавить batch create/delete API |

### Низкий приоритет (future)

| # | Проблема | Решение |
|---|----------|---------|
| 15 | **Import/Export** | Разработать портативный формат (JSON Schema для Program) |
| 16 | **Multi-language content** | Хранить переводимые поля как JSONB `{en: "...", ru: "..."}` |
| 17 | **Content reuse** | Разработать механизм shared Topic/Lesson library |
| 18 | **CMF workflow → education integration** | Использовать CMF Draft/Workflow для publish() Education entity |
| 19 | **Learning Path** | Новая подсистема Student → Program → Topic прогресс |

---

## Итоговая оценка готовности архитектуры к будущему

| Сценарий | Готовность | Ключевой blocker |
|----------|-----------|------------------|
| **Curriculum Builder** (текущий) | **80%** | N+1, нет drag-and-drop, нет bulk |
| **Versioning** | **40%** | Нет user-facing API, нет rollback |
| **Publishing + Approval** | **50%** | CMF есть, но не интегрирован с education сервисами |
| **Import/Export** | **0%** | Полностью отсутствует |
| **Marketplace** | **5%** | Нет портативного формата, нет metadata |
| **AI Integration** | **30%** | Данные структурированы, нет API для bulk export |
| **Learning Path** | **0%** | Нет связи Student ↔ Program |
| **Adaptive Learning** | **5%** | DifficultyLevel есть в assessment, не связан с education |

**Общая оценка готовности архитектуры к будущему: 35–40%**

**Аргументация:** Backend-инфраструктура (доменная модель, права, CMF, аудит) готова на 75%, но для сценариев маркетплейс/импорт/learning path отсутствуют критические компоненты: портативный формат данных, транзакционные bulk-операции, связь Student ↔ Program и content reuse.

**Критический production-баг** (soft-delete + UNIQUE constraint) должен быть исправлен до начала любой новой разработки.

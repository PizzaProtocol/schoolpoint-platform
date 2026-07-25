# Архитектурный аудит модуля «Учебные программы» (Education Programs)

**Дата:** 2026-07-25  
**Проект:** SchoolPoint  
**Версия:** 0.0.1-SNAPSHOT  
**Ветка:** текущая

---

## Раздел 1: Общее описание существующей архитектуры

### 1.1 Контекст

Проект SchoolPoint представляет собой образовательную платформу с монолитной backend-архитектурой на Java 21 + Spring Boot 3.4.4, PostgreSQL и Flyway для миграций. Frontend — React + TypeScript + Material UI.

Модуль «Учебные программы» (Education Programs) является одним из ключевых доменов платформы и отвечает за:

- Управление образовательными программами (Program)
- Привязку предметов к классам (GradeSubject)
- Календарно-тематическое планирование (Curriculum / КТП)
- Иерархию тем, уроков и активностей (Topic → Lesson → Activity)
- Жизненный цикл контента через CMF (Draft → Review → Publish)

### 1.2 Общая архитектура

Система имеет слоистую архитектуру. Основные модули, относящиеся к образовательному контенту:

```
┌──────────────────────────────────────────────────────────────────────┐
│                         education/                                    │
│     Program → GradeSubject → Curriculum → Topic → Lesson → Activity  │
│     (контроллеры, сервисы, репозитории, DTO, мапперы, контекст)      │
└─────────────────────────┬────────────────────────────────────────────┘
                          │
┌─────────────────────────▼────────────────────────────────────────────┐
│                     dictionary/ (справочники)                         │
│  educationsystem │ gradelevel │ subjecttype │ learningarea             │
│  gradescale │ gradevalue │ classletter │ classtemplate                │
└─────────────────────────┬────────────────────────────────────────────┘
                          │
┌─────────────────────────▼────────────────────────────────────────────┐
│              subject_dictionary / subjects / subject (три пакета!)     │
│  SubjectEntity (entity) │ SubjectService │ SubjectController           │
└─────────────────────────┬────────────────────────────────────────────┘
                          │
┌─────────────────────────▼────────────────────────────────────────────┐
│                         cmf/ (Content Management Framework)            │
│  Draft → Workflow → ContentSnapshot → Moderation                     │
│  (универсальный движок жизненного цикла контента)                     │
└─────────────────────────┬────────────────────────────────────────────┘
                          │
┌─────────────────────────▼────────────────────────────────────────────┐
│                    assessment/ (оценки и тесты)                        │
│  Question (→ Activity) │ Quiz (→ Activity.quizId) │ QuizAttempt        │
└─────────────────────────┬────────────────────────────────────────────┘
                          │
┌─────────────────────────▼────────────────────────────────────────────┐
│                     grade/ (журнал оценок)                             │
│  CourseEntity │ GradeEntity │ CourseStudentEntity                     │
│  (суммативные оценки, отдельная система от assessment)                 │
└──────────────────────────────────────────────────────────────────────┘
```

### 1.3 Образовательная иерархия (концептуальная)

```
EducationSystem (RUSSIA, KAZAKHSTAN, IB, ...)
  └── Program (Основная школа, Старшая школа, ...)
        └── GradeSubject (Математика-9, Русский-10, ...)
              ├── Curriculum (КТП на 2025-2026 уч.год)
              │     └── Topic, Lesson, Activity (через GradeSubject)
              └── Topic (Алгебраические выражения)
                    └── Lesson (Урок 1: Введение в выражения)
                          ├── Activity (QUIZ → quizId: UUID)
                          ├── Activity (MEDIA → mediaId: Long)
                          ├── Activity (TASK)
                          └── Activity (ASSIGNMENT)
```

### 1.4 Ключевые архитектурные решения

| Решение | Статус |
|---------|--------|
| Layered Architecture (Controller → Service → Repository → Entity) | ✅ Используется |
| ContentBaseEntity для всех entity (soft-delete, version, audit) | ✅ Используется |
| CMF для управления жизненным циклом (draft → workflow → publish) | ✅ Используется |
| Контекст EducationSystem через X-Education-System header | ✅ Реализован |
| Разделение на Dictionaries (справочники) и Education (контент) | ✅ Реализовано |
| Permission-Based Access Control (PBAC) | ✅ Реализован |
| Audit DSL для всех мутирующих операций | ✅ Используется |
| Versioned content (currentVersion / publishedVersion / snapshotId) | ✅ Используется |
| MapStruct для маппинга Entity → DTO | ✅ Используется |
| Dual subject model (subject_dictionary + subject) | ❌ Проблема |
| Legacy package subject/ vs current subjects/ | ❌ Дублирование |

---

## Раздел 2: Полная схема предметной области

### 2.1 Диаграмма связей сущностей

```
┌─────────────────────┐       ┌──────────────────────────┐
│ EducationSystemEntity│       │  GradeLevelEntity        │
│ (education_system)  │       │  (grade_level)           │
└─────────┬───────────┘       └───────────┬──────────────┘
          │                               │
          │ 1                  N          │ 1
          ▼                               ▼
┌─────────────────────┐       ┌──────────────────────────┐
│ Program             │       │  ClassTemplateEntity     │
│ (program)           │       │  (class_template)        │
│ educationSystem ────┤       │ gradeLevel ──────────────┤
│ title, description, │       │ classLetter ────────────┐│
│ goals               │       └──────────────────────────┘
│ currentVersion      │                │ 1
│ publishedVersion    │                │
│ snapshotId ──── CMF │                ▼
└─────────┬───────────┘       ┌──────────────────────────┐
          │ 1                 │  ClassLetterEntity       │
          │                   │  (class_letter)          │
          ▼                   └──────────────────────────┘
┌─────────────────────┐
│ GradeSubject        │       ┌──────────────────────────┐
│ (grade_subject)     │       │  SubjectEntity           │
│ program ────────────┤       │  (subject_dictionary)   │
│ subject ────────────┼──────►│  type ──── SubjectType   │
│ grade ──────────────┼──────►│  learningArea ── Learn.. │
│ code, title         │       └──────────────────────────┘
│ sortOrder           │
│ currentVersion      │       ┌──────────────────────────┐
│ snapshotId ──── CMF │       │  SubjectTypeEntity       │
└──────┬──────────────┘       │  (subject_type)          │
       │                      │ educationSystem ─────────┤
       │ 1                    └──────────────────────────┘
       │
       ├──────────────────┐
       │ N                │ N
       ▼                  ▼
┌──────────────┐  ┌──────────────┐    ┌──────────────────┐
│ Curriculum   │  │ Topic        │    │ LearningAreaEntity│
│ (curriculum) │  │ (topic)      │    │ (learning_area)  │
│ gradeSubject─┤  │ gradeSubject─┤    │ educationSystem─ │
│ gradeLevel   │  │ code, title  │    └──────────────────┘
│ hours, status│  │ sortOrder    │
│ publishedVer │  │ currentVer   │
│ snapshotId   │  │ snapshotId   │
└──────────────┘  └──────┬───────┘
                         │ 1
                         │
                         ▼
                  ┌──────────────┐
                  │ Lesson       │
                  │ (lesson)     │
                  │ topic ───────┤
                  │ code, title  │
                  │ estimatedMin │
                  │ sortOrder    │
                  │ currentVer   │
                  │ snapshotId   │
                  └──────┬───────┘
                         │ 1
                         │
                         ▼
                  ┌──────────────────┐
                  │ Activity         │
                  │ (activity)       │
                  │ lesson ──────────┤
                  │ code, title      │
                  │ activityType     │
                  │   (QUIZ/MEDIA/   │
                  │    TASK/ASSIGN)  │
                  │ quizId (UUID) ───┤──► QuizEntity
                  │ mediaId (Long)   │
                  │ sortOrder        │
                  └──────────────────┘
```

### 2.2 Связь с Assessment

```
Activity.quizId (UUID) ──────────────► QuizEntity.id (UUID)
Activity.id (Long) ◄─── QuestionEntity.activity (ManyToOne)
```

### 2.3 Связь с CMF

```
Program.snapshotId ──► ContentSnapshot.snapshotId (UUID)
GradeSubject.snapshotId ──► ContentSnapshot.snapshotId
Topic.snapshotId ──► ContentSnapshot.snapshotId
Lesson.snapshotId ──► ContentSnapshot.snapshotId
Curriculum.snapshotId ──► ContentSnapshot.snapshotId

CMF Draft.ContentReference = (ContentType, contentId) →
  ContentType.PROGRAM → Program.id
  ContentType.GRADE_SUBJECT → GradeSubject.id
  ContentType.TOPIC → Topic.id
  ContentType.LESSON → Lesson.id
```

### 2.4 Школьный контекст

```
SchoolEntity.educationSystem ──► EducationSystemEntity
SchoolClassEntity.localEducationSystem ──► EducationSystemEntity (optional override)
SchoolClassEntity.classTemplate ──► ClassTemplateEntity (gradeLevel + classLetter)
SchoolClassEntity implements AcademicContext
SchoolEntity implements AcademicOrganization
```

---

## Раздел 3: Все найденные Entity

### 3.1 Основные entity модуля education

| Entity | Пакет | Таблица | Назначение | Используется | Legacy | Решение |
|--------|-------|---------|------------|-------------|-------|---------|
| `Program` | `education.domain.model` | `program` | Образовательная программа | ✅ Да | Нет | Оставить |
| `GradeSubject` | `education.domain.model` | `grade_subject` | Связка предмет+класс+программа | ✅ Да | Нет | Оставить |
| `Curriculum` | `education.domain.model` | `curriculum` | КТП (календарно-тематическое планирование) | ✅ Да | Нет | Оставить |
| `Topic` | `education.domain.model` | `topic` | Тема внутри GradeSubject | ✅ Да | Нет | Оставить |
| `Lesson` | `education.domain.model` | `lesson` | Урок внутри темы | ✅ Да | Нет | Оставить |
| `Activity` | `education.domain.model` | `activity` | Элементарная единица активности | ✅ Да | Нет | Оставить |

### 3.2 Entity справочников (dictionary)

| Entity | Пакет | Таблица | Назначение | Используется | Legacy | Решение |
|--------|-------|---------|------------|-------------|-------|---------|
| `EducationSystemEntity` | `dictionary.educationsystem` | `education_system` | Система образования (RUSSIA, IB, ...) | ✅ Да | Нет | Оставить |
| `GradeLevelEntity` | `dictionary.gradelevel` | `grade_level` | Уровень класса (1-11) | ✅ Да | Нет | Оставить |
| `GradeScaleEntity` | `dictionary.gradescale` | `grade_scales` | Шкала оценивания | ✅ Да | Нет | Оставить |
| `GradeValueEntity` | `dictionary.gradevalue` | `grade_values` | Значение оценки | ✅ Да | Нет | Оставить |
| `LearningAreaEntity` | `dictionary.learningarea` | `learning_area` | Предметная область | ✅ Да | Нет | Оставить |
| `SubjectTypeEntity` | `dictionary.subjecttype` | `subject_type` | Тип предмета | ✅ Да | Нет | Оставить |
| `ClassLetterEntity` | `dictionary.classletter` | `class_letter` | Буква класса (А, Б, ...) | ✅ Да | Нет | Оставить |
| `ClassTemplateEntity` | `dictionary.classtemplate` | `class_template` | Шаблон класса (уровень+буква) | ✅ Да | Нет | Оставить |

### 3.3 Entity предметов (subject / subjects / subject_dictionary)

| Entity | Пакет | Таблица | Назначение | Используется | Legacy | Решение |
|--------|-------|---------|------------|-------------|-------|---------|
| `SubjectEntity` | `subject_dictionary.entity` | `subject_dictionary` | Справочник предметов | ✅ Да | ⚠️ Частично | Оставить (переименовать) |

**Примечание:** Существует также таблица `subject` (создана в V4 как наследник `ContentBaseEntity`), которая дублирует `subject_dictionary`. В коде используется только `SubjectEntity` из `subject_dictionary.entity`, маппящийся на таблицу `subject_dictionary`.

### 3.4 Entity смежных модулей

| Entity | Пакет | Таблица | Назначение | Связь с education |
|--------|-------|---------|------------|-------------------|
| `SchoolEntity` | `school` | `schools` | Школа | Реализует `AcademicOrganization`, ссылается на `EducationSystemEntity` |
| `SchoolClassEntity` | `school.entity` | `school_classes` | Класс в школе | Реализует `AcademicContext` |
| `QuestionEntity` (assessment) | `assessment.domain` | `question` | Вопрос | `@ManyToOne → Activity` |
| `QuizEntity` | `assessment.domain` | `quiz` | Тест | `Activity.quizId → QuizEntity.id` |
| `CourseEntity` | `grade.entity` | `course` | Курс (учитель+предмет) | Ссылается на `SubjectEntity` |
| `GradeEntity` | `grade.entity` | `grades` | Оценка ученика | Непрямая связь через CourseEntity |

### 3.5 Entity CMF

| Entity | Пакет | Таблица | Назначение |
|--------|-------|---------|------------|
| `Draft` | `cmf.domain` | `draft` | Черновик контента (JSONB) |
| `ContentSnapshot` | `cmf.domain` | `content_snapshot` | Опубликованная версия |
| `WorkflowDefinition` | `cmf.domain` | `workflow_definition` | Определение workflow |
| `WorkflowTransition` | `cmf.domain` | `workflow_transition` | Переход workflow |
| `ModerationTask` | `cmf.domain` | `moderation_task` | Задача модерации |
| `ModerationDecision` | `cmf.domain` | `moderation_decision` | Решение модератора |
| `ModerationComment` | `cmf.domain` | `moderation_comment` | Комментарий модерации |

### 3.6 Неиспользуемые / проблемы

| Entity | Проблема |
|--------|----------|
| `chapter` (таблица) | Создана в V6, удалена из кода, V94 документирует как deprecated. Java-entity отсутствует. |
| `grade` (таблица) | Создана V6, простая lookup-таблица (code, name, sort_order). Java-entity `GradeEntity` существует в пакете `grade.entity`, но это другая таблица `grades`. Таблица `grade` из V6 — мёртвая. |
| `subject` (таблица дубль) | Дублирует `subject_dictionary`. Java-entity отсутствует. |
| `CourseEntity` в `grade.entity` | Не является частью education, но используется `CourseService` как основная entity для курса. |
| Пустой пакет `curriculum/` | Пакет существует, но все директории пусты. Реализация Curriculum живёт в `education/`. |

---

## Раздел 4: Все таблицы БД (education-связанные)

| Таблица | Используется | Legacy | Создана | Примечание | Решение |
|---------|-------------|--------|---------|------------|---------|
| `education_system` | ✅ | Нет | V75 | Системы образования | Оставить |
| `program` | ✅ | Нет | V6 | Образовательные программы | Оставить |
| `grade_subject` | ✅ | Нет | V6 | Связка предмет+класс+программа | Оставить |
| `curriculum` | ✅ | Нет | V6 | КТП | Оставить |
| `topic` | ✅ | Нет | V6 | Темы | Оставить |
| `lesson` | ✅ | Нет | V6 | Уроки | Оставить |
| `activity` | ✅ | Нет | V6 | Активности | Оставить |
| `grade_level` | ✅ | Нет | V4 | Уровни классов | Оставить |
| `subject_dictionary` | ✅ | ⚠️ | V4 | Основной справочник предметов | Оставить (переименовать) |
| `subject_type` | ✅ | Нет | V4 | Типы предметов | Оставить |
| `learning_area` | ✅ | Нет | V68 | Предметные области | Оставить |
| `grade_scales` | ✅ | Нет | V4 | Шкалы оценивания | Оставить |
| `grade_values` | ✅ | Нет | V4 | Значения оценок | Оставить |
| `class_letter` | ✅ | Нет | V4 | Буквы классов | Оставить |
| `class_template` | ✅ | Нет | V4 | Шаблоны классов | Оставить |
| `chapter` | ❌ | ✅ | V6 | Deprecated, нет Java-entity | Удалить |
| `grade` (V6) | ❌ | ✅ | V6 | Мёртвая таблица | Удалить |
| `subject` (дубль) | ❌ | ✅ | V4 | Дублирует subject_dictionary | Удалить |
| `course` | ✅ | Нет | V9 | Курсы (grade module) | Оставить |
| `course_student` | ✅ | Нет | V9 | Зачисление на курсы | Оставить |
| `grades` | ✅ | Нет | V9 | Оценки | Оставить |
| `schools` | ✅ | Нет | V84 | Школы | Оставить |
| `school_classes` | ✅ | Нет | V5 | Классы в школах | Оставить |
| `question` | ✅ | Нет | V7 | Вопросы (assessment) | Оставить |
| `quiz` | ✅ | Нет | V7 | Тесты (assessment) | Оставить |
| `draft` | ✅ | Нет | V8 | Черновики CMF | Оставить |
| `content_snapshot` | ✅ | Нет | V8 | Снэпшоты CMF | Оставить |

### Legacy-таблицы, удалённые в V92

| Таблица | Создана | Удалена |
|---------|---------|---------|
| `programs` (legacy, мн.ч.) | V5 | V92 |
| `program_curriculum` | V5 | V92 |
| `program_curriculum_grade` | V5 | V92 |
| `program_curriculum_grade_subject` | V5 | V92 |
| `program_curriculum_topic` | V5 | V92 |

---

## Раздел 5: Все сервисы

### 5.1 Сервисы модуля education

| Service | Пакет | Используется | Решение |
|---------|-------|-------------|---------|
| `ProgramService` | `education.application.service` | ✅ (контроллером) | Оставить |
| `GradeSubjectService` | `education.application.service` | ✅ (контроллером) | Оставить |
| `CurriculumService` | `education.application.service` | ✅ (контроллером) | Оставить |
| `TopicService` | `education.application.service` | ✅ (контроллером) | Оставить |
| `LessonService` | `education.application.service` | ✅ (контроллером) | Оставить |
| `ActivityService` | `education.application.service` | ✅ (контроллером) | Оставить |
| `AcademicEnvironmentResolver` | `education.domain.service` | ✅ (внутренний) | Оставить |
| `EducationSystemLookupService` | `education.context` | ✅ (контекстом) | Оставить |
| `EducationSystemResolver` | `education.context` | ✅ (контекстом) | Оставить |

### 5.2 Сервисы справочников

| Service | Пакет | Используется | Решение |
|---------|-------|-------------|---------|
| `EducationSystemService` | `dictionary.educationsystem` | ✅ (контроллером) | Оставить |
| `GradeLevelService` | `dictionary.gradelevel` | ✅ (контроллером) | Оставить |
| `GradeScaleService` (interface+impl) | `dictionary.gradescale` | ✅ (контроллером) | Оставить |
| `GradeValueService` | `dictionary.gradevalue` | ✅ (контроллером) | Оставить |
| `LearningAreaService` | `dictionary.learningarea` | ✅ (контроллером) | Оставить |
| `ClassLetterService` | `dictionary.classletter` | ✅ (контроллером) | Оставить |
| `ClassTemplateService` | `dictionary.classtemplate` | ✅ (контроллером) | Оставить |

### 5.3 Сервисы предметов (проблемная зона)

| Service | Пакет | Используется | Legacy | Решение |
|---------|-------|-------------|--------|---------|
| `SubjectService` (new) | `subjects.service` | ✅ | Нет | Оставить |
| `SubjectTypeService` (new) | `subjects.service` | ✅ | Нет | Оставить |
| `SubjectService` (legacy, no @Service) | `subject.service` | ❌ | ✅ Legacy | Удалить |
| `SubjectTypeService` (legacy) | `subject.service` | ❌ | ✅ Legacy (`@Service("legacySubjectTypeService")`) | Удалить |
| `SubjectDictionaryService` | `subject.service` | ❌ | ✅ Legacy | Удалить |
| `SubjectAssignmentService` | `subject.service` | ❌ | ✅ Удалён внутри (пустой) | Удалить |
| `SubjectAssignmentService` | `subjects.service` | ❌ | ✅ Удалён внутри (пустой) | Удалить |

### 5.4 Сервисы курса

| Service | Пакет | Используется | Legacy | Решение |
|---------|-------|-------------|--------|---------|
| `CourseService` | `course.service` | ✅ (контроллером) | Нет | Оставить |
| `SubjectService` (course-oriented) | `subject.service` | ❌ (нет @Service) | ✅ | Удалить |

### 5.5 Сервисы CMF

| Service | Пакет | Используется | Решение |
|---------|-------|-------------|---------|
| `DraftService` | `cmf.application` | Через CMF API | Оставить |
| `WorkflowService` | `cmf.application` | Через CMF API | Оставить |
| `PublishingService` | `cmf.application` | Через CMF API | Оставить |
| `ModerationService` | `cmf.application` | Через CMF API | Оставить |

---

## Раздел 6: Все REST API

### 6.1 API модуля education

| Endpoint | Методы | Используется фронтендом | Решение |
|----------|--------|------------------------|---------|
| `/api/v1/programs` | GET (search), POST | ✅ (programs API) | Оставить |
| `/api/v1/programs/{id}` | GET, PUT, DELETE | ✅ | Оставить |
| `/api/v1/programs/by-education-system/{id}` | GET | ✅ | Оставить |
| `/api/v1/programs/{id}/publish` | POST | ✅ | Оставить |
| `/api/v1/programs/{id}/archive` | POST | ✅ | Оставить |
| `/api/v1/grade-subjects` | GET (search), POST | ✅ | Оставить |
| `/api/v1/grade-subjects/{id}` | GET, PUT, DELETE | ✅ | Оставить |
| `/api/v1/grade-subjects/by-program/{id}` | GET | ✅ | Оставить |
| `/api/v1/curriculums` | GET (search), POST | ✅ | Оставить |
| `/api/v1/curriculums/{id}` | GET, PUT, DELETE | ✅ | Оставить |
| `/api/v1/curriculums/by-grade-subject/{id}` | GET | ✅ | Оставить |
| `/api/v1/curriculums/by-program/{id}` | GET | ✅ | Оставить |
| `/api/v1/curriculums/{id}/publish` | POST | ✅ | Оставить |
| `/api/v1/curriculums/{id}/archive` | POST | ✅ | Оставить |
| `/api/v1/topics` | GET (search), POST | ✅ | Оставить |
| `/api/v1/topics/{id}` | GET, PUT, DELETE | ✅ | Оставить |
| `/api/v1/topics/by-grade-subject/{id}` | GET | ✅ | Оставить |
| `/api/v1/lessons` | GET (search), POST | ✅ | Оставить |
| `/api/v1/lessons/{id}` | GET, PUT, DELETE | ✅ | Оставить |
| `/api/v1/lessons/by-topic/{id}` | GET | ✅ | Оставить |
| `/api/v1/lessons/{id}/move` | POST | ✅ | Оставить |
| `/api/v1/activities` | POST | ✅ | Оставить |
| `/api/v1/activities/{id}` | GET, PUT, DELETE | ✅ | Оставить |
| `/api/v1/activities/by-lesson/{id}` | GET | ✅ | Оставить |

### 6.2 API справочников

| Endpoint | Методы | Используется фронтендом | Решение |
|----------|--------|------------------------|---------|
| `/api/v1/education-systems` | GET | ✅ | Оставить |
| `/api/v1/education-systems/{id}` | GET | ✅ | Оставить |
| `/api/v1/education-systems/code/{code}` | GET | ✅ | Оставить |
| `/api/v1/grade-levels` | GET | ✅ | Оставить |
| `/api/v1/grade-levels/{id}` | GET | ✅ | Оставить |
| `/api/v1/grade-levels/by-level/{level}` | GET | ✅ | Оставить |
| `/api/v1/grade-scales` | GET, POST | ✅ | Оставить |
| `/api/v1/grade-scales/{id}` | PUT, PATCH | ✅ | Оставить |
| `/api/v1/grade-values/{scaleId}` | POST, GET | ✅ | Оставить |
| `/api/v1/grade-values` | GET | ✅ | Оставить |
| `/api/v1/learning-areas` | GET, POST | ✅ | Оставить |
| `/api/v1/learning-areas/{id}` | GET, PUT, PATCH, DELETE | ✅ | Оставить |
| `/api/v1/learning-areas/active` | GET | ✅ | Оставить |
| `/api/v1/learning-areas/statistics` | GET | ✅ | Оставить |
| `/api/v1/class-letters` | GET, POST | ✅ | Оставить |
| `/api/v1/class-letters/{id}` | GET, PUT, activate, deactivate | ✅ | Оставить |
| `/api/v1/class-templates` | GET, POST | ✅ | Оставить |
| `/api/v1/class-templates/{id}` | GET, activate, deactivate | ✅ | Оставить |
| `/api/v1/class-templates/generate` | POST | ✅ | Оставить |

### 6.3 API предметов

| Endpoint | Методы | Используется фронтендом | Legacy | Решение |
|----------|--------|------------------------|--------|---------|
| `/api/v1/subjects` | GET, POST | ✅ | Нет | Оставить |
| `/api/v1/subjects/{id}` | GET, PUT, PATCH, DELETE | ✅ | Нет | Оставить |
| `/api/v1/subjects/{id}/active` | PATCH | ✅ | Нет | Оставить |
| `/api/v1/subject-types` | GET, POST | ✅ | Нет | Оставить |
| `/api/v1/subject-types/{id}` | GET, PUT, PATCH, DELETE | ✅ | Нет | Оставить |

### 6.4 API курсов

| Endpoint | Методы | Используется фронтендом | Решение |
|----------|--------|------------------------|---------|
| `/api/v1/courses` | POST | ❓ Неизвестно | Уточнить |
| `/api/v1/courses/{id}` | GET, PUT, DELETE | ❓ Неизвестно | Уточнить |

### 6.5 API навигации

| Endpoint | Методы | Используется | Решение |
|----------|--------|-------------|---------|
| `/api/navigation` | GET | ✅ (фронтенд) | Оставить |
| `/api/navigation/version` | GET | ✅ (фронтенд) | Оставить |
| `/api/v1/admin/navigation/*` | CRUD | ✅ (админка) | Оставить |

---

## Раздел 7: Все права доступа

### 7.1 Права модуля Education Programs

**Домен: CURRICULUM, Категория: CURRICULUM**

| Permission Code | ID | Описание | Используется в коде |
|-----------------|-----|----------|---------------------|
| `PROGRAM_VIEW` | 1261 | Просмотр программ | ✅ `ProgramController` |
| `PROGRAM_CREATE` | 1262 | Создание программ | ✅ `ProgramController` |
| `PROGRAM_EDIT` | 1263 | Редактирование программ | ✅ `ProgramController` |
| `PROGRAM_DELETE` | 1264 | Удаление программ | ✅ `ProgramController` |
| `PROGRAM_ACTIVATE` | 1265 | Активация программ | ✅ `ProgramController` |
| `PROGRAM_DEACTIVATE` | 1266 | Деактивация программ | ✅ `ProgramController` |
| `CURRICULUM_VIEW` | 1271 | Просмотр КТП | ✅ `CurriculumController` |
| `CURRICULUM_CREATE` | 1272 | Создание КТП | ✅ `CurriculumController` |
| `CURRICULUM_EDIT` | 1273 | Редактирование КТП | ✅ `CurriculumController` |
| `CURRICULUM_PUBLISH` | 1274 | Публикация КТП | ✅ `CurriculumController` |
| `CURRICULUM_ARCHIVE` | 1275 | Архивация КТП | ✅ `CurriculumController` |
| `CURRICULUM_RESTORE` | 1276 | Восстановление КТП | ❓ Не используется в контроллере |
| `TOPIC_VIEW` | 1201 | Просмотр тем | ✅ `TopicController` |
| `TOPIC_CREATE` | 1202 | Создание тем | ✅ `TopicController` |
| `TOPIC_EDIT` | 1203 | Редактирование тем | ✅ `TopicController` |
| `TOPIC_DELETE` | 1204 | Удаление тем | ✅ `TopicController` |
| `TOPIC_PUBLISH` | 1205 | Публикация тем | ❓ Не используется |
| `TOPIC_ARCHIVE` | 1206 | Архивация тем | ❓ Не используется |
| `TOPIC_RESTORE` | 1207 | Восстановление тем | ❓ Не используется |
| `LESSON_VIEW` | 1221 | Просмотр уроков | ✅ `LessonController` |
| `LESSON_CREATE` | 1222 | Создание уроков | ✅ `LessonController` |
| `LESSON_EDIT` | 1223 | Редактирование уроков | ✅ `LessonController` |
| `LESSON_DELETE` | 1224 | Удаление уроков | ✅ `LessonController` |
| `LESSON_PUBLISH` | 1225 | Публикация уроков | ❓ Не используется |
| `LESSON_ARCHIVE` | 1226 | Архивация уроков | ❓ Не используется |
| `LESSON_RESTORE` | 1227 | Восстановление уроков | ❓ Не используется |
| `ACTIVITY_VIEW` | 1231 | Просмотр активностей | ✅ `ActivityController` |
| `ACTIVITY_CREATE` | 1232 | Создание активностей | ✅ `ActivityController` |
| `ACTIVITY_EDIT` | 1233 | Редактирование активностей | ✅ `ActivityController` |
| `ACTIVITY_DELETE` | 1234 | Удаление активностей | ✅ `ActivityController` |
| `ACTIVITY_PUBLISH` | 1235 | Публикация активностей | ❓ Не используется |
| `ACTIVITY_ARCHIVE` | 1236 | Архивация активностей | ❓ Не используется |
| `ACTIVITY_RESTORE` | 1237 | Восстановление активностей | ❓ Не используется |

**Права GradeSubject (через кастомные аннотации):**

| Permission Code | ID | Аннотация | Используется |
|-----------------|-----|-----------|-------------|
| `CURRICULUM_GRADE_SUBJECT_VIEW` | 1301 | `@CanViewGradeSubject` | ✅ `GradeSubjectController` |
| `CURRICULUM_GRADE_SUBJECT_CREATE` | 1302 | `@CanCreateGradeSubject` | ✅ `GradeSubjectController` |
| `CURRICULUM_GRADE_SUBJECT_EDIT` | 1303 | (через кастомный SpEL) | ✅ `GradeSubjectController` |
| `CURRICULUM_GRADE_SUBJECT_DELETE` | 1304 | (через кастомный SpEL) | ✅ `GradeSubjectController` |

### 7.2 Права справочников

| Permission Code | ID | Используется |
|-----------------|-----|-------------|
| `EDUCATION_SYSTEM_VIEW` | 1470 | ✅ |
| `SUBJECT_VIEW` | 1128 | ✅ |
| `SUBJECT_MANAGE` | 1121 | ✅ |
| `SUBJECT_TYPE_VIEW` | 1159 | ✅ |
| `SUBJECT_TYPE_MANAGE` | 1122 | ✅ |
| `LEARNING_AREA_VIEW` | 1454 | ✅ |
| `LEARNING_AREA_MANAGE` | 1453 | ✅ |
| `GRADE_LEVEL_VIEW` | 1129 | ✅ |
| `GRADE_LEVEL_MANAGE` | 1127 | ✅ |
| `CLASS_TEMPLATE_VIEW` | 1161 | ✅ |
| `CLASS_TEMPLATE_MANAGE` | 1131 | ✅ |
| `CLASS_LETTER_VIEW` | 1162 | ✅ |
| `CLASS_LETTER_MANAGE` | 1132 | ✅ |
| `GRADE_SCALE_VIEW` | 1156 | ✅ |
| `GRADE_SCALE_MANAGE` | 1124 | ✅ |
| `GRADE_VALUE_VIEW` | 1157 | ✅ |
| `GRADE_VALUE_MANAGE` | 1125 | ✅ |
| `COURSE_VIEW` | 1141 | ✅ `CourseController` |
| `COURSE_CREATE` | 1142 | ✅ `CourseController` |
| `COURSE_EDIT` | 1143 | ✅ `CourseController` |
| `COURSE_DELETE` | 1144 | ✅ `CourseController` |

### 7.3 Deprecated-права

| Permission Code | Замена | Причина |
|-----------------|--------|---------|
| `GRADE_SUBJECT_VIEW` (1301) | `CURRICULUM_GRADE_SUBJECT_VIEW` | Переименование |
| `GRADE_SUBJECT_CREATE` (1302) | `CURRICULUM_GRADE_SUBJECT_CREATE` | Переименование |
| `GRADE_SUBJECT_EDIT` (1303) | `CURRICULUM_GRADE_SUBJECT_EDIT` | Переименование |
| `GRADE_SUBJECT_DELETE` (1304) | `CURRICULUM_GRADE_SUBJECT_DELETE` | Переименование |
| `GRADE_SUBJECT_PUBLISH` (1305) | `CURRICULUM_GRADE_SUBJECT_ACTIVATE` | Переименование |
| `GRADE_SUBJECT_ARCHIVE` (1306) | `CURRICULUM_GRADE_SUBJECT_DEACTIVATE` | Переименование |
| `GRADE_VIEW` (1171) | `STUDENT_GRADE_VIEW` | Переход к student-centric naming |
| `GRADE_CREATE` (1172) | `STUDENT_GRADE_CREATE` | Переход к student-centric naming |
| `GRADE_EDIT` (1173) | `STUDENT_GRADE_EDIT` | Переход к student-centric naming |
| `GRADE_APPROVE` (1174) | `STUDENT_GRADE_APPROVE` | Переход к student-centric naming |
| `GRADE_REJECT` (1175) | `STUDENT_GRADE_REJECT` | Переход к student-centric naming |

### 7.4 Роли

| Роль | Приоритет | Получает права education |
|------|-----------|------------------------|
| `SYSTEM_ADMIN` | 100 | Все права (bypass через PermissionService) |
| `ADMINISTRATOR` | 80 | Все права справочников + CURRICULUM_VIEW + PROGRAM_VIEW |
| `CONTENT_MANAGER` | 60 | CURRICULUM/TOPIC/LESSON/ACTIVITY/QUIZ (через V95) |
| `TEACHER` | 40 | Назначается через админ-интерфейс |
| `STUDENT` | 20 | Минимальные права |
| `PARENT` | 10 | Минимальные права |

---

## Раздел 8: Все найденные проблемы

### 8.1 Дублирование

| Проблема | Описание | Файлы |
|----------|----------|-------|
| **Три пакета для предметов** | `subject/` (legacy), `subjects/` (current), `subject_dictionary/` (entity) — три пакета для одной сущности | `subject/`, `subjects/`, `subject_dictionary/` |
| **Две таблицы предметов** | `subject_dictionary` (BaseEntity) и `subject` (ContentBaseEntity) — дубли | V4 migration |
| **Два репозитория для CourseEntity** | `CourseRepository` (course) и `GradeCourseRepository` (grade) — одинаковые запросы | `course/repository/CourseRepository.java`, `grade/repository/GradeCourseRepository.java` |
| **Два SubjectMapper** | legacy (минимальный) и current (полный) | `subject/mapper/SubjectMapper.java`, `subjects/mapper/SubjectMapper.java` |
| **Два SubjectTypeCodeNormalizer** | legacy и current | `subject/component/`, `subjects/component/` |
| **Два SubjectTypeService** | `@Service("legacySubjectTypeService")` и `@Service` (без qualifier) | `subject/service/`, `subjects/service/` |
| **Два CreateCourseRequest** | Одинаковые record в двух пакетах | `subject/dto/CreateCourseRequest.java`, `subjects/dto/CreateCourseRequest.java` |
| **Пустой пакет curriculum/** | Все 4 поддиректории пусты — шаблон, который не используется | `curriculum/` |
| **Два QuestionModule** | `question/` (legacy, простая модель) и `assessment/` (current, versioned) | `question/`, `assessment/` |

### 8.2 Legacy / мёртвый код

| Компонент | Тип | Обоснование |
|-----------|-----|-------------|
| Пакет `subject/` (целиком) | Legacy | Все 3 сервиса имеют legacy-квалификаторы или не являются Spring beans. Никто не импортирует из этого пакета. |
| `SubjectAssignmentService` (оба) | Dead | Содержит только `// Deleted` |
| `SubjectService` в `subject/` | Dead | Не имеет `@Service` — не Spring bean |
| `GradeScaleService` (в `grade/service/`) | Dead | Удалён (пустой) |
| Таблица `chapter` | Dead | Нет Java entity, V94 документирует как deprecated |
| Таблица `grade` (из V6) | Dead | Нет Java entity |
| Таблица `subject` (дубль) | Dead | Нет Java entity |
| `curriculum/` пакет | Dead | Все поддиректории пусты |
| `@CanViewGradeSubject` / `@CanCreateGradeSubject` | Custom annotations | Работают, но дублируют `@PreAuthorize` паттерн |
| Legacy паскаль-кейс в audit | Backward compat | `ResourceTypeConverter` маппит PascalCase → enum |

### 8.3 Stage 2 Backward Compatibility (в assessment)

| Компонент | Описание | Планируемое удаление |
|-----------|----------|---------------------|
| `QuestionVersionEntity.updateLegacyHierarchy()` | Обновляет legacy subjectId/topicId/chapterId | Stage 3 |
| `CreateQuestionRequest.activityId` vs `subjectId/topicId/chapterId` | Два способа указать контекст вопроса | Stage 3 (activityId станет mandatory) |
| Legacy поля `subjectId`, `topicId`, `chapterId` в `QuestionVersionEntity` | Дублируют навигацию через Activity | Stage 3 |

### 8.4 Нарушения архитектуры

| Проблема | Описание |
|----------|----------|
| **CourseEntity живёт в grade, а не в course** | Основная entity курса находится в пакете grade, хотя модуль course — это тонкий CRUD-фасад |
| **GradeLookupService импортирует CourseRepository** | Модуль grade знает о course, создавая циклическую связанность |
| **SubjectService (course-oriented) без @Service** | Класс существует, но не является Spring bean — это может быть ошибкой |
| **Разные базовые классы** | `BaseEntity` (id, createdAt, updatedAt) vs `ContentBaseEntity` (+ audit поля, version, soft-delete). Dictionaries используют разную иерархию |
| **GradeScaleController без @PreAuthorize** | Единственный controller справочника без проверки прав |
| **Entity-имена не везде явные** | `@Entity(name = "DictionarySubjectTypeEntity")` для SubjectTypeEntity, но другие entity не имеют явных имён |

### 8.5 Согласованность именования

| Проблема | Примеры |
|----------|---------|
| Subject vs Subjects vs SubjectDictionary | Три разных пакета для одной сущности |
| EducationSystem (Java code) vs education_system (DB) | Ок, но entity называется EducationSystemEntity, а не EducationSystem |
| GradeLevel (entity) vs GradeLevelEntity | В dictionary используется GradeLevelEntity, в education используется GradeLevel (через ManyToOne) |
| Curriculum vs Curriculums (URL) | `/api/v1/curriculums` — style: множественное число |
| activityType: `QUIZ` vs `quizId` | ActivityType.QUIZ, но поле quizId (не `quizUuid`) |
| Program.status? | У Program нет статуса, в отличие от Curriculum.status |
| Versioning не везде | Program, GradeSubject, Topic, Lesson, Curriculum имеют versioning. Activity — нет. |

### 8.6 Миграции

| Проблема | Миграции |
|----------|----------|
| Пропущенные версии | V18, V19, V42, V67 отсутствуют |
| Баг-цикл learning areas | V70 (ID conflict) → V72 (fix) → V73 (fix) — три миграции для одной фичи |
| Tenant архитектура создана и удалена | V81-V89 (создание) → V90 (полное удаление) — 10 миграций впустую |
| V48 consumed sequence IDs | V48 использовал auto-increment ID 1453-1483, что вызвало конфликт с V70 |

---

## Раздел 9: Что можно использовать повторно

### 9.1 Полностью пригодные компоненты

| Компонент | Причина |
|-----------|---------|
| **ContentBaseEntity** | Готовая базовая entity с soft-delete, optimistic locking, audit полями |
| **Entity иерархия** (Program → Activity) | Полностью реализована доменная модель образовательного контента |
| **Репозитории** (6 шт. в education) | С EntityGraph, soft-delete фильтрацией, поиском, проверками уникальности |
| **Сервисы** (6 шт. в education) | Полный CRUD + publish/archive для Curriculum + audit |
| **Контроллеры** (6 шт. в education) | REST API с permission-based доступом |
| **DTO + MapStruct мапперы** | 12 request DTO, 7 response DTO, 6 MapStruct mapper + 1 utility mapper |
| **EducationContext** | Контекст education system через header `X-Education-System` |
| **CMF** (Content Management Framework) | Generic engine для draft → workflow → publish lifecycle |
| **PermissionCode + PermissionDomain** | Полный каталог прав для education |
| **Navigation** | Database-driven навигация с permission-based фильтрацией |
| **Audit DSL** | Готовый DSL для аудита всех мутирующих операций |
| **Справочники** (dictionary) | 8 полностью реализованных справочников с CRUD |
| **Frontend Programs feature** | ProgramTree с 4-уровневой иерархией (GradeSubject → Topic → Lesson → Activity) |
| **Frontend Reference pages** | Страницы для Subjects, SubjectTypes, LearningAreas, EducationSystems, GradeLevels |
| **Frontend i18n** | Полные переводы EN/RU для всех education-компонентов (12 файлов) |

### 9.2 Пригодные после минимальной адаптации

| Компонент | Что нужно |
|-----------|-----------|
| `subjects/service/SubjectService` | Уже используется, но нужно удалить legacy `subject/` |
| `subjects/service/SubjectTypeService` | Уже используется, но нужно удалить legacy `subject/` |
| `course/service/CourseService` | Работает, но CourseEntity надо переместить в course |

---

## Раздел 10: Что необходимо переработать

### 10.1 Требующие рефакторинга

| Компонент | Тип рефакторинга | Описание |
|-----------|-----------------|----------|
| **Subject model** (3 пакета → 1) | Консолидация | Удалить `subject/` (legacy). Оставить `subjects/` (current) как единственный пакет. Entity SubjectEntity переместить в `subjects/entity/` |
| **CourseEntity** (переместить) | Перемещение | CourseEntity живёт в `grade.entity`, но используется `course/service/CourseService`. Переместить в `course/entity/` |
| **GradeCourseRepository vs CourseRepository** | Консолидация | Два репозитория для CourseEntity. Нужен один. |
| **Chapter table** | Удаление | Удалить таблицу chapter, создать миграцию V96 |
| **Grade table (V6)** | Удаление | Удалить мёртвую таблицу grade |
| **Subject table (дубль)** | Удаление | Удалить дублирующую таблицу subject |
| **Curriculum status lifecycle** | Доработка | Сейчас CurriculumStatus.DRAFT → PUBLISHED → ARCHIVED. Нужен полный цикл DRAFT → SUBMITTED → UNDER_REVIEW → APPROVED → PUBLISHED → ARCHIVED как в CMF |
| **Activity versioning** | Добавление | Activity не имеет currentVersion/publishedVersion/snapshotId в отличие от всех parent-entity |
| **Activity.activityType как String** | Enum → DB enum | Сейчас хранится как VARCHAR(30). Лучше использовать PostgreSQL ENUM |
| **Program.status** | Добавление | Program не имеет статуса (DRAFT/PUBLISHED/ARCHIVED), хотя Curriculum имеет |
| **Assessment Stage 3 migration** | Очистка | Удалить legacy subjectId/topicId/chapterId из QuestionVersionEntity, сделать activityId mandatory |
| **GradeSubject permissions** | Стандартизация | Заменить кастомные аннотации `@CanViewGradeSubject` на `@PreAuthorize` с `CURRICULUM_GRADE_SUBJECT_*` |
| **GradeScaleController security** | Добавление | Добавить `@PreAuthorize` |

---

## Раздел 11: Что необходимо удалить

### 11.1 Legacy-компоненты для удаления

| Компонент | Тип | Причина |
|-----------|-----|---------|
| `subject/` (весь пакет) | Java package | Legacy, не используется никем |
| `subject/service/SubjectService.java` | Java class | Не Spring bean, не используется |
| `subject/service/SubjectTypeService.java` | Java class | Legacy, дублируется в `subjects/` |
| `subject/service/SubjectDictionaryService.java` | Java class | Не используется |
| `subject/service/SubjectAssignmentService.java` | Java class | Пустой (// Deleted) |
| `subject/mapper/SubjectMapper.java` | Java class | Legacy (qualifier "legacySubjectMapper") |
| `subject/component/SubjectTypeCodeNormalizer.java` | Java class | Legacy (qualifier "legacySubjectTypeCodeNormalizer") |
| `subject/dto/*` (8 files) | Java classes | Legacy DTO без валидации |
| `subjects/service/SubjectAssignmentService.java` | Java class | Пустой (// Deleted) |
| `curriculum/` (весь пакет) | Java package | Пустой шаблон |
| `chapter` таблица | DB table | Нет entity, deprecated |
| `grade` таблица (из V6) | DB table | Мёртвая |
| `subject` таблица (дубль) | DB table | Дублирует subject_dictionary |

### 11.2 Stage 3 (будущее удаление)

| Компонент | Когда |
|-----------|-------|
| `QuestionVersionEntity.updateLegacyHierarchy()` | Stage 3 |
| Legacy поля `subjectId`, `topicId`, `chapterId` в QuestionVersionEntity | Stage 3 |
| `CreateQuestionRequest.subjectId/topicId/chapterId` | Stage 3 |

---

## Раздел 12: Что отсутствует

### 12.1 Функциональность, которой нет

| Функция | Описание | Важность |
|---------|----------|----------|
| **Teacher workspace UI** | Нет UI для учителей (просмотр уроков, выставление оценок) | Высокая |
| **Student workspace UI** | Нет UI для учеников (просмотр материалов, выполнение заданий) | Высокая |
| **Parent workspace UI** | Нет UI для родителей (просмотр успеваемости) | Средняя |
| **Assessment Activity Picker UI** | API существует, но UI-компоненты не реализованы | Средняя |
| **Lesson standalone page** | Уроки только в ProgramTree, нет отдельной страницы урока | Средняя |
| **Activity standalone page** | Активности только в ProgramTree | Низкая |
| **GradeSubject standalone page** | Только в ProgramTree | Низкая |
| **Chapter support** | В assessment есть Chapter в иерархии, в education нет | Средняя |
| **Education Dashboard** | Нет дашборда с education-виджетами | Средняя |
| **Grading UI** | Маршруты существуют, страниц нет | Средняя |
| **Teacher/Student navigation** | WORKSPACE: TEACHER и STUDENT не имеют seeded navigation items | Высокая |
| **Backend message bundles** | Нет `messages.properties` для локализованных сообщений сервисов | Средняя |
| **Tests for education module** | Не найдены тесты для education services/controllers | Высокая |
| **Integration tests with CMF** | Не проверена интеграция publishing → snapshot | Средняя |
| **Activity → Assessment integration** | Связь Activity.quizId → QuizEntity не имеет UI для создания/выбора | Средняя |
| **Program → CMF publishing UI** | Program имеет publish, но UI для workflow (draft → review → publish) не реализован | Средняя |
| **CurriculumTopics (КТП → темы)** | Сейчас Curriculum и Topic оба висят на GradeSubject, но связь Curriculum → Topic не реализована | Низкая |

### 12.2 Архитектурные пробелы

| Пробел | Описание |
|--------|----------|
| **ActivityType как String** | Должен быть enum или ссылочная таблица |
| **Resource (media) management** | Activity.mediaId (Long) никуда не ссылается. Нет entity Media |
| **Assessment → Grade integration** | QuizCompletedEvent не консьюмится для автогенерации оценок |
| **Multi-language content** | Нет поддержки многоязычного контента (i18n только для UI, не для данных) |
| **Content locking** | Нет механизма блокировки редактирования (кто-то уже редактирует) |
| **Bulk operations** | Нет массовых операций (импорт тем/уроков из Excel) |
| **Curriculum → Topic linking** | Curriculum и Topic не связаны напрямую (оба через GradeSubject) |
| **Version diff** | Нет механизма сравнения версий контента |

---

## Раздел 13: Архитектурные рекомендации

| Компонент | Рекомендация | Приоритет |
|-----------|-------------|-----------|
| **Education entities (Program → Activity)** | Оставить без изменений | Высокий |
| **Education repositories** | Оставить без изменений | Высокий |
| **Education services** | Оставить без изменений | Высокий |
| **Education controllers** | Оставить без изменений | Высокий |
| **Education DTO + Mappers** | Оставить без изменений | Высокий |
| **Education Context (X-Education-System)** | Оставить без изменений | Высокий |
| **CMF** | Оставить без изменений | Высокий |
| **Permission system** | Оставить без изменений | Высокий |
| **Navigation system** | Оставить без изменений | Высокий |
| **Audit DSL** | Оставить без изменений | Высокий |
| **Dictionary services** | Оставить без изменений | Высокий |
| **Frontend Programs feature** | Оставить, расширять | Высокий |
| **Frontend Reference pages** | Оставить, расширять | Высокий |
| **Frontend i18n** | Оставить, добавить недостающие ключи | Высокий |
| **Subject model (3 пакета)** | **Консолидировать** — удалить `subject/`, оставить `subjects/` | **Критический** |
| **CourseEntity** | **Переместить** из `grade.entity` в `course.entity` | Высокий |
| **GradeCourseRepository** | **Удалить** (оставить CourseRepository) | Высокий |
| **Legacy `subject/` package** | **Удалить** целиком | **Критический** |
| **Empty `curriculum/` package** | **Удалить** целиком | Средний |
| **Chapter table** | **Удалить** (V96 migration) | Средний |
| **Grade table (V6 legacy)** | **Удалить** | Средний |
| **Subject table (дубль)** | **Удалить** | Средний |
| **Assessment Stage 3 cleanup** | **Выполнить** — удалить legacy поля | Средний |
| **Activity versioning** | **Добавить** currentVersion/publishedVersion/snapshotId | Средний |
| **Program.status** | **Добавить** статус (DRAFT/PUBLISHED/ARCHIVED) | Низкий |
| **Curriculum lifecycle** | **Расширить** до полного workflow (как в CMF) | Низкий |
| **Teacher/Student workspace UI** | **Разработать** | Высокий |
| **Assessment Activity Picker UI** | **Реализовать** | Средний |
| **Backend message bundles** | **Создать** `messages.properties` для education | Средний |
| **Tests for education** | **Написать** модульные и интеграционные тесты | Высокий |
| **GradeScaleController security** | **Добавить** `@PreAuthorize` | Средний |
| **Custom annotations (CanViewGradeSubject)** | **Заменить** на `@PreAuthorize` | Низкий |
| **ActivityType as String** | **Заменить** на DB ENUM или ссылочную таблицу | Низкий |
| **Resource (media) management** | **Создать** сущность Media | Низкий |

---

## Итоговая оценка зрелости

### Оценка: 75%

### Аргументация:

**Сильные стороны (что работает хорошо):**

1. ✅ Полностью реализована доменная модель образовательного контента (6 entity с иерархией Program → Activity)
2. ✅ Полный CRUD через REST API с permission-based доступом (6 controllers, 6 services, 6 repositories)
3. ✅ Интеграция с CMF для управления жизненным циклом контента (draft → review → publish)
4. ✅ Контекст EducationSystem через HTTP-заголовок (multi-system support)
5. ✅ Полная система прав доступа (50+ permission codes для education)
6. ✅ Database-driven навигация с permission-фильтрацией
7. ✅ Audit DSL для всех мутирующих операций
8. ✅ Полноценный frontend: ProgramTree с 4 уровнями, CRUD для всех справочников
9. ✅ Полные EN/RU переводы для всех education-компонентов (12 файлов)
10. ✅ Чистая архитектура education-модуля (Domain → Application → Infrastructure → Controller)

**Проблемные зоны (что снижает оценку):**

1. ❌ **Дублирование subject model** (3 пакета, 2 таблицы) — снижает оценку на 10%
2. ❌ **Legacy-код** (`subject/` package, `curriculum/` пустой пакет) — снижает на 5%
3. ❌ **Мёртвые таблицы БД** (chapter, grade, subject дубль) — снижает на 3%
4. ❌ **Отсутствие Teacher/Student UI** — нет user-facing education интерфейсов — снижает на 5%
5. ❌ **Stage 2 backward compatibility в assessment** — незавершённая миграция — снижает на 2%
6. ❌ **Нет тестов** для education модуля — снижает на 5%
7. ❌ **Нет автономных страниц для Lesson/Activity/GradeSubject** — только в ProgramTree
8. ❌ **Assessment Activity Picker UI не реализован**

### Вывод

**Инфраструктура учебных программ готова к дальнейшему развитию на 75%.** 

Backend-инфраструктура (доменная модель, API, права, CMF, аудит, контекст) находится в высокой степени готовности (85-90%). 
Frontend-инфраструктура (ProgramTree, справочники) также хорошо проработана (70-75%), но отсутствие Teacher/Student workspace UI и автономных страниц для отдельных entity снижает оценку.

Критическим блокером является **дублирование subject model** (3 пакета), которое необходимо устранить перед началом любой крупной разработки. После консолидации subject model и удаления явного legacy-кода оценка зрелости повысится до 85-90%.

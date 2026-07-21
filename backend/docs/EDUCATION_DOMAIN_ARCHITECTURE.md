# Education Domain Architecture

## 1. Назначение Education Domain

### 1.1. Ответственность

Education Domain отвечает за управление **структурой образовательного контента** — иерархией учебных элементов от программы до конкретной активности.

**Основная ответственность:**
- Управление иерархической структурой учебного материала
- Определение связей между элементами (что внутри чего)
- Управление метаданными учебных элементов
- Обеспечение целостности структуры

### 1.2. Что входит

**Агрегаты:**
- **Program** — учебная программа (корневой агрегат)
- **Curriculum** — учебный план (агрегат второго уровня)
- **GradeSubject** — предмет в классе (агрегат третьего уровня)
- **Topic** — тема (агрегат четвертого уровня)
- **Chapter** — глава (агрегат пятого уровня)
- **Lesson** — урок (агрегат шестого уровня)
- **Activity** — активность (агрегат седьмого уровня)

**Справочники (отдельный Dictionary Context):**
- Grade (класс)
- Subject (предмет)

### 1.3. Что НЕ входит

**НЕ входит в Education Domain:**
- Draft, Version, Workflow, Publishing — это CMF
- Quiz, Question, Exercise — это Assessment Context
- Media, Character — это Media Context
- User, Role, Permission — это Identity и RBAC Context
- Publication, Draft (коммуникационный) — это Communication Context

### 1.4. Границы

Education Domain работает только со **структурой** контента. Он не управляет:
- Жизненным циклом (это делает CMF через Draft)
- Версионированием (это делает CMF через Version)
- Публикацией (это делает CMF через PublishingService)
- Оценкой знаний (это делает Assessment Context)

### 1.5. Зависимости

**Education Domain зависит от:**
- **CMF** (Customer-Supplier) — использует Draft для управления жизненным циклом
- **Dictionary Context** (Conformist) — использует Grade и Subject как справочники

**От Education Domain зависят:**
- **Assessment Context** (Customer-Supplier) — привязывает Quiz/Question к Activity
- **Media Context** (Conformist) — привязывает Media к Activity/Lesson

---

## 2. Bounded Context

### 2.1. Определение контекста

**Название:** Education Domain

**Тип:** Core Domain (основной домен SchoolPoint)

**Ответственность:** Управление иерархической структурой образовательного контента

### 2.2. Клиенты и поставщики

**Клиенты (кто использует Education Domain):**
- Assessment Context — привязывает вопросы и тесты к активностям
- Media Context — привязывает медиа к урокам и активностям
- CMF — создает Draft для учебных элементов
- Frontend — отображает структуру курса

**Поставщики (от кого зависит Education Domain):**
- CMF — предоставляет механизм Draft/Version/Publishing
- Dictionary Context — предоставляет справочники Grade и Subject

### 2.3. Context Map

```
┌─────────────────┐
│  Dictionary     │
│  Context        │
│  (Grade,        │
│   Subject)      │
└────────┬────────┘
         │ uses
         ▼
┌─────────────────┐         ┌─────────────────┐
│   Education     │◄────────│      CMF        │
│    Domain       │  uses   │                 │
│                 │         │  (Draft,        │
│  Program        │         │   Version,      │
│  Curriculum     │         │   Publishing)   │
│  GradeSubject   │         └─────────────────┘
│  Topic          │
│  Chapter        │
│  Lesson         │
│  Activity       │
└────────┬────────┘
         │ used by
         ▼
┌─────────────────┐         ┌─────────────────┐
│  Assessment     │         │     Media       │
│   Context       │         │    Context      │
│                 │         │                 │
│  Quiz           │         │  Media          │
│  Question       │         │  Character      │
│  Exercise       │         │                 │
└─────────────────┘         └─────────────────┘
```

**Типы отношений:**
- Education → Dictionary: **Conformist** (использует справочники как есть)
- Education → CMF: **Customer-Supplier** (CMF поставляет механизм жизненного цикла)
- Assessment → Education: **Customer-Supplier** (Assessment привязывается к Activity)
- Media → Education: **Conformist** (Media привязывается к структуре)

---

## 3. Основные агрегаты

### 3.1. Program (Aggregate Root)

**Назначение:** Учебная программа — корневой элемент структуры. Представляет полный курс обучения по предмету.

**Ответственность:**
- Хранение метаданных программы (название, описание)
- Управление списком Curriculum (учебных планов)
- Обеспечение целостности структуры

**Границы:**
- Program является корнем агрегата
- Все Curriculum принадлежат Program
- Program не может существовать без хотя бы одного Curriculum

**Состав:**
```
Program (Aggregate Root)
├── programId: Long
├── title: String
├── description: String
├── curricula: List<Curriculum> (Entity)
└── auditInfo: AuditInfo (VO)
```

**Инварианты:**
- Program должна иметь хотя бы один Curriculum
- Название программы не может быть пустым
- Нельзя удалить Program, если существуют опубликованные Curriculum

**Жизненный цикл:**
- Создается методистом
- Может быть активна/неактивна
- Архивируется при завершении учебного года

### 3.2. Curriculum (Entity внутри Program)

**Назначение:** Учебный план — определяет структуру обучения для конкретного класса/уровня.

**Ответственность:**
- Хранение метаданных учебного плана
- Управление списком GradeSubject
- Определение порядка изучения

**Границы:**
- Curriculum принадлежит Program
- Curriculum содержит список GradeSubject
- Curriculum не может существовать вне Program

**Состав:**
```
Curriculum (Entity)
├── curriculumId: Long
├── programId: Long (ссылка на Program)
├── title: String
├── gradeLevel: Grade (ссылка на Dictionary)
├── gradeSubjects: List<GradeSubject> (Entity)
└── sortOrder: Integer
```

**Инварианты:**
- Curriculum должен принадлежать Program
- Curriculum должен иметь хотя бы один GradeSubject
- Нельзя удалить Curriculum, если существуют опубликованные GradeSubject

### 3.3. GradeSubject (Aggregate Root)

**Назначение:** Предмет в классе — связывает предмет с классом и определяет структуру тем.

**Ответственность:**
- Хранение метаданных (предмет, класс, программа)
- Управление списком Topic
- Обеспечение уникальности кода в пределах Curriculum

**Границы:**
- GradeSubject является корнем агрегата
- GradeSubject содержит список Topic
- GradeSubject ссылается на Subject и Grade из Dictionary

**Состав:**
```
GradeSubject (Aggregate Root)
├── gradeSubjectId: Long
├── curriculumId: Long (ссылка на Curriculum)
├── subjectId: Long (ссылка на Subject из Dictionary)
├── gradeId: Long (ссылка на Grade из Dictionary)
├── code: String (уникальный в пределах Curriculum)
├── title: String
├── description: String
├── topics: List<Topic> (Entity)
├── sortOrder: Integer
└── auditInfo: AuditInfo (VO)
```

**Инварианты:**
- GradeSubject должен ссылаться на существующий Subject и Grade
- Код GradeSubject уникален в пределах Curriculum
- Нельзя удалить GradeSubject, если существуют опубликованные Topic

**Жизненный цикл:**
- Создается методистом
- Проходит через Draft (CMF)
- Публикуется через CMF

### 3.4. Topic (Entity внутри GradeSubject)

**Назначение:** Тема — раздел учебного предмета.

**Ответственность:**
- Хранение метаданных темы
- Управление списком Chapter
- Обеспечение уникальности кода в пределах GradeSubject

**Границы:**
- Topic принадлежит GradeSubject
- Topic содержит список Chapter
- Topic не может существовать вне GradeSubject

**Состав:**
```
Topic (Entity)
├── topicId: Long
├── gradeSubjectId: Long (ссылка на GradeSubject)
├── code: String (уникальный в пределах GradeSubject)
├── title: String
├── description: String
├── chapters: List<Chapter> (Entity)
├── sortOrder: Integer
└── auditInfo: AuditInfo (VO)
```

**Инварианты:**
- Topic должен принадлежать GradeSubject
- Код Topic уникален в пределах GradeSubject
- Нельзя удалить Topic, если существуют опубликованные Chapter

### 3.5. Chapter (Entity внутри Topic)

**Назначение:** Глава — подраздел темы.

**Ответственность:**
- Хранение метаданных главы
- Управление списком Lesson
- Обеспечение уникальности кода в пределах Topic

**Границы:**
- Chapter принадлежит Topic
- Chapter содержит список Lesson
- Chapter не может существовать вне Topic

**Состав:**
```
Chapter (Entity)
├── chapterId: Long
├── topicId: Long (ссылка на Topic)
├── code: String (уникальный в пределах Topic)
├── title: String
├── description: String
├── lessons: List<Lesson> (Entity)
├── sortOrder: Integer
└── auditInfo: AuditInfo (VO)
```

**Инварианты:**
- Chapter должен принадлежать Topic
- Код Chapter уникален в пределах Topic
- Нельзя удалить Chapter, если существуют опубликованные Lesson

### 3.6. Lesson (Aggregate Root)

**Назначение:** Урок — базовая единица учебного процесса.

**Ответственность:**
- Хранение метаданных урока
- Управление списком Activity
- Обеспечение уникальности кода в пределах Chapter
- Привязка к временным параметрам (длительность)

**Границы:**
- Lesson является корнем агрегата
- Lesson содержит список Activity
- Lesson может быть перемещен между Chapter (через доменное событие)

**Состав:**
```
Lesson (Aggregate Root)
├── lessonId: Long
├── chapterId: Long (ссылка на Chapter)
├── code: String (уникальный в пределах Chapter)
├── title: String
├── description: String
├── estimatedMinutes: Integer (ожидаемая длительность)
├── activities: List<Activity> (Entity)
├── sortOrder: Integer
└── auditInfo: AuditInfo (VO)
```

**Инварианты:**
- Lesson должен принадлежать Chapter
- Код Lesson уникален в пределах Chapter
- Нельзя удалить Lesson, если существуют опубликованные Activity
- Lesson может быть перемещен в другой Chapter (через LessonMovedEvent)

**Жизненный цикл:**
- Создается учителем
- Проходит через Draft (CMF)
- Публикуется через CMF
- Может быть перемещен между Chapter

### 3.7. Activity (Entity внутри Lesson)

**Назначение:** Активность — учебное задание или упражнение в рамках урока.

**Ответственность:**
- Хранение метаданных активности
- Определение типа активности
- Привязка к внешним ресурсам (Quiz, Media)

**Границы:**
- Activity принадлежит Lesson
- Activity может ссылаться на Quiz из Assessment Context
- Activity может ссылаться на Media из Media Context
- Activity не может существовать вне Lesson

**Состав:**
```
Activity (Entity)
├── activityId: Long
├── lessonId: Long (ссылка на Lesson)
├── code: String (уникальный в пределах Lesson)
├── title: String
├── description: String
├── activityType: ActivityType (VO: PRACTICE, QUIZ, HOMEWORK, LAB, PROJECT, EXAM)
├── quizId: Long (опциональная ссылка на Quiz из Assessment)
├── mediaId: Long (опциональная ссылка на Media из Media Context)
├── sortOrder: Integer
└── auditInfo: AuditInfo (VO)
```

**Инварианты:**
- Activity должна принадлежать Lesson
- Код Activity уникален в пределах Lesson
- Если activityType = QUIZ, то quizId обязателен
- Если activityType требует медиа, то mediaId обязателен

---

## 4. Assessment Integration

### 4.1. Место Assessment

**Quiz, Question, Exercise** относятся к **Assessment Context**, а не к Education Domain.

**Обоснование:**
- Assessment — это оценка знаний, а не структура контента
- Quiz и Question имеют собственный жизненный цикл (версионирование, публикация)
- Question может переиспользоваться в разных Quiz (банк вопросов)
- Assessment имеет собственную бизнес-логику (оценивание, статистика)

### 4.2. Контракт взаимодействия

**Education Domain предоставляет:**
- Activity — точка привязки для Assessment

**Assessment Context использует:**
- Activity из Education Domain как контейнер для Quiz

**Связь:**
```
Activity (Education Domain)
    │
    │ activityId
    │
    ▼
Quiz (Assessment Context)
    │
    │ quizId
    │
    ▼
Question (Assessment Context)
```

**Механизм связи:**
- Activity хранит `quizId` (ссылка на Quiz)
- Question хранит `activityId` (ссылка на Activity)
- Связь осуществляется через ID, не через прямые ссылки на агрегаты

### 4.3. Доменные события

**Education Domain генерирует:**
- `ActivityCreatedEvent` — Assessment может привязать Quiz
- `ActivityDeletedEvent` — Assessment должен отвязать Quiz
- `LessonMovedEvent` — Assessment обновляет привязки

**Assessment Context генерирует:**
- `QuizPublishedEvent` — Education может обновить статус Activity
- `QuizArchivedEvent` — Education может обновить статус Activity

---

## 5. Entities

### 5.1. Aggregate Roots

| Агрегат | Aggregate Root | Обоснование |
|---------|----------------|-------------|
| Program | Program | Корневой элемент, имеет собственный жизненный цикл |
| GradeSubject | GradeSubject | Имеет собственный жизненный цикл, может публиковаться независимо |
| Lesson | Lesson | Имеет собственный жизненный цикл, может перемещаться между Chapter |
| Activity | (не является Aggregate Root) | Принадлежит Lesson, не имеет собственного жизненного цикла |

### 5.2. Entities внутри агрегатов

| Агрегат | Entity | Identity | Обоснование |
|---------|--------|----------|-------------|
| Program | Curriculum | curriculumId | Имеет собственную идентичность, но принадлежит Program |
| GradeSubject | Topic | topicId | Имеет собственную идентичность, но принадлежит GradeSubject |
| Topic | Chapter | chapterId | Имеет собственную идентичность, но принадлежит Topic |
| Chapter | Lesson | lessonId | (Lesson — Aggregate Root, но может быть Entity в Chapter) |
| Lesson | Activity | activityId | Имеет собственную идентичность, но принадлежит Lesson |

**Примечание:** Lesson может быть как Aggregate Root, так и Entity внутри Chapter. В текущей архитектуре Lesson — Aggregate Root, так как может перемещаться между Chapter.

### 5.3. Identity

Все Entities используют **Long** как тип identity.

**Обоснование:**
- Long проще для работы в Java
- Long эффективнее для базы данных
- Long достаточно для масштаба SchoolPoint
- UUID не требуется (нет распределенной генерации)

---

## 6. Value Objects

### 6.1. AuditInfo

**Назначение:** Аудиторская информация о создании и изменении.

**Состав:**
```
AuditInfo (VO)
├── createdAt: Instant
├── createdById: Long
├── updatedAt: Instant
└── updatedById: Long
```

**Инварианты:**
- createdAt не может быть null
- createdById не может быть null
- updatedAt не может быть null
- updatedById не может быть null

**Использование:** Все агрегаты и entities содержат AuditInfo.

### 6.2. ActivityType

**Назначение:** Тип активности.

**Значения:**
- PRACTICE — практика
- QUIZ — тест
- HOMEWORK — домашнее задание
- LAB — лабораторная работа
- PROJECT — проект
- EXAM — экзамен

**Инварианты:**
- ActivityType не может быть null

### 6.3. Code

**Назначение:** Уникальный код элемента в пределах родителя.

**Состав:**
```
Code (VO)
└── value: String
```

**Инварианты:**
- Code не может быть пустым
- Code уникален в пределах родителя (GradeSubject, Topic, Chapter, Lesson)
- Code содержит только буквы, цифры и дефис
- Code имеет максимальную длину 50 символов

### 6.4. Title

**Назначение:** Название элемента.

**Состав:**
```
Title (VO)
└── value: String
```

**Инварианты:**
- Title не может быть пустым
- Title имеет максимальную длину 255 символов

### 6.5. Description

**Назначение:** Описание элемента.

**Состав:**
```
Description (VO)
└── value: String
```

**Инварианты:**
- Description может быть пустым
- Description имеет максимальную длину 5000 символов

### 6.6. Duration

**Назначение:** Длительность урока или активности.

**Состав:**
```
Duration (VO)
└── minutes: Integer
```

**Инварианты:**
- minutes не может быть отрицательным
- minutes имеет максимальное значение 480 (8 часов)

---

## 7. Aggregate Relationships

### 7.1. Иерархия агрегатов

```
Program (Aggregate Root)
    │
    │ содержит
    ▼
Curriculum (Entity)
    │
    │ содержит
    ▼
GradeSubject (Aggregate Root)
    │
    │ содержит
    ▼
Topic (Entity)
    │
    │ содержит
    ▼
Chapter (Entity)
    │
    │ содержит
    ▼
Lesson (Aggregate Root)
    │
    │ содержит
    ▼
Activity (Entity)
```

### 7.2. Допустимые связи

**Внутри Education Domain:**

| От | К | Тип связи | Обоснование |
|----|---|-----------|-------------|
| Program | Curriculum | One-to-Many | Program содержит Curriculum |
| Curriculum | GradeSubject | One-to-Many | Curriculum содержит GradeSubject |
| GradeSubject | Topic | One-to-Many | GradeSubject содержит Topic |
| Topic | Chapter | One-to-Many | Topic содержит Chapter |
| Chapter | Lesson | One-to-Many | Chapter содержит Lesson |
| Lesson | Activity | One-to-Many | Lesson содержит Activity |

**Внешние связи (через ID):**

| От | К | Тип связи | Обоснование |
|----|---|-----------|-------------|
| Curriculum | Grade | Many-to-One | Ссылка на Dictionary |
| GradeSubject | Subject | Many-to-One | Ссылка на Dictionary |
| GradeSubject | Grade | Many-to-One | Ссылка на Dictionary |
| Activity | Quiz | Many-to-One | Ссылка на Assessment |
| Activity | Media | Many-to-One | Ссылка на Media |

### 7.3. Запрещенные связи

**Запрещено:**
- Прямые ссылки между агрегатами из разных контекстов (только через ID)
- Bidirectional связи между агрегатами
- Ссылки на Entities внутри других агрегатов (только на Aggregate Root)

**Примеры:**
- ❌ Activity не может напрямую ссылаться на Topic (только через Lesson → Chapter → Topic)
- ❌ Lesson не может напрямую ссылаться на GradeSubject (только через Chapter → Topic → GradeSubject)
- ❌ Quiz не может напрямую ссылаться на Lesson (только через Activity)

### 7.4. Механизмы навигации

**Для навигации по иерархии используются:**
- **Repository** — для получения агрегата по ID
- **Domain Events** — для уведомления об изменениях
- **Query Service** — для сложных запросов

**Пример:**
```
// Получить все Activity для Topic
1. TopicRepository.findById(topicId) → Topic
2. ChapterRepository.findByTopicId(topicId) → List<Chapter>
3. LessonRepository.findByChapterId(chapterId) → List<Lesson>
4. ActivityRepository.findByLessonId(lessonId) → List<Activity>
```

---

## 8. Domain Invariants

### 8.1. Program Invariants

| ID | Инвариант | Проверка |
|----|-----------|----------|
| INV-P-001 | Program должна иметь хотя бы один Curriculum | При создании и удалении |
| INV-P-002 | Название программы не может быть пустым | При создании и изменении |
| INV-P-003 | Нельзя удалить Program, если существуют опубликованные Curriculum | При удалении |

### 8.2. Curriculum Invariants

| ID | Инвариант | Проверка |
|----|-----------|----------|
| INV-C-001 | Curriculum должен принадлежать Program | При создании |
| INV-C-002 | Curriculum должен иметь хотя бы один GradeSubject | При создании и удалении |
| INV-C-003 | Нельзя удалить Curriculum, если существуют опубликованные GradeSubject | При удалении |

### 8.3. GradeSubject Invariants

| ID | Инвариант | Проверка |
|----|-----------|----------|
| INV-GS-001 | GradeSubject должен ссылаться на существующий Subject и Grade | При создании |
| INV-GS-002 | Код GradeSubject уникален в пределах Curriculum | При создании и изменении |
| INV-GS-003 | Нельзя удалить GradeSubject, если существуют опубликованные Topic | При удалении |

### 8.4. Topic Invariants

| ID | Инвариант | Проверка |
|----|-----------|----------|
| INV-T-001 | Topic должен принадлежать GradeSubject | При создании |
| INV-T-002 | Код Topic уникален в пределах GradeSubject | При создании и изменении |
| INV-T-003 | Нельзя удалить Topic, если существуют опубликованные Chapter | При удалении |

### 8.5. Chapter Invariants

| ID | Инвариант | Проверка |
|----|-----------|----------|
| INV-CH-001 | Chapter должен принадлежать Topic | При создании |
| INV-CH-002 | Код Chapter уникален в пределах Topic | При создании и изменении |
| INV-CH-003 | Нельзя удалить Chapter, если существуют опубликованные Lesson | При удалении |

### 8.6. Lesson Invariants

| ID | Инвариант | Проверка |
|----|-----------|----------|
| INV-L-001 | Lesson должен принадлежать Chapter | При создании |
| INV-L-002 | Код Lesson уникален в пределах Chapter | При создании и изменении |
| INV-L-003 | Нельзя удалить Lesson, если существуют опубликованные Activity | При удалении |
| INV-L-004 | Lesson может быть перемещен в другой Chapter | При перемещении |

### 8.7. Activity Invariants

| ID | Инвариант | Проверка |
|----|-----------|----------|
| INV-A-001 | Activity должна принадлежать Lesson | При создании |
| INV-A-002 | Код Activity уникален в пределах Lesson | При создании и изменении |
| INV-A-003 | Если activityType = QUIZ, то quizId обязателен | При создании и изменении |
| INV-A-004 | Если activityType требует медиа, то mediaId обязателен | При создании и изменении |

---

## 9. Domain Events

### 9.1. Program Events

| Событие | Описание | Триггер |
|---------|----------|---------|
| `ProgramCreatedEvent` | Программа создана | Создание Program |
| `ProgramUpdatedEvent` | Программа обновлена | Изменение Program |
| `ProgramArchivedEvent` | Программа архивирована | Архивирование Program |
| `ProgramRestoredEvent` | Программа восстановлена | Восстановление Program |

### 9.2. Curriculum Events

| Событие | Описание | Триггер |
|---------|----------|---------|
| `CurriculumCreatedEvent` | Учебный план создан | Создание Curriculum |
| `CurriculumUpdatedEvent` | Учебный план обновлен | Изменение Curriculum |
| `CurriculumArchivedEvent` | Учебный план архивирован | Архивирование Curriculum |

### 9.3. GradeSubject Events

| Событие | Описание | Триггер |
|---------|----------|---------|
| `GradeSubjectCreatedEvent` | Предмет в классе создан | Создание GradeSubject |
| `GradeSubjectUpdatedEvent` | Предмет в классе обновлен | Изменение GradeSubject |
| `GradeSubjectPublishedEvent` | Предмет в классе опубликован | Публикация GradeSubject |
| `GradeSubjectArchivedEvent` | Предмет в классе архивирован | Архивирование GradeSubject |

### 9.4. Topic Events

| Событие | Описание | Триггер |
|---------|----------|---------|
| `TopicCreatedEvent` | Тема создана | Создание Topic |
| `TopicUpdatedEvent` | Тема обновлена | Изменение Topic |
| `TopicPublishedEvent` | Тема опубликована | Публикация Topic |
| `TopicArchivedEvent` | Тема архивирована | Архивирование Topic |

### 9.5. Chapter Events

| Событие | Описание | Триггер |
|---------|----------|---------|
| `ChapterCreatedEvent` | Глава создана | Создание Chapter |
| `ChapterUpdatedEvent` | Глава обновлена | Изменение Chapter |
| `ChapterPublishedEvent` | Глава опубликована | Публикация Chapter |
| `ChapterArchivedEvent` | Глава архивирована | Архивирование Chapter |

### 9.6. Lesson Events

| Событие | Описание | Триггер |
|---------|----------|---------|
| `LessonCreatedEvent` | Урок создан | Создание Lesson |
| `LessonUpdatedEvent` | Урок обновлен | Изменение Lesson |
| `LessonPublishedEvent` | Урок опубликован | Публикация Lesson |
| `LessonArchivedEvent` | Урок архивирован | Архивирование Lesson |
| `LessonMovedEvent` | Урок перемещен в другой Chapter | Перемещение Lesson |

### 9.7. Activity Events

| Событие | Описание | Триггер |
|---------|----------|---------|
| `ActivityCreatedEvent` | Активность создана | Создание Activity |
| `ActivityUpdatedEvent` | Активность обновлена | Изменение Activity |
| `ActivityPublishedEvent` | Активность опубликована | Публикация Activity |
| `ActivityArchivedEvent` | Активность архивирована | Архивирование Activity |

### 9.8. Формат событий

Все события имеют единую структуру:

```
EducationDomainEvent (Abstract)
├── eventId: UUID
├── eventType: String
├── timestamp: Instant
├── aggregateId: Long
├── aggregateType: String
├── actorId: Long
└── payload: Map<String, Object>
```

---

## 10. Domain Policies

### 10.1. ProgramPolicy

**Назначение:** Бизнес-правила для Program.

**Методы:**
- `canCreateProgram(user, programData): boolean`
- `canArchiveProgram(user, program): boolean`
- `canDeleteProgram(user, program): boolean`

### 10.2. CurriculumPolicy

**Назначение:** Бизнес-правила для Curriculum.

**Методы:**
- `canCreateCurriculum(user, curriculumData): boolean`
- `canArchiveCurriculum(user, curriculum): boolean`
- `canDeleteCurriculum(user, curriculum): boolean`

### 10.3. GradeSubjectPolicy

**Назначение:** Бизнес-правила для GradeSubject.

**Методы:**
- `canCreateGradeSubject(user, gradeSubjectData): boolean`
- `canPublishGradeSubject(user, gradeSubject): boolean`
- `canArchiveGradeSubject(user, gradeSubject): boolean`
- `canDeleteGradeSubject(user, gradeSubject): boolean`

### 10.4. TopicPolicy

**Назначение:** Бизнес-правила для Topic.

**Методы:**
- `canCreateTopic(user, topicData): boolean`
- `canPublishTopic(user, topic): boolean`
- `canArchiveTopic(user, topic): boolean`
- `canDeleteTopic(user, topic): boolean`

### 10.5. ChapterPolicy

**Назначение:** Бизнес-правила для Chapter.

**Методы:**
- `canCreateChapter(user, chapterData): boolean`
- `canPublishChapter(user, chapter): boolean`
- `canArchiveChapter(user, chapter): boolean`
- `canDeleteChapter(user, chapter): boolean`

### 10.6. LessonPolicy

**Назначение:** Бизнес-правила для Lesson.

**Методы:**
- `canCreateLesson(user, lessonData): boolean`
- `canPublishLesson(user, lesson): boolean`
- `canArchiveLesson(user, lesson): boolean`
- `canDeleteLesson(user, lesson): boolean`
- `canMoveLesson(user, lesson, targetChapter): boolean`

### 10.7. ActivityPolicy

**Назначение:** Бизнес-правила для Activity.

**Методы:**
- `canCreateActivity(user, activityData): boolean`
- `canPublishActivity(user, activity): boolean`
- `canArchiveActivity(user, activity): boolean`
- `canDeleteActivity(user, activity): boolean`

---

## 11. Интеграция с CMF

### 11.1. Общая схема

Education Domain использует CMF для управления жизненным циклом учебных элементов.

**Механизм:**
1. Education Domain создает агрегат (например, Topic)
2. Education Domain запрашивает CMF создать Draft для этого агрегата
3. Пользователь работает с Draft через CMF
4. При публикации CMF создает ContentSnapshot
5. Education Domain получает ContentSnapshot и сохраняет метаданные

### 11.2. Поток данных при создании Topic

```
1. Пользователь → Education Domain: Создать Topic
2. Education Domain: Создать Topic (получить topicId)
3. Education Domain → CMF: Создать Draft (ContentType.TOPIC, topicId, данные)
4. CMF: Draft создан (связь contentType + contentId → Draft хранится в CMF)
5. Пользователь → CMF: Редактировать Draft
6. CMF: Draft обновлен
7. Пользователь → CMF: Отправить на проверку
8. CMF: Draft отправлен на проверку
9. Пользователь → CMF: Опубликовать
10. CMF: ContentSnapshot создан (с snapshotId)
11. CMF → Education Domain: DraftPublishedEvent (snapshotId, versionNumber)
12. Education Domain: Сохранить snapshotId и versionNumber в Topic
```

**Важно:** Education Domain не хранит draftId. Связь Draft → агрегат хранится в CMF.

### 11.3. Поток данных при редактировании опубликованного Topic

```
1. Пользователь → Education Domain: Редактировать опубликованный Topic
2. Education Domain → CMF: Создать новый Draft на основе ContentSnapshot
3. CMF → Education Domain: Новый Draft создан
4. Пользователь → CMF: Редактировать Draft
5. Пользователь → CMF: Опубликовать
6. CMF → Education Domain: Новый ContentSnapshot создан
7. Education Domain: Обновить Topic с новой версией
```

### 11.4. Контракт интеграции

**Education Domain использует:**
- `DraftService` (из CMF) — создание и управление Draft
- `PublishingService` (из CMF) — публикация
- `ContentSnapshot` (из CMF) — снимок данных

**CMF использует:**
- `ContentTypeRegistry` (из CMF) — регистрация типов контента
- `ContentReference` (из CMF) — ссылка на агрегат

**Типы контента, регистрируемые Education Domain:**
- PROGRAM (Aggregate Root)
- GRADE_SUBJECT (Aggregate Root)
- TOPIC (Aggregate Root)
- LESSON (Aggregate Root)

**Исключенные типы:**
- CHAPTER — удален из модели
- CURRICULUM — Entity внутри GradeSubject, не имеет Draft
- ACTIVITY — Entity внутри Lesson, не имеет Draft

### 11.5. Обработка ContentSnapshot

**ContentSnapshot (Entity в CMF) содержит:**
- `snapshotId` (UUID) — уникальный идентификатор snapshot
- `versionNumber` — номер версии
- `data` — данные агрегата (сериализованные в JSON)
- `publishedAt` — дата публикации
- `publishedById` — кто опубликовал
- `snapshotHash` — хеш для проверки целостности

**Education Domain:**
- Получает `snapshotId` через доменное событие DraftPublishedEvent
- Сохраняет `snapshotId` в агрегате (для связи с CMF)
- Сохраняет `versionNumber` в агрегате
- Сохраняет `publishedAt` и `publishedById` в AuditInfo
- При необходимости запрашивает ContentSnapshot из CMF по snapshotId

---

## 12. Context Map

### 12.1. Полная схема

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
│  │ Program      │    │ Question     │    │              │          │
│  │ Curriculum   │    │ Exercise     │    │              │          │
│  │ GradeSubject │    │              │    │              │          │
│  │ Topic        │    │              │    │              │          │
│  │ Chapter      │    │              │    │              │          │
│  │ Lesson       │    │              │    │              │          │
│  │ Activity     │    │              │    │              │          │
│  └──────┬───────┘    └──────────────┘    └──────────────┘          │
│         │                                                            │
│         │ uses                                                       │
│         ▼                                                            │
│  ┌──────────────┐                                                   │
│  │ Dictionary   │                                                   │
│  │   Context    │                                                   │
│  │              │                                                   │
│  │ Grade        │                                                   │
│  │ Subject      │                                                   │
│  └──────────────┘                                                   │
│                                                                       │
└─────────────────────────────────────────────────────────────────────┘
```

### 12.2. Типы отношений

| Отношение | Тип | Описание |
|-----------|-----|----------|
| Education → Dictionary | Conformist | Использует справочники как есть |
| Education → CMF | Customer-Supplier | CMF поставляет механизм жизненного цикла |
| Education → RBAC | ACL | Использует permissions через Policy |
| Education → Identity | Conformist | Использует userId без модификации |
| Assessment → Education | Customer-Supplier | Привязывается к Activity |
| Media → Education | Conformist | Привязывается к структуре |

---

## 13. Открытые архитектурные вопросы

### 13.1. Вопрос: Program и Curriculum — отдельные агрегаты или один?

**Текущее решение:** Program и Curriculum — отдельные агрегаты (Program — Aggregate Root, Curriculum — Entity внутри Program).

**Обоснование:**
- Program может иметь несколько Curriculum (для разных классов)
- Curriculum может публиковаться независимо
- Program — это мета-контейнер

**Альтернатива:** Сделать Curriculum Aggregate Root, а Program — просто справочник.

**Статус:** Требуется уточнение у бизнес-аналитика.

### 13.2. Вопрос: Lesson — Aggregate Root или Entity внутри Chapter?

**Текущее решение:** Lesson — Aggregate Root.

**Обоснование:**
- Lesson может перемещаться между Chapter
- Lesson имеет собственный жизненный цикл
- Lesson может публиковаться независимо

**Альтернатива:** Сделать Lesson Entity внутри Chapter, запретить перемещение.

**Статус:** Утверждено.

### 13.3. Вопрос: Activity — Entity или Aggregate Root?

**Текущее решение:** Activity — Entity внутри Lesson.

**Обоснование:**
- Activity не имеет собственного жизненного цикла
- Activity не может существовать вне Lesson
- Activity не может перемещаться между Lesson

**Статус:** Утверждено.

### 13.4. Вопрос: Как обрабатывать перемещение Lesson?

**Текущее решение:** Через доменное событие `LessonMovedEvent`.

**Механизм:**
1. Lesson меняет `chapterId`
2. Генерируется `LessonMovedEvent`
3. Assessment Context обновляет привязки Activity → Quiz
4. Media Context обновляет привязки Media → Activity

**Статус:** Утверждено.

### 13.5. Вопрос: Как обрабатывать удаление агрегатов с опубликованными детьми?

**Текущее решение:** Запретить удаление, если существуют опубликованные дети.

**Механизм:**
- Нельзя удалить GradeSubject, если существуют опубликованные Topic
- Нельзя удалить Topic, если существуют опубликованные Chapter
- Нельзя удалить Chapter, если существуют опубликованные Lesson
- Нельзя удалить Lesson, если существуют опубликованные Activity

**Статус:** Утверждено.

---

## 14. Заключение

Education Domain описывает иерархическую структуру образовательного контента:

```
Program → Curriculum → GradeSubject → Topic → Chapter → Lesson → Activity
```

**Ключевые решения:**
- Program, GradeSubject, Lesson — Aggregate Roots
- Curriculum, Topic, Chapter, Activity — Entities внутри агрегатов
- Assessment (Quiz, Question) — отдельный контекст
- Интеграция с CMF через Draft и ContentSnapshot
- Связи с внешними контекстами через ID

**Следующий шаг:** DDD Domain Model — детальная модель агрегатов, entities, value objects, domain services, domain events.

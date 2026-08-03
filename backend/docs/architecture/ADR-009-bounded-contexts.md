# ADR-009: Разделение bounded context — Platform Administration и Content Studio

**Статус:** Approved
**Дата:** 2026-08-03
**Автор:** Architecture Board

---

## Контекст

Platform Administration и Content Studio — два независимых bounded context. Они имеют разные агрегаты, разные сценарии работы и разных пользователей. Исторически учебные программы, структура программ и учебные планы управлялись внутри Content Studio (`/content/programs`), что смешивало создание академической структуры и создание образовательного контента.

Смешение привело к:

1. Контент-менеджеру, управляющему академической структурой (программы, учебные планы);
2. Content Studio, импортирующему страницы управления программами (`ProgramDetailsPage` и т.д.);
3. Нарушению направленности зависимостей между доменами.

---

## Решение

### 1. Правило ответственности

> **Platform Administration отвечает за создание и сопровождение академической структуры. Content Studio отвечает исключительно за создание и сопровождение образовательного контента внутри уже существующей академической структуры.**

| Контекст | Ответственность |
|---|---|
| Platform Administration | Образовательные системы, программы, структура программы, учебные планы, предметы, предметы по классам (GradeSubject), учебные области, типы предметов, классы, справочники, пользователи, роли, организации, настройки платформы |
| Content Studio | Темы, уроки, активности, вопросы, тесты, сценарии, медиа, публикации — только в рамках выбранного Academic Context |
| Shared | Только Academic Context (модель, провайдер, стор, селекторы, Context API) и общая инфраструктура |

### 2. Направление зависимостей

Поток зависимостей направлен строго вниз, обратных и циклических зависимостей нет:

```
Platform Administration ──создаёт академическую структуру──▶ Academic Context
        │                                                          │
        ▼                                                          ▼
Academic Structure                                         Content Studio
(Education Systems, Programs,                              (Topics, Lessons, Activities,
 Program Structure, Curriculums,                           Questions, Quizzes, Scenarios)
 Reference Data)                                                   │
                                                                   ▼
                                                              Educational Content
                                                                   │
                                                                   ▼
                                                              Assessment
```

Запрещены:

- `features/content-studio` → `features/platform-administration` (любые импорты);
- `features/platform-administration` → `features/content-studio` (кроме общих shared-модулей);
- `shared/*` → `features/*`;
- любые циклические зависимости между слоями.

### 3. Content Studio не знает об управлении программами

Content Studio не импортирует: `ProgramDetailsPage`, `ProgramWorkspace`, `ProgramTabs`, `ProgramSettings`, `ProgramStructure`, `ProgramForm`, `ProgramCurriculumPage`. Content Studio знает только:

```
AcademicContext
    ├── educationSystemId
    ├── programId
    ├── gradeId
    └── subjectId
```

Academic Context — единственная точка входа в контент: страницы `/content/*` не открываются без выбранного контекста. При отсутствии контекста показывается `ContextRequiredPage` с кнопкой открытия `ContextDrawer` (без автооткрытия при refresh).

### 4. Shared ограничен Academic Context

`shared/academic-context` содержит только:

- `AcademicContext` (models);
- `AcademicContextProvider`;
- `AcademicContextStore`;
- селекторы (`useAcademicContext`, `useAcademicProgram/Grade/Subject`, `useHasAcademicContext`);
- Context API (контекстные lookup-хуки).

Запрещено размещать в shared бизнес-логику контента (Topics, Lessons, Activities, Questions, Quizzes) — она живёт в `features/content-studio/*`.

### 5. Разделение API

Program не является агрегатом для учебных планов и структуры:

- `Program API` — `/api/v1/programs*` → `ProgramService`;
- `Curriculum API` — `/api/v1/curricula*` и `/api/v1/program-grade-subjects/{id}/curriculums*` → `CurriculumService`;
- `Academic Context API` — `/api/content/context/*` (только чтение для выбора контекста).

Content Studio не вызывает логику `ProgramService` — только идентификаторы выбранного контекста.

---

## Технический долг

`PROGRAM_*`, `CURRICULUM_*`, `CURRICULUM_GRADE_SUBJECT_*`, `PROGRAM_CURRICULUM_*` временно отнесены к `ApplicationModule.REFERENCE_DATA`. Программа обучения — агрегат с собственной жизнью (версии, структура, учебные планы, история, публикация, архивирование), а не справочник.

**Отдельная задача:** после завершения рефакторинга выделить `ApplicationModule.ACADEMIC_STRUCTURE` (или `PROGRAM_MANAGEMENT`), если количество сущностей продолжит расти. `REFERENCE_DATA` не является окончательным решением для программ.

---

## Последствия

- У каждого workspace одна чёткая ответственность (SRP, DDD);
- Контент-менеджер не управляет академической структурой;
- Администратор платформы не видит Content Studio;
- Появление новой функции однозначно определяет её принадлежность по правилу ответственности.

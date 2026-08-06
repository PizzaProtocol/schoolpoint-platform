# Журнал этапов: Platform Administration / Content Studio split

Журнал фиксирует решения, результаты и задокументированный технический долг этапов
разделения bounded contexts (см. [ADR-009](ADR-009-bounded-contexts.md)).

---

## Этап 2.1 — ApplicationModule: классификация прав (завершён)

**Дата:** 2026-08-03

**Ответственность этапа:** только логическая классификация прав. Миграции навигации отсутствуют — они выполняются на Этапе 2.2.

### Изменения

- `ContentStudioPermissions` — удалены `PROGRAM_*`, `CURRICULUM_*`, `PROGRAM_CURRICULUM_*`, `CURRICULUM_GRADE_SUBJECT_*` (27 кодов)
- `ReferenceDataPermissions` — добавлены те же коды (временное размещение, см. техдолг в `application-modules.md`)
- `ApplicationModuleCoverageTest.resolveReturnsCorrectModules` — `PROGRAM_VIEW` теперь резолвится в `REFERENCE_DATA`
- `application-modules.md` — таблица модулей, секции маппинга и техдолга обновлены

### Верификация

- `ApplicationModuleCoverageTest` 7/7, `IdentityContractIT` 6/6, `WorkspacePermissionResolverTest` 10/10, `ProvisionableRolesCompletenessTest` 4/4 — зелёные
- Компиляция без ошибок

---

## Известный дефект: `NavigationServiceTest.emptyGroupInsideModule_isRemoved`

**Статус:** диагностирован; исправление включено в план Этапа 2.2.

| Поле | Значение |
|------|----------|
| Тест | `ru.ildar.schoolpoint.navigation.service.NavigationServiceTest#emptyGroupInsideModule_isRemoved` |
| Ожидание | `dictNode.children()` = 1 (пустая группа `ACADEMIC_PROCESS` удаляется из дерева) |
| Факт | `expected: <1> but was: <2>` (`assertEquals(1, dictNode.children().size())`, строка 398) |
| Воспроизведение на базовой версии | ✅ подтверждено |
| Связь с Этапом 2.1 | ❌ не связан |

### Доказательство преэкзистентности

Проверено через `git stash push -u` (включая untracked) для `backend/src/main/java/ru/ildar/schoolpoint/workspace` и `backend/src/test/java/ru/ildar/schoolpoint/workspace` — то есть полное удаление изменений Этапа 2.1 из рабочего дерева. Тест падает с тем же assertion-фейлом и без них.

Тест изолирован: все зависимости (`userRepository`, `moduleRepository`, `itemRepository`, `permissionService`, `visibilityPolicy`, `treePruner`) — моки; `NavigationService` не использует `ApplicationModuleResolver`, поэтому изменение Permission → Module маппинга на результат не влияет.

### Диагноз (расследовано на Этапе 2.2)

Тест-баг, не баг сервиса: мок `visibilityPolicy.filter` пропускает ВСЕ элементы
(фильтрует только по `defaultState != HIDDEN`), а assertion ожидает, что `SUBJECTS`
отфильтруется по отсутствию `SUBJECT_MANAGE`. Реальное пермишен-фильтрование
выполняет `ScreenPermissionFilter` внутри фильтр-цепочки — мок его не имитирует.
`NavigationService` сам по себе прав.

### План исправления (Этап 2.2)

- V126 (миграция navigation tree)
- исправить мок в тесте: имитировать `ScreenPermissionFilter` (возвращать только
  элементы, чьи экранные пермишены покрыты `Set.of("SCHOOL_VIEW")` — т.е. `SCHOOLS`)
- проверить `GET /api/navigation` для Administrator и Content Manager
- `NavigationByRoleIT` — бизнес-инварианты дерева по ролям

---

## Этап 2.2 — план V126 (утверждено 2026-08-03)

**Ответственность этапа:** реорганизация навигационного дерева без изменения
ApplicationModule и без изменения прав ролей.

### Решения (утверждены)

1. **Не создавать новые `navigation_module`.** Модули — уровень воркспейсов.
   Группы меню — уровень внутри модуля. `ACADEMIC_STRUCTURE` и `REFERENCE_DATA` —
   это **навигационные группы** внутри существующего ADMIN-модуля (DICTIONARIES),
   а не ApplicationModule.
2. **Группа `DICTIONARIES` НЕ деактивируется** — остаётся корневой группой-контейнером
   ADMIN-модуля, внутри неё три подгруппы: ACADEMIC_STRUCTURE, REFERENCE_DATA,
   ORGANIZATIONS. Это позволяет в будущем безболезненно выделить отдельный
   `Platform Administration` navigation module. (Legacy-обёртка с code == module code
   флэттенится `NavigationService.isLegacyGroupWrapper` — визуально модуль и есть
   контейнер DICTIONARIES.)
3. **`Programs` — единственная точка входа** в раздел программ. PROGRAM_DETAIL /
   PROGRAM_STRUCTURE / CURRICULUM_LIST — внутренние маршруты
   (`/admin/programs/:id/...`), в Sidebar и в `NavigationTarget` не попадают.
4. **Schools — не в Reference Data.** Отдельная группа **ORGANIZATIONS** (код группы,
   title «Organizations»), внутри — Schools. Отмечено: самостоятельная
   административная область, место под расширение (Departments, Teachers, Students).
5. **Разделение V126 / V127:**
   - **V126 — только реорганизация существующего дерева**: перенос элементов,
     группы, деактивация CONTENT PROGRAM_LIST, возврат TOPIC_LIST/LESSON_LIST/
     EXERCISE_LIST, перенумерация. Без новых screens, без изменений NavigationTarget.
   - **V127 — добавление нового**: screens `QUESTIONS`, `REFERENCE_SUBJECT_TYPES`,
     `REFERENCE_CLASS_LETTERS` + screen_permissions, элементы QUESTION_LIST (CONTENT),
     SUBJECT_TYPES / CLASS_LETTERS (ADMIN REFERENCE_DATA), NavigationTarget +=
     `QUESTIONS`, `REFERENCE_SUBJECT_TYPES`, `REFERENCE_CLASS_LETTERS`, i18n.
     Проверено: этих screens нет ни в БД, ни в миграциях; frontend-таргеты есть
     (QUESTION_BANK `/questions`, SUBJECT_TYPES `/reference/subject-types`,
     CLASSES `/classes`).
6. **NavigationByRoleIT — усилить отрицательными проверками** (видит/НЕ видит для
   обеих ролей), см. раздел «Тесты».

### Целевое дерево

```
ADMIN (модуль DICTIONARIES — контейнер, без новых модулей)
  DASHBOARD (модуль)                    — без изменений
  ROLE_MANAGEMENT (модуль)              — без изменений
  DICTIONARIES (модуль + корневая группа):
    ACADEMIC_STRUCTURE (подгруппа)      ← новая (V126)
      Education Systems                 ← переезд
      Programs                          ← новый элемент (screen PROGRAMS → PROGRAM_VIEW)
    REFERENCE_DATA (подгруппа)          ← новая (V126)
      Subjects                          ← переезд
      Subject Types                     ← новый (V127)
      Learning Areas                    ← переезд
      Grade Levels                      ← переезд (GRADES)
      Grade Subjects                    ← переезд
      Class Letters                     ← новый (V127)
    ORGANIZATIONS (подгруппа)           ← новая (V126)
      Schools                           ← переезд

CONTENT (модуль CONTENT_STUDIO):
  Dashboard
  Topics          ← вернуть (V126)
  Lessons         ← вернуть (V126)
  Activities      ← вернуть (V126)
  Topic Proposals
  Questions       ← новый (V127)
  Quizzes
  Scenarios
  [PROGRAM_LIST — деактивирован (V126)]

SYSTEM — без изменений
```

### Изменения V126 (реорганизация существующего)

**CONTENT (модуль CONTENT_STUDIO):**

| Элемент | Операция |
|---|---|
| PROGRAM_LIST | `enabled=false, visible=false, sort=9` |
| TOPIC_LIST | `enabled=true, visible=true, sort=2` |
| LESSON_LIST | `enabled=true, visible=true, sort=3` |
| EXERCISE_LIST | `enabled=true, visible=true, sort=4` |
| TOPIC_PROPOSAL_LIST | `sort=5` |
| QUIZ_LIST | `sort=6` |
| SCENARIO_LIST | `sort=7` |

**ADMIN (модуль DICTIONARIES, legacy-обёртка остаётся активной):**

| Элемент | Операция |
|---|---|
| Подгруппа ACADEMIC_STRUCTURE (sort 1, parent = обёртка) | новая; дети: REFERENCE_EDUCATION_SYSTEMS (sort 1, переезд), PROGRAM_LIST (sort 2, новый, screen PROGRAMS → PROGRAM_VIEW) |
| Подгруппа REFERENCE_DATA (sort 2, parent = обёртка) | новая; дети: SUBJECTS (1), LEARNING_AREAS (3), GRADES (4), REFERENCE_GRADE_SUBJECTS (5) — переезды, сорты оставляют места под V127 |
| Подгруппа ORGANIZATIONS (sort 3, parent = обёртка) | новая; дети: SCHOOLS (1, переезд) |

**i18n:** ключи для подгрупп (academicStructure, referenceData, organizations). **Bump navigation_version.**

### Изменения V127 (добавление нового)

- **Screens:** QUESTIONS (→ QUESTION_VIEW), REFERENCE_SUBJECT_TYPES (→ SUBJECT_TYPE_VIEW),
  REFERENCE_CLASS_LETTERS (→ CLASS_LETTER_VIEW) + screen_permissions
- **Элементы:** QUESTION_LIST (CONTENT, sort 6; QUIZ_LIST → 7, SCENARIO_LIST → 8),
  SUBJECT_TYPES (ADMIN REFERENCE_DATA, sort 2), CLASS_LETTERS (ADMIN REFERENCE_DATA, sort 6)
- **NavigationTarget:** += QUESTIONS, REFERENCE_SUBJECT_TYPES, REFERENCE_CLASS_LETTERS
- **i18n:** экраны и элементы; **bump navigation_version**

### Инварианты после V127

- ADMINISTRATOR видит Academic Structure + Reference Data + Organizations(Schools),
  НЕ видит Topics/Lessons/Activities/Questions/Quizzes/Scenarios ✓
- CONTENT_MANAGER видит Dashboard/Topics/Lessons/Activities/Proposals/Questions/
  Quizzes/Scenarios, НЕ видит Programs/Education Systems/Reference Data/Schools ✓
- Каждый новый screen имеет ≥1 пермишен (ScreenPermissionFilter) ✓
- Уникальность `uq_ni_code_workspace` не нарушается ✓
- `NavigationTarget` содержит только точки входа дерева ✓

### Тесты

- `NavigationServiceTest.emptyGroupInsideModule_isRemoved` — исправить мок
  (имитация ScreenPermissionFilter), см. диагноз выше
- `NavigationByRoleIT` (новый, после V126+V127):
  - Administrator **видит**: PROGRAMS, EDUCATION_SYSTEMS, SUBJECTS, SUBJECT_TYPES,
    LEARNING_AREAS, GRADES, GRADE_SUBJECTS, CLASS_LETTERS, SCHOOLS
  - Administrator **НЕ видит**: TOPICS, LESSONS, ACTIVITIES, QUESTIONS, QUIZZES,
    SCENARIOS
  - Content Manager **видит**: CONTENT_DASHBOARD, TOPICS, LESSONS, EXERCISES,
    QUESTIONS, QUIZZES, SCENARIOS, TOPIC_PROPOSALS
  - Content Manager **НЕ видит**: PROGRAMS, EDUCATION_SYSTEMS, SUBJECTS, SCHOOLS
- RBAC-связки, `ApplicationModuleCoverageTest`, `IdentityContractIT` — не затрагиваются

---

## Этап 2.2 — реализация V126 + V127 (завершено 2026-08-03)

### Изменения

**V126** (`V126__restructure_navigation_bounded_contexts.sql`) — реорганизация дерева:
- CONTENT: `PROGRAM_LIST` деактивирован (`enabled=false, visible=false, sort=9`);
  `TOPIC_LIST`/`LESSON_LIST`/`EXERCISE_LIST` возвращены (sort 2/3/4);
  `TOPIC_PROPOSAL_LIST`=5, `QUIZ_LIST`=6, `SCENARIO_LIST`=7
- ADMIN: legacy-обёртка `DICTIONARIES` осталась активной как контейнер; внутри
  три подгруппы: `ACADEMIC_STRUCTURE` (Education Systems + новый `PROGRAM_LIST`
  → screen PROGRAMS/PROGRAM_VIEW), `REFERENCE_DATA` (Subjects, Learning Areas,
  Grade Levels, Grade Subjects), `ORGANIZATIONS` (Schools)
- Фикс преэкзистентного гранта: `CURRICULUM_GRADE_SUBJECT_VIEW` выдан
  ADMINISTRATOR (V112 создал экран «для admin», но VIEW ни одна миграция не
  выдавала — элемент был невидим с V112)
- i18n: `navigation.academicStructure/referenceData/organizations`; bump версии

**V127** (`V127__add_questions_subject_types_class_letters_navigation.sql`) — новое:
- screens: `QUESTIONS`→QUESTION_VIEW, `REFERENCE_SUBJECT_TYPES`→SUBJECT_TYPE_VIEW,
  `REFERENCE_CLASS_LETTERS`→CLASS_LETTER_VIEW + screen_permissions
- элементы: `QUESTION_LIST` (CONTENT, sort 6; QUIZ_LIST→7, SCENARIO_LIST→8),
  `SUBJECT_TYPES` (sort 2), `CLASS_LETTERS` (sort 6) в REFERENCE_DATA
- i18n экранов и элементов; bump версии

**`NavigationTarget`**: += `QUESTIONS`, `REFERENCE_SUBJECT_TYPES`, `REFERENCE_CLASS_LETTERS`
(только точки входа; PROGRAM_DETAIL/PROGRAM_STRUCTURE/CURRICULUM_LIST — маршрутизация).

**`NavigationServiceTest.emptyGroupInsideModule_isRemoved`** — исправлен: мок
`visibilityPolicy.filter` теперь имитирует `ScreenPermissionFilter` (пропускает
только `SCHOOLS`). Тест 7/7 зелёный (был 1 fail).

**`NavigationByRoleIT`** (новый, 3 теста): Administrator видит PROGRAMS,
EDUCATION_SYSTEMS, SUBJECTS, SUBJECT_TYPES, LEARNING_AREAS, GRADES,
GRADE_SUBJECTS, CLASS_LETTERS, SCHOOLS и НЕ видит TOPICS/LESSONS/ACTIVITIES/
QUESTIONS/QUIZZES/SCENARIOS; Content Manager видит CONTENT_DASHBOARD/TOPICS/
LESSONS/EXERCISES/QUESTIONS/QUIZZES/SCENARIOS/TOPIC_PROPOSALS и НЕ видит
PROGRAMS/EDUCATION_SYSTEMS/SUBJECTS/SCHOOLS; обе роли получают непустое дерево
с положительным version.

### Верификация

- Полный прогон 45/45 зелёных: NavigationServiceTest 7, NavigationByRoleIT 3,
  RBAC-связки 8 (ContentManager 3, Administrator 3, SystemAdmin 2),
  ApplicationModuleCoverageTest 7, WorkspacePermissionResolverTest 10,
  ProvisionableRolesCompletenessTest 4, IdentityContractIT 6
- Тестовая БД пересоздана (`DROP SCHEMA public CASCADE`) для применения
  обновлённого V126; Flyway V1–V127 применились с нуля
- Дерево из БД сверено с целевым (27 активных элементов: 19 ADMIN, 8 CONTENT)

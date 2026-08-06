# Stage 3 — Frontend: перенос Platform Administration и разделение bounded contexts

**Дата:** 2026-08-03 (ред. 3 — после ревью 2: `ProgramTabs`/`useActiveTab` остаются в PA, ключи запросов — у владельцев, 3.1 не трогает маршруты; ред. 2 — data-слой из shared изъят, CS переведён на контекстные страницы, PA↔CS блокируется автоматически)
**Статус:** аудит завершён, план утверждён к реализации (код не написан, проект не изменён)
**Предшественники:** Step 0 (ADR, инварианты), Stage 1 (RBAC), Stage 2.1 (ApplicationModule), Stage 2.2 (Backend Navigation V126/V127), Этап 3 программы (`program-workspace-audit.md`), бизнес-контракт (`business-workflow.md`)

---

## Резюме

Фронтенд сегодня держит **весь воркспейс программ в workspace Content Studio** (`/content/programs/**`), хотя по бизнес-контракту (`business-workflow.md` §1) «Content Studio **не** предназначена для управления программами, учебными планами, предметами или классами», а по backend-модулям (V126/V127) права `PROGRAM_*`, `CURRICULUM_*`, `PROGRAM_CURRICULUM_*`, `CURRICULUM_GRADE_SUBJECT_*` закреплены за модулем **REFERENCE_DATA** (Platform Administration), тогда как `TOPIC_*`, `LESSON_*`, `ACTIVITY_*` — за **CONTENT_STUDIO**.

**Решение по архитектуре (ред. 3):**

1. **shared — только инфраструктура.** HTTP-клиент, endpoints, query-инфраструктура (**только `queryFactory` + invalidation-хелперы, ключи — у владельцев**), AcademicContext (состояние/UI), RBAC, design-system, навигация, базовые утилиты и DTO. **Никаких бизнес-хуков/API/типов фич в shared.**
2. **Platform Administration** владеет программами и учебными планами целиком — данные и UI:
   `features/platform-administration/{programs,curriculums}` → `/admin/programs/**`. **`ProgramTabs`/`useActiveTab` остаются в PA** (их потребители — только 3 страницы программы; в shared — только при втором потребителе из другого контекста).
3. **Content Studio** владеет темами, уроками, активностями целиком — данные и UI:
   `features/content-studio/{topics,lessons,activities}` → контекстные страницы `/content/topics`, `/content/lessons`; curriculumId хранится **исключительно в AcademicContext**, а не в URL.
4. **Assessment** импортирует публичные data-модули контекстов (api/hooks/types), никогда UI; контексты Assessment не импортируют.
5. **PA ↔ CS: импорты запрещены в обе стороны** и блокируются автоматически (ESLint `no-restricted-imports` + скрипт-валидатор).

---

# ЧАСТЬ A. АУДИТ

## A1. Инвентарь Programs Feature (55 файлов в `src/features/programs/` + 2 в `src/shared/curriculum/`)

```
src/features/programs/                         (55 файлов)
├── api/            (7)   programs.api · curriculums.api · topics.api · lessons.api
│                          activities.api · grades.api · subjects.api
├── components/     (5)   ProgramForm · ProgramHeader · ProgramSubjectDialog
│                          ProgramTabs · StructureWizardDialog
├── context/        (1)   ProgramRouteContext.tsx
├── hooks/          (10)  usePrograms · useCurriculums · useTopics · useLessons · useActivities
│                          useProgramGrades · useProgramStructure · useProgramSubjects
│                          useAllSubjects · useActiveTab
├── pages/          (15)  ProgramsListPage · ProgramDetailsPage · ProgramOverviewTab
│                          ProgramGradesTab · ProgramCurriculumsTab · ProgramHistoryTab
│                          ProgramSettingsTab · ProgramCurriculumDetailPage
│                          CurriculumTopicsTab · CurriculumLessonsTab · CurriculumSettingsTab
│                          ProgramSubjectDetailPage · SubjectTopicsTab · SubjectLessonsTab · SubjectSettingsTab
│   └── structure/  (3)   GradesSidebar · SubjectsPanel · SortableSubjectCard
│       ├── dialogs/ (5)  AddGradeDialog · AddSubjectDialog · CopySubjectsDialog
│       │                 DeleteGradeDialog · DeleteSubjectDialog
│       └── hooks/   (2)  useAvailableGradeLevels · useSelectedGrade
└── types/          (7)   Program · Curriculum · Topic · Lesson · Activity · Reorder · index

src/shared/curriculum/                         (2 файла — НАРУШЕНИЕ shared→features)
└── components/    (2)   CurriculumTopicsWorkspace.tsx (933 стр.) · LessonsActivitiesWorkspace.tsx (848 стр.)
```

## A2. Классификация ответственности (Platform Administration / Content Studio / Shared)

### Platform Administration — программы, учебные планы, академическая структура

| Файл | Ответственность |
|---|---|
| `api/programs.api.ts`, `api/grades.api.ts`, `api/subjects.api.ts` | HTTP программы, классов, предметов |
| `api/curriculums.api.ts` | HTTP учебных планов (listBySubject/summaries/listByProgram/CRUD/publish/reorder) |
| `hooks/usePrograms.ts`, `useProgramGrades.ts`, `useProgramStructure.ts`, `useProgramSubjects.ts`, `useAllSubjects.ts` | React Query программы и структуры |
| `hooks/useCurriculums.ts` | React Query учебных планов (реестр, CRUD, summaries, reorder) |
| `components/ProgramForm.tsx`, `ProgramHeader.tsx`, `ProgramSubjectDialog.tsx`, `StructureWizardDialog.tsx` | CRUD-UI программы; мастер (создаёт планы) |
| `components/ProgramTabs.tsx`, `hooks/useActiveTab.ts` | UI табов программы (потребители — только 3 PA-страницы: `ProgramDetailsPage`, `ProgramSubjectDetailPage`, `ProgramCurriculumDetailPage`) |
| `pages/ProgramsListPage.tsx`, `ProgramDetailsPage.tsx`, `ProgramOverviewTab.tsx`, `ProgramGradesTab.tsx`, `ProgramCurriculumsTab.tsx`, `ProgramHistoryTab.tsx`, `ProgramSettingsTab.tsx` | экраны программы |
| `pages/ProgramCurriculumDetailPage.tsx` (shell: статус/версия/CRUD плана) | lifecycle учебного плана (без контентных вкладок — они переезжают в CS) |
| `pages/structure/**` (10), `types/Program.ts`, `types/Curriculum.ts` | редактор структуры; доменные типы |

### Content Studio — темы, уроки, активности (образовательный контент)

| Файл | Ответственность |
|---|---|
| `api/topics.api.ts`, `lessons.api.ts`, `activities.api.ts` | HTTP тем, уроков, активностей |
| `hooks/useTopics.ts`, `useLessons.ts`, `useActivities.ts` | React Query контентных сущностей |
| `types/Topic.ts`, `Lesson.ts`, `Activity.ts` | доменные типы контента |
| `pages/ProgramCurriculumDetailPage.tsx` (вкладки Темы/Уроки) | воркспейс контента плана — растворяется в контекстные страницы `/content/topics`, `/content/lessons` (см. B3) |
| `pages/ProgramSubjectDetailPage.tsx`, `SubjectTopicsTab.tsx`, `SubjectLessonsTab.tsx`, `SubjectSettingsTab.tsx` | legacy-воркспейс предмета — растворяется (реестр планов покрывает) |
| `shared/curriculum/components/*` (оба) | CS-UI воркспейсов — переезжает в CS-поддомены |

### Mixed — нарушают единственную ответственность

| Файл | Проблема |
|---|---|
| `pages/ProgramCurriculumsTab.tsx` | реестр планов (PA) + навигация в CS-воркспейсы (в новой модели — ссылка «Работать с контентом», context pre-set) |
| `pages/ProgramDetailsPage.tsx` | PA-контейнер, внутри которого монтируются CS-маршруты (устраняется роут-переездом) |
| `shared/curriculum/components/*` (оба) | CS-логика в shared + 11 импортов `features/programs` — двойное нарушение |

### Shared (инфраструктура — остаётся)

| Файл | Ответственность |
|---|---|
| `types/Reorder.ts` | DTO реордера — инфраструктурный тип, переносится в PA-модуль планов (единственный потребитель — планы/темы) |

### Архитектурные замечания

1. `features/programs` — единственная фича с **двумя bounded context внутри**: 34 файла PA, 19 файлов CS, 2 Mixed.
2. `types/index.ts` не реэкспортирует `Reorder.ts` — лакуна barrel.
3. CS-хуки (`useCurriculums`, `useTopics`, `useLessons`, `useActivities`) используют **локальные ключи запросов**, PA-хуки — `shared/api/query/queryKeys`; рассинхрон кэша между табами (задокументировано в `program-workspace-audit.md` §3). При расселении: в shared остаются только `queryFactory` + invalidation-хелперы, ключи уходят владельцам (`programKeys`, `curriculumKeys`, `topicKeys`, `lessonKeys`).

## A3. Dependency Graph и нарушения направлений

```
Program pages (PA/CS UI)
        ↓
shared/curriculum/components (НАРУШЕНИЕ: лежит в shared, но это CS-UI)
        ↓
features/programs/hooks + features/programs/types
        ↓
shared/api (client · endpoints · queryKeys)
        ↓
shared/rbac · shared/design-system · shared/i18n
        ↓
assessment (useLearningHierarchy, cascadeApi, QuestionCreatePage) — через hooks/types programs
```

### Нарушения (полный перечень, `файл:строка`)

**1. shared → features (запрещённое направление):**
| Файл:строка | Импорт |
|---|---|
| `shared/curriculum/components/CurriculumTopicsWorkspace.tsx:26,30,32,33,34` | `features/programs/hooks/{useCurriculums,useTopics}`, `types/{Curriculum,Topic,Reorder}` |
| `shared/curriculum/components/LessonsActivitiesWorkspace.tsx:19,20,22-23,25-26,36,37` | `features/programs/hooks/{useCurriculums,useTopics,useLessons,useActivities}`, `types/{Lesson,Activity}` |
| `shared/context/academic/AcademicContextProvider.tsx:10` | `features/account/hooks/usePreferences` |
| `shared/context/academic/academicContextMapper.ts:2` | `features/account/types/preferences.types` |
| `shared/context/academic/AcademicContextProvider.test.tsx:14-15` | `features/account/...` (тест) |

**2. shared → app (восходящая зависимость):**
| Файл:строка | Импорт |
|---|---|
| `shared/context/academic/AcademicContextProvider.tsx:11-12` | `app/providers/{AuthProvider,NotifierProvider}` |

**3. Цикл слоёв `features/programs` ⇄ `shared/curriculum`:** 5 импортов `programs → shared/curriculum` (`SubjectTopicsTab:2`, `SubjectLessonsTab:2`, `CurriculumTopicsTab:3`, `CurriculumLessonsTab:2`, `ProgramCurriculumDetailPage:12`) против 11 обратных (п.1).

**4. feature → feature (связанность контекстов):**
| Файл:строка | Импорт |
|---|---|
| `features/content-studio/layout/AcademicContextCascade.tsx:15` | `features/reference/education-systems/hooks/useEducationSystems` |
| `features/content-studio/components/ContextRequiredEmptyState.tsx:7` | `features/content-studio/hooks/useContextGradesByProgram` + hardcode `/content/programs/:id/structure` (стр. 59) |
| `features/workspaces/ContentStudioRoutes.tsx:15-29,56-95` | **весь `features/programs` смонтирован в CS-воркспейс** |
| `features/programs/pages/ProgramsListPage.tsx:15, ProgramDetailsPage.tsx:13` | `features/reference/education-systems/...` (интра-контекст PA, допустимо) |
| `features/programs/pages/ProgramGradesTab.tsx:15`, `structure/dialogs/AddGradeDialog.tsx:3`, `structure/hooks/useAvailableGradeLevels.ts:2`, `components/StructureWizardDialog.tsx:6,9` | `features/reference/grade-levels/...` (интра-контекст PA, допустимо) |
| `features/programs/pages/ProgramHistoryTab.tsx:4` | `features/auth/permissions/PermissionGuard` |

**5. Скрытая связанность:** `features/programs/hooks/useProgramStructure.ts:17-19` инвалидирует `queryKeys.context.*` (кэш Content Studio) из PA-хука. После расселения остаётся легитимной: общий кэш через `shared/api/query/queryKeys` (структура программы влияет на контекстные списки).

**6. Мёртвый код:** `features/context/**` (6 файлов, 0 потребителей; `SchoolSelector.tsx:14` импортирует несуществующие `useSchool`/`useTenant` — не компилируется); `features/assessment/app/AssessmentNav.tsx` (0 импортеров, содержит единственную живую ссылку `CONTENT_ROUTES.programs`).

**7. Дублирование систем истории:** `shared/navigation/services/NavigationHistoryService` (localStorage, RecentSection) ≠ `shared/services/navigation/NavigationHistoryStore` (in-memory) — вне скоупа, зафиксировано.

## A4. Полная карта ссылок (файл:строка — назначение)

### 4.1 `/content/programs` (жёсткие строки, 25 использований)

| Файл:строка | Назначение |
|---|---|
| `features/programs/pages/ProgramsListPage.tsx:60,172,198` | навигация в детали после создания / по строке / по иконке |
| `features/programs/pages/ProgramDetailsPage.tsx:83,115` | редирект после удаления / «Назад к программам» |
| `features/programs/pages/ProgramSettingsTab.tsx:22` | редирект после удаления |
| `features/programs/pages/ProgramCurriculumsTab.tsx:155,174` | переход в воркспейсы предмета/плана (в новой модели — context pre-set + `/content/topics`) |
| `features/programs/pages/ProgramCurriculumDetailPage.tsx:90,100,108,118` | breadcrumbs (3) + back-button |
| `features/programs/pages/ProgramSubjectDetailPage.tsx:64,74,84` | breadcrumbs (2) + back-button |
| `features/dashboard/pages/PlatformAdminDashboardPage.tsx:21` | карточка «требуют внимания» (admin dashboard) |
| `features/dashboard/config/quick-actions.ts:55` | quick action admin dashboard |
| `features/content-studio/components/ContextRequiredEmptyState.tsx:59` | CTA выбора программы (в воркспейсе структуры) |
| `features/workspaces/educationSystemRoutes.tsx:33` | редирект `/admin/education-systems/:id/programs` → `/content/programs` |
| `features/workspaces/referenceRoutes.tsx:37,41` | редиректы `/admin/reference/{programs,classes}` → `/content/programs` |

### 4.2 `CONTENT_ROUTES.programs` (1 живое + 1 мёртвое)

| Файл:строка | Назначение |
|---|---|
| `app/router/routes.ts:194` | определение константы |
| `features/assessment/app/AssessmentNav.tsx:26` | пункт меню мёртвого файла (удаляется) |

### 4.3 `PROGRAMS` (NavigationTarget)

| Файл:строка | Назначение |
|---|---|
| `shared/navigation/config/sharedTargets.ts:24` | **определение**: `{ suffix: '', absolute: '/content/programs' }` — единственный absolute в sharedTargets |
| `shared/navigation/NavigationRouteResolver.ts:19` | резолвер возвращает `absolute` без учёта workspace |
| `shared/navigation/NavigationRouteResolver.test.ts:25-26,119-120` | тесты «resolves to /content/programs» (для admin и content) |
| `features/sidebar/services/navigation/education/augmentEducationSection.ts:31` | пункт Education-секции (иконка `auto_stories`, label `navigation.programs`) |
| `features/sidebar/services/navigation/education/augmentEducationSection.ts:82-86` | legacy-маппинг `REFERENCE_PROGRAMS → PROGRAMS` |
| `features/sidebar/services/__tests__/augmentEducationSection.test.ts:60,77,131,149,153,243-267,285,370` | ожидания структуры Education-секции |
| `shared/rbac/constants/permissionMetadata.ts:71,124`, `shared/i18n/translations/{en,ru}/categories.ts:28` | RBAC-категория PROGRAMS (вне навигации, НЕ трогать) |

### 4.4 Идентификаторы

| Символ | Файлы |
|---|---|
| `ProgramRouteProvider` / `useProgramRoute` / `useProgramRouteResolved` | опр.: `features/programs/context/ProgramRouteContext.tsx`; монтирование: `ProgramDetailsPage.tsx:17,111,183`; потребители: `ProgramOverviewTab.tsx:6,18`, `ProgramGradesTab.tsx:7,31`, `ProgramCurriculumsTab.tsx:9,26`, `ProgramSettingsTab.tsx:8,16` |
| `ProgramWorkspace` | **не существует** (идентификатор отсутствует в кодовой базе) |
| `ProgramCurriculumDetailPage` | опр. `features/programs/pages/ProgramCurriculumDetailPage.tsx`; lazy `ContentStudioRoutes.tsx:22`, маршрут `:75-83` |
| `ProgramDetailsPage` | опр. `features/programs/pages/ProgramDetailsPage.tsx`; lazy `ContentStudioRoutes.tsx:16`, маршрут `:65-95` |
| `ProgramTabs` | опр. `components/ProgramTabs.tsx`; потребители: `ProgramDetailsPage.tsx:130`, `ProgramCurriculumDetailPage.tsx:149`, `ProgramSubjectDetailPage.tsx:108` |
| `ProgramStructure` | тип `types/Program.ts:64`; использование: `api/programs.api.ts:6,74-129`, `hooks/useProgramStructure.ts:4,22,88-91` |
| `ProgramForm` | опр. `components/ProgramForm.tsx`; потребители: `ProgramsListPage.tsx:17,236`, `ProgramDetailsPage.tsx:14,135` |

### 4.5 Assessment → data-модули контекстов (замена импортов)

| Файл:строка | Сегодня | Станет |
|---|---|---|
| `assessment/api/cascadeApi.ts:3-6` | `type {Program,Curriculum,Topic,Lesson} from programs/types` | типы из `platform-administration/{programs,curriculums}/types` + `content-studio/{topics,lessons}/types` |
| `assessment/hooks/useLearningHierarchy.ts:2-5` | `usePrograms`, `useCurriculumsByProgram`, `useTopics`, `useLessons` (programs/hooks) | `platform-administration/programs/hooks`, `platform-administration/curriculums/hooks`, `content-studio/topics/hooks`, `content-studio/lessons/hooks` |
| `assessment/question-editor/pages/QuestionCreatePage.tsx:8` | `usePrograms` (programs/hooks) | `platform-administration/programs/hooks` |

**Вывод:** Assessment НЕ зависит от Program pages (только hooks/types). Направление `assessment → {PA, CS}` одностороннее и разрешено; контексты никогда не импортируют Assessment.

## A5. Маршруты

### Текущее состояние

- **`AppRouter.tsx`**: монтирует 6 workspace-роутеров лениво (`:98-103`), `AssessmentRouter` на `assessment/*` (`:109`).
- **`PlatformAdminRoutes.tsx`** (`/admin/*`): index → dashboard; `PageLayout` → users, reference, education-systems. Программ нет.
- **`ContentStudioRoutes.tsx`** (`/content/*`): `ContentStudioLayout`; dashboard; tests/scenarios/suggestions/drafts/history; **`programs` + `programs/:id` (+ general/structure/curriculums/history/settings; `curriculums/:curriculumId` + topics/lessons/settings; `subjects/:subjectId` + topics/lessons/settings)** — `:56-95`.
- **`routes.ts`**: `CONTENT_ROUTES.programs` (`:194`), `CONTENT_ROUTE_SEGMENTS.programs*` (`:209-217`); `EDUCATION_SYSTEM_ROUTE_SEGMENTS.programs` (`:293`); `REFERENCE_ROUTE_SEGMENTS.programs` (`:308`). Уцелевшие сегменты `topics/lessons/exercises` (`:222-226`) — остатки удалённых ранее stub-страниц.

### Что должно произойти

| Элемент | Действие |
|---|---|
| `/content/programs/**` (весь блок `ContentStudioRoutes.tsx:56-95`) | **исчезает** |
| `/admin/programs` + `/admin/programs/:id/{general,structure,curriculums,history,settings}` | **появляется** в `PlatformAdminRoutes` (lazy) |
| `/admin/programs/:id/curriculums/:curriculumId` | **появляется** в `PlatformAdminRoutes` — PA-shell плана: статус/версия/CRUD/настройки + ссылка «Работать с контентом» (context pre-set → `/content/topics`) |
| `/content/topics`, `/content/lessons` | **появляются** в `ContentStudioRoutes` — контекстные страницы контента (curriculumId из AcademicContext); активности — внутри `/content/lessons` |
| `CONTENT_ROUTES.programs`, `CONTENT_ROUTE_SEGMENTS.programs*` | удаляются |
| `ADMIN_ROUTES.programs`, `ADMIN_PATH_SEGMENTS.programs*`; сегменты `curriculums/:curriculumId` | добавляются |
| Редиректы reference/education-system | перенаправляются на `/admin/programs` |
| Хардкоды страниц программ | заменяются на `ADMIN_ROUTES` (единый источник) |

### Принцип стабильных URL (по решению ревью)

Content Studio работает с **контентом**, а не с учебными планами: URL контентных страниц не содержат `:curriculumId` — выбранный план (и вся иерархия program/grade/subject/curriculum) живёт **исключительно в AcademicContext**. Переключение контекста не меняет URL; реестр планов (PA) ведёт в контент через context pre-set (`useSetSavedContext` + navigate).

## A6. Навигация

### Механизм (фактический)

1. Backend отдаёт **единое** дерево `GET /api/navigation` (без параметра workspace; `navigationApi.ts:86-90`), приватность — фильтрами по правам.
2. `navigationStore.ts:50-89`: `augmentEducationSection(tree)` (`:62`) → `augmentDeveloperSection` (`:63`) → `getNavigationIndex().build(tree, workspaceId)` (`:69`).
3. `augmentEducationSection.ts` (**без workspace-фильтра**): находит модуль-«справочники» по REFERENCE-таргетам (`:71-78`) и пересобирает Education-группу из `EDUCATION_SECTIONS` (`:18-47`), **инъектируя** `PROGRAMS` даже если backend его не вернул (`:168-174`); legacy `REFERENCE_PROGRAMS → PROGRAMS` (`:86`).
4. `NavigationRouteResolver.resolveNavigationTarget` (`:10-25`): `entry.absolute` возвращается **без учёта workspace** (`:19`); поле `workspaces` **нигде не проверяется** (мёртвый конфиг).
5. Клик: `useNodeRoute` (`features/sidebar/hooks/useNodeRoute.ts:12`); поиск/избранное/недавнее: `NavigationIndexService.resolvedRoute`.

### Нарушения и что менять

| Проблема | Изменение |
|---|---|
| `PROGRAMS` — absolute `/content/programs` в shared-словаре (`sharedTargets.ts:24`) | перенести в `adminTargets.ts`: `{ suffix: '/programs', workspaces: ['admin'] }`, absolute убрать |
| `NavigationRouteResolver` не проверяет `workspaces` | включить проверку (absolute сохраняется как исключение для systemTargets) |
| `augmentEducationSection` инъектирует PROGRAMS для любого workspace | PROGRAMS остаётся в Education-секции, резолвится в `/admin/programs`; в дереве content-воркспейса Education-группа не появится (нет REFERENCE-таргетов) |
| У Content Studio нет таргетов для контентных страниц | в `contentTargets.ts` добавить `TOPICS: '/topics'`, `LESSONS: '/lessons'` (суффиксные, `workspaces: ['content']`); **проверить** наличие `TOPICS`/`LESSONS` в backend-дереве навигации (таблица navigation_item — DB-driven; при отсутствии строк sidebar пункты не появятся — добавить запись через NavigationAdminService или договориться с backend-этапом) |
| Комментарий `contentTargets.ts:10-13` («PROGRAMS live in sharedTargets») | обновить под новую модель |

**Итог:** `PROGRAMS` достижим только из admin-воркспейса → `/admin/programs`; `TOPICS`/`LESSONS` — только из content-воркспейса → контекстные страницы.

## A7. Academic Context — готовность инфраструктуры

`shared/context/academic/` (12 файлов) — **состояние и логика**: Zustand-стор (`AcademicContextStore`, `AcademicContextUIStore`), 17 хуков, `ContextRequirement` (`PROGRAM | PROGRAM_GRADE | PROGRAM_GRADE_SUBJECT`), персистенция. UI в shared отсутствует — всё UI в `features/content-studio` (`layout/AcademicContextBar|Breadcrumbs|Cascade|ContextDrawer|CurrentContextCard|NavigationGuardDialog`, `components/AcademicContextGuard|ContextRequiredEmptyState`).

### Вердикт: инфраструктура требует доработки по двум осям

| Ось | Проблема | Решение |
|---|---|---|
| Зависимости | `AcademicContextProvider.tsx:10-12` (`shared→features/account`, `shared→app`), `academicContextMapper.ts:2` | инверсия зависимостей (3.6) |
| Модель | в контексте **нет curriculumId** (4 уровня: ES→Program→Grade→Subject) | добавить 5-й уровень (3.6): типы, стор, каскад, `ContextRequirement.PROGRAM_GRADE_SUBJECT_CURRICULUM`, маппер в preferences |
| Данные каскада | `AcademicContextCascade.tsx:15 → features/reference/education-systems/...`; **backend content-context API не имеет эндпоинта curricula** (проверено: `AcademicContextController` — только programs/subjects/grades/subjectsByGrade) | **предусловие**: новый backend-эндпоинт `GET /api/content/context/programs/{programId}/subjects/{subjectId}/curriculums` (guard `CURRICULUM_VIEW`) + CS-хук `useContextCurriculums` (3.6) |

## A8. ProgramRouteContext — судьба

**Зависимости:** `useParams` + `useProgram` + `types/Program` — локально.
**Потребители:** монтируется только `ProgramDetailsPage:111,183`; `useProgramRouteResolved` — четыре PA-таба (A4.4).
**Замена:** штатный `<Outlet context={...}>` (так уже устроены curriculum/subject detail). `ProgramDetailsPage` передаёт `{ programId, program, refetch }`; табы читают типизированный `useProgramWorkspaceContext()`.
**Ответ: можно и нужно удалить** — дублирует существующий паттерн, лишняя связанность.

## A9. `shared/curriculum` — нарушает ли новую архитектуру

**Да, грубо.** CS-UI в shared + 11 импортов `features/programs` (A3.1).

| Переезжает в CS-поддомены | Остаётся в shared |
|---|---|
| `CurriculumTopicsWorkspace.tsx`: часть «Темы» (`TopicsSection`) → `features/content-studio/topics/` (страница `/content/topics`) | `shared/context/academic/**` (контекст как таковой) |
| `CurriculumTopicsWorkspace.tsx`: аккордеон планов + `CurriculumDialog` → `features/platform-administration/curriculums/` (PA-shell плана) | `shared/api/**` (только инфраструктура) |
| `LessonsActivitiesWorkspace.tsx` → `features/content-studio/lessons/` (страница `/content/lessons`) | — |

## A10. Assessment

Зависимостей от Program **pages** нет. Заменяются **3 файла × 9 импортов** data-слоя (A4.5): `usePrograms`/`useCurriculumsByProgram` из PA-модулей, `useTopics`/`useLessons` из CS-модулей, типы из соответствующих модулей. Мёртвый `AssessmentNav.tsx` удаляется. `AssessmentRouter` не затрагивается.

---

# ЧАСТЬ B. ЦЕЛЕВАЯ АРХИТЕКТУРА

## B1. Каталоги

```
src/
├── app/                                    (без изменений; только routes.ts)
├── features/
│   ├── platform-administration/            ← НОВЫЙ bounded context
│   │   ├── programs/
│   │   │   ├── api/  hooks/  types/        (data-слой программы; hooks += useActiveTab)
│   │   │   ├── pages/                      (7 + structure/ 3 + dialogs/ 5 + hooks/ 2)
│   │   │   ├── components/                 (5: ProgramForm, ProgramHeader,
│   │   │   │                                ProgramSubjectDialog, StructureWizardDialog,
│   │   │   │                                ProgramTabs — PA-UI, не shared)
│   │   │   └── context/                    (1: programOutletContext.ts)
│   │   └── curriculums/
│   │       ├── api/  hooks/  types/        (data-слой планов: listBySubject/summaries/
│   │       │                                listByProgram/CRUD/publish/reorder + Reorder)
│   │       └── pages/                      (ProgramCurriculumDetailPage — PA-shell,
│   │                                        аккордеон планов из CurriculumTopicsWorkspace)
│   ├── content-studio/
│   │   ├── topics/     api/  hooks/  types/  pages/    ← данные и UI тем (TopicsSection)
│   │   ├── lessons/    api/  hooks/  types/  pages/    ← данные и UI уроков+активностей
│   │   │                                                  (LessonsActivitiesWorkspace)
│   │   ├── activities/ api/  hooks/  types/             ← данные активностей (UI внутри lessons)
│   │   ├── dashboard/  layout/  audit/  api/  hooks/  mocks/  components/   (существующее)
│   ├── assessment/  dashboard/  reference/  ...         (существующее)
├── shared/                                  (только инфраструктура)
│   ├── api/            client/ endpoints/ dto/          ← без бизнес-хуков/типов фич
│   ├── api/query/      queryFactory + invalidation-хелперы (ключи — у владельцев)
│   ├── context/academic/                    (+ уровень curriculumId; инверсия провайдера)
│   └── rbac/  design-system/  i18n/  navigation/  ...
```

**`shared/` и `features/` больше не содержат общих бизнес-данных:** каждый bounded context владеет своими api/hooks/types; переиспользование между контекстами — только через публичные data-модули контекста-владельца с фиксированным направлением.

## B2. Правила зависимостей (инварианты)

1. `shared` **не импортирует** `features/**` и `app/**` (провайдер AcademicContext получает зависимости инъекцией).
2. `features/platform-administration` **не импортирует** `features/content-studio` и **наоборот** — блокируется ESLint `no-restricted-imports` + скрипт-валидатор (3.1, 3.8).
3. `features/assessment` импортирует **только data-модули** (`api`/`hooks`/`types`) PA и CS; ни один bounded context не импортирует Assessment; Assessment не импортирует UI-слой (`pages`/`components`) других фич.
4. Маршруты объявляются только в `app/router/routes.ts` и `features/workspaces/*Routes.tsx`.
5. Все навигационные ссылки — через константы маршрутов, не хардкоды.
6. AcademicContext — единственный канал передачи выбранной учебной иерархии в контентные страницы CS (в URL контента нет id иерархии).

## B3. Маршруты (целевые)

```
/admin/programs                          ProgramsListPage
/admin/programs/:id                      ProgramDetailsPage
   ├─ (index)                            ProgramOverviewTab
   ├─ general                            ProgramOverviewTab
   ├─ structure                          ProgramGradesTab
   ├─ curriculums                        ProgramCurriculumsTab     (реестр планов — PA)
   ├─ history                            ProgramHistoryTab
   └─ settings                           ProgramSettingsTab
/admin/programs/:id/curriculums/:curriculumId    ProgramCurriculumDetailPage (PA-shell)
   ├─ (index)                            Обзор плана (статус/версия/CRUD)
   ├─ settings                           Настройки плана
   └─ CTA «Работать с контентом»         context pre-set → /content/topics

/content/topics                          TopicsPage (CS): темы контекстного плана
/content/lessons                         LessonsPage (CS): уроки+активности, topic-селектор

(удаляются: /content/programs/**, /content/subjects/**, /content/curriculums/**)
```

Кросс-воркспейс переходы (только «вниз» по правам): реестр планов (admin) → shell плана → context pre-set → контентные страницы (content). Симметрично текущему поведению (админ и сегодня попадает в CS-воркспейс по ссылке).

## B4. Навигация (целевая)

- `PROGRAMS` → `adminTargets.ts`: `{ suffix: '/programs', workspaces: ['admin'] }` (без absolute).
- `contentTargets.ts` += `TOPICS: { suffix: '/topics', workspaces: ['content'] }`, `LESSONS: { suffix: '/lessons', workspaces: ['content'] }`.
- `NavigationRouteResolver`: проверка `workspaces`.
- `augmentEducationSection`: без изменения логики — PROGRAMS резолвится в `/admin/programs`.
- Тесты резолвера: `/content/programs` → `/admin/programs`; content-кейс → `null`.

---

# ЧАСТЬ C. ПЛАН МИГРАЦИИ

Каждый этап: **цель · изменяемые · новые · удаляемые · риски · проверки · тесты · критерии завершения**.

## 3.1 — Перенос структуры каталогов + автоматическая блокировка границ

**Цель:** расселить data-слои по контекстам-владельцам; создать каталоги PA; включить автоматическую защиту границ. **Маршруты, URL и поведение приложения НЕ меняются** — переключение маршрутов целиком в 3.2 (границы этапов не смешиваются; 3.1 — чистый архитектурный рефакторинг, легко проверяется и откатывается).

**Новые файлы:**
- `features/platform-administration/programs/{api,hooks,types}/` — 7 api + 9 hooks + типы (git mv из `features/programs`; **в shared НЕ переезжают**)
- `features/platform-administration/curriculums/{api,hooks,types}/` — `curriculums.api.ts`, `useCurriculums.ts`, `types/Curriculum.ts` + `types/Reorder.ts`
- `features/content-studio/topics/{api,hooks,types}/` — `topics.api.ts`, `useTopics.ts`, `types/Topic.ts`
- `features/content-studio/lessons/{api,hooks,types}/` — `lessons.api.ts`, `useLessons.ts`, `types/Lesson.ts`
- `features/content-studio/activities/{api,hooks,types}/` — `activities.api.ts`, `useActivities.ts`, `types/Activity.ts`
- `features/platform-administration/programs/pages/**`, `components/**`, `structure/**` — 26 UI-файлов (git mv). **`ProgramTabs.tsx` и `useActiveTab.ts` остаются в PA** (`programs/components/` и `programs/hooks/`): их потребители — только 3 страницы программы; в shared переезжают только при появлении второго потребителя из другого контекста
- `features/platform-administration/programs/context/programOutletContext.ts`
- `eslint.config.js` — `no-restricted-imports` (overrides по каталогам: запрет `platform-administration → content-studio`, `content-studio → platform-administration`, `shared → features`, `{PA,CS} → features/assessment`)
- `scripts/validate-boundaries.mjs` — directory-aware проверка (дополнительная сеть поверх ESLint)

**Изменяемые:**
- `shared/api/query/` — в shared остаются только `queryFactory` + invalidation-хелперы; ключи уходят владельцам: `programKeys`/`curriculumKeys` (PA), `topicKeys`/`lessonKeys`/`activityKeys` (CS). Общий кэш PA/CS/Assessment строится единым префиксом `['content', ...]` (общая инвалидация D8), а не одним монолитным объектом `queryKeys`
- Все страницы/компоненты `features/programs/**` — импорты на data-модули контекстов
- `ProgramDetailsPage` — замена `ProgramRouteProvider` на `<Outlet context>`; 4 таба — на `useProgramWorkspaceContext`
- `ContentStudioRoutes.tsx:15-29` — **только механика путей lazy-импортов** (`../programs/pages/*` → `../platform-administration/programs/pages/*`, без изменения структуры маршрутов и URL); ставится `// TODO(3.2)` на снятие программного блока при переезде роутов
- `assessment/api/cascadeApi.ts:3-6`, `assessment/hooks/useLearningHierarchy.ts:2-5`, `assessment/question-editor/pages/QuestionCreatePage.tsx:8` — импорты по A4.5

**Удаляемые:** `features/programs/context/ProgramRouteContext.tsx`; barrel `types/index.ts` старой фичи (после создания барелей поддоменов, включая `Reorder` — D9). Опустевшая папка `features/programs/` удаляется целиком.

**Порядок работ (внутри 3.1):** 1) каталоги + UI (git mv) → 2) `ProgramRouteContext` → outlet-context → 3) ESLint overrides → 4) `scripts/validate-boundaries.mjs` → 5) query-ключи у владельцев → 6) импорты Assessment → 7) валидация.

**Риски:** импорт-шум в 40+ файлах; консолидация query-ключей сбрасывает кэш (ожидаемо); ESLint overrides могут зацепить легитимные интра-импорты (`programs → reference` — PA↔PA, добавить исключение); типы outlet-контекста (ловится tsc); пути lazy-импортов `ContentStudioRoutes` (изменение механическое, ловится сборкой).

**Проверки:** `tsc --noEmit`; `npm run lint` (новая конфигурация зелёная); `node scripts/validate-boundaries.mjs` = 0 нарушений; `grep "features/programs" src` — только удаляемые следы; smoke всех маршрутов `/content/programs/**` в dev — URL и экраны не изменились.

**Тесты:** `AcademicContextProvider.test`; ручной smoke всех маршрутов `/content/programs/**` в dev.

**Acceptance criteria (автоматические проверки 3.1):**

```
✓ TypeScript compiles                  (tsc --noEmit)
✓ ESLint passes                        (npm run lint)
✓ validate-boundaries passes           (node scripts/validate-boundaries.mjs = 0)
✓ grep "features/programs" src = 0
✓ grep "ProgramRouteContext" src = 0
✓ grep "shared/curriculum" src = 0
✓ No runtime route changes
✓ No URL changes
✓ No navigation changes
✓ No visual regressions in Programs UI
```

**Правило коммита:** после завершения 3.1 **отдельный коммит** до перехода к 3.2:

```
refactor(frontend): separate platform administration ownership boundaries

- move Program feature into Platform Administration
- move content data ownership to Content Studio
- remove ProgramRouteContext
- add architectural boundary validation
- add eslint import restrictions
```

3.1 = чистый архитектурный рефакторинг без изменения поведения; 3.2 = изменение маршрутов и навигации — регрессии ищутся и откатываются раздельно.

**Критерии завершения:** сборка работает; маршруты/URL/поведение не изменились (0 поведенческих изменений); data-импорты идут только из модулей контекстов; `ProgramRouteContext` не существует; **PA↔CS-импорты = 0 и блокируются автоматически**; в `shared` не появилось ни одного бизнес-хука/типа/компонента.

## 3.2 — Маршруты

**Цель:** программы — в Platform Administration; контентные страницы CS — по стабильным URL с контекстом; удалить `/content/programs/**`; обновить мосты-редиректы и внешние ссылки. (CS-страницы физически ещё в `features/programs` — импорт временный, дефект закрывается этапом 3.5.)

**Изменяемые:**
- `app/router/routes.ts` — `ADMIN_ROUTES.programs`; `ADMIN_PATH_SEGMENTS.{programs,programGeneral,programStructure,programCurriculums,programHistory,programSettings,curriculumDetail}`; удалить `CONTENT_ROUTES.programs`, `CONTENT_ROUTE_SEGMENTS.programs*`; добавить CS-сегменты `topics`, `lessons`; обновить `EDUCATION_SYSTEM_ROUTE_SEGMENTS.programs`, `REFERENCE_ROUTE_SEGMENTS.programs`
- `features/workspaces/PlatformAdminRoutes.tsx` — lazy + блок `/admin/programs/**` (в `PageLayout`)
- `features/workspaces/ContentStudioRoutes.tsx` — снять `TODO(3.1)`, удалить программный блок `:15-29,56-95`: заменить `/content/programs/**` на `/content/topics`, `/content/lessons` (под `AcademicContextGuard requires={ContextRequirement.PROGRAM_GRADE_SUBJECT_CURRICULUM}`)
- `features/workspaces/referenceRoutes.tsx:36-42`, `educationSystemRoutes.tsx:31-34` — редиректы на `ADMIN_ROUTES.programs`
- `features/dashboard/config/quick-actions.ts:55`, `features/dashboard/pages/PlatformAdminDashboardPage.tsx:21` — `/admin/programs`
- `features/content-studio/components/ContextRequiredEmptyState.tsx:59` — `/admin/programs/:id/structure`
- Страницы `features/programs/**` — хардкоды (A4.1) на `ADMIN_ROUTES`/`CONTENT_ROUTES`

**Новые:** нет. **Удаляемые:** нет.

**Риски:** мёртвые ссылки в течение коммита (делать атомарно); контентные страницы без выбранного контекста → guard + `ContextRequiredEmptyState` (новый requirement — валидная UX-ветка); проверка доступности `/admin/programs/:id/curriculums/:curriculumId` для ролей без `TOPIC_*` прав (shell PA не требует контентных прав).

**Проверки:** `grep -rn "content/programs" src` = 0 (кроме следов 3.7); ручной проход: список→детали→вкладки→shell плана→CTA→`/content/topics` с пресет-контекстом; старые URL = 404/редирект.

**Тесты:** обновить `NavigationRouteResolver.test.ts:25-26,119-120`; smoke-рендер `PlatformAdminRoutes` на `/admin/programs`.

**Критерии завершения:** 25 ссылок A4.1 обновлены; `/content/programs` не существует; редиректы ведут в `/admin/programs`; контентные страницы требуют контекст с curriculum.

## 3.3 — Навигация

**Цель:** PROGRAMS — admin-таргет; TOPICS/LESSONS — content-таргеты; резолвер проверяет workspace; тесты синхронизированы.

**Изменяемые:**
- `shared/navigation/config/sharedTargets.ts:24` — удалить `PROGRAMS`
- `shared/navigation/config/adminTargets.ts` — `PROGRAMS: { suffix: '/programs', workspaces: ['admin'] }`
- `shared/navigation/config/contentTargets.ts` — `TOPICS`, `LESSONS`; обновить комментарий
- `shared/navigation/NavigationRouteResolver.ts:16-23` — проверка `entry.workspaces` (absolute — исключение для systemTargets)
- `shared/navigation/NavigationRouteResolver.test.ts` — `/admin/programs`; кейсы «content → null», «admin → /admin/programs»

**Новые:** нет. **Удаляемые:** нет.

**Риски:** недокументированные потребители shared-таргетов (проверить `QUIZZES`/`QUESTION_BANK`/`EXAMS` — суффиксные, поведение не меняется); **backend-дерево может не содержать строк `TOPICS`/`LESSONS`** (DB-driven navigation_item) — пункты sidebar не появятся, пока запись не добавлена (согласовать с backend-этапом либо добавить через `NavigationAdminService`).

**Проверки:** `grep -rn "absolute.*content/programs" src` = 0; sidebar admin (Education → Программы → `/admin/programs`); sidebar content (пункты Темы/Уроки); поиск/избранное/недавнее.

**Тесты:** `NavigationRouteResolver.test`, `augmentEducationSection.test` (структура Education-группы не меняется — прогнать), `NavigationIndexService.test`.

**Критерии завершения:** `resolveNavigationTarget(PROGRAMS, 'admin') = /admin/programs`; `(PROGRAMS, 'content') = null`; `(TOPICS, 'content') = /content/topics`; поле `workspaces` не мёртвое; недостижимых targets нет.

## 3.4 — Program pages (Platform Administration)

**Цель:** завершить PA-контекст: guards, бэк-навигация, реестр планов — мост в контент через context pre-set.

**Изменяемые:**
- `features/platform-administration/programs/pages/ProgramCurriculumsTab.tsx:155,174` — переходы заменяются на: `useSetSavedContext({programId, gradeId, subjectId, curriculumId})` + `navigate(ROUTES.content + '/topics')` через константы
- `ProgramDetailsPage` — бэк-кнопка/breadcrumbs через `ADMIN_ROUTES.programs`
- `shared/api/query/queryKeys.ts` — инвалидация `queryKeys.context.*` из `useProgramStructure` остаётся легитимной (общий кэш), фиксируется тестом
- `ProgramHistoryTab.tsx:4` — импорт `features/auth/permissions` (интра-PA, допустимо; при желании унифицировать с `shared/rbac`)
- `PlatformAdminRoutes.tsx` — `GuardedRoute` по `PROGRAM_VIEW` на индексе `/admin/programs`

**Новые:** тест на бэк-навигацию реестра; тест context pre-set (вызывается `useSetSavedContext` с корректной иерархией). **Удаляемые:** нет.

**Риски:** смена guard-модели скрывает страницу для ролей без `PROGRAM_VIEW` (целевое поведение, сверять с матрицей прав); pre-set контекста требует, чтобы уровни program/grade/subject/curriculum были в одном запросе данных (реестр уже держит `ProgramGradeSubject` и `CurriculumSummary` — поля `programId`, `gradeLevelId`, `subjectId` есть в типах).

**Проверки:** ручной проход ролями ADMINISTRATOR (полный CRUD) и CONTENT_MANAGER (доступа к `/admin/programs` нет).

**Тесты:** component-тест `ProgramCurriculumsTab`; тест pre-set-перехода.

**Критерии завершения:** PA-страницы не содержат упоминаний Content Studio (`grep -i "content-studio" features/platform-administration` = 0); реестр ведёт в контент только через context pre-set; RBAC подтверждён.

## 3.5 — Content Studio (контекстные страницы контента)

**Цель:** перенести контентные страницы и `shared/curriculum` в CS-поддомены; собрать страницы `/content/topics`, `/content/lessons` на контексте; удалить `features/programs` и `shared/curriculum`.

**Новые файлы:**
- `features/content-studio/topics/pages/TopicsPage.tsx` — темы контекстного плана (из `TopicsSection`; `useTopics(curriculumId)` — curriculumId из `useAcademicContext`)
- `features/content-studio/lessons/pages/LessonsPage.tsx` — уроки+активности (из `LessonsActivitiesWorkspace`; topic-селектор из списка тем контекста, без селектора планов)
- `features/platform-administration/curriculums/pages/CurriculumShellPage.tsx` — PA-shell плана (статус/версия/`CurriculumDialog`/publish/archive/settings + CTA «Работать с контентом»)
- аккордеон планов (из `CurriculumTopicsWorkspace`) — встраивается в реестр `ProgramCurriculumsTab` (PA) или остаётся частью shell — решение в коммите, критерий: только PA-действия

**Изменяемые:**
- `features/content-studio/curriculum`-остатки не создаются: файлы разъезжаются сразу в поддомены
- Страницы воркспейсов (`ProgramCurriculumDetailPage` вкладки, `Curriculum*Tab`, `ProgramSubjectDetailPage`, `Subject*Tab`) — разбираются: контентные части → CS-страницы, PA-части → shell/реестр
- `ContentStudioRoutes.tsx` — lazy-импорты на новые пути (закрытие временного состояния 3.2)
- Breadcrumbs контентных страниц — иерархия из AcademicContext (id+name), ссылка «Программа» → `/admin/programs/{programId}`

**Удаляемые:**
- `features/programs/**` целиком (остаток после 3.1–3.4)
- `shared/curriculum/**` целиком
- `pages/ProgramSubjectDetailPage.tsx` + `Subject*Tab.tsx` — legacy-воркспейс предмета (функции покрыты реестром планов и контентными страницами)

**Риски:** UX-смена для контент-менеджера (вместо «открыть программу → план → вкладки» — «выбрать контекст → контентные страницы»; соответствует business-workflow и стабильным URL); потеря быстрого доступа к контентным вкладкам из shell (CTA компенсирует); «смешанные» действия в `CurriculumTopicsWorkspace` (CRUD плана внутри контентной страницы) — разводятся по PA/CS при разделении файла.

**Проверки:** `grep -rn "features/programs" src` = 0; `grep -rn "shared/curriculum" src` = 0; путь «Программа → План → CTA → /content/topics → /content/lessons» от лица админа и контент-менеджера; переключение контекста не меняет URL и обновляет списки.

**Тесты:** component-тесты TopicsPage/LessonsPage (пустые состояния: нет контекста/нет плана); e2e-смоук `academic-context.spec.ts`.

**Критерии завершения:** `features/programs` и `shared/curriculum` не существуют; контентные страницы работают только от контекста; lazy-загрузка сохранена (каждый поддомен — свой чанк); URL стабильны при смене контекста.

## 3.6 — Academic Context (5-й уровень + инверсия зависимостей)

**Цель:** curriculumId в контексте; провайдер без `shared→features/app`; каскад самодостаточен; удаление legacy `features/context`.

**Предусловие (backend):** эндпоинт `GET /api/content/context/programs/{programId}/subjects/{subjectId}/curriculums` (guard `CURRICULUM_VIEW`) — проверить отсутствие в `AcademicContextController` (подтверждено аудитом) и запланировать с backend-этапом.

**Новые файлы:**
- `features/content-studio/hooks/useContextCurriculums.ts` + запись в `api/contextPrograms.api.ts` (или `features/content-studio/curriculums-context/api/`) — список планов предмета для каскада
- адаптер провайдера в `app/providers/AppProviders.tsx` (persistence/notifier injection)

**Изменяемые:**
- `shared/context/academic/academic-context.types.ts`, `normalizeAcademicContext.ts`, `AcademicContextStore.ts` (cascade-очистка curriculum), `useAcademicContext.ts` — уровень curriculum (id+name)
- `shared/context/academic/AcademicContextProvider.tsx:10-12` — DI: props-адаптеры (load/save/notify) вместо импортов `features/account`/`app`
- `shared/context/academic/academicContextMapper.ts:2` — маппинг через инъектируемый конвертер; `features/account/types/preferences.types` — поля curriculum (обратная совместимость: старые контексты без curriculum нормализуются в null)
- `features/content-studio/layout/AcademicContextCascade.tsx:15` — education-systems lookup: перенести сервис в `shared/api/services/education-systems` (или хук каскада принимает источник данных prop'ом)
- `features/content-studio/layout/AcademicContextBreadcrumbs.tsx`, `CurrentContextCard.tsx` — уровень curriculum
- `features/content-studio/components/AcademicContextGuard.tsx` — `ContextRequirement.PROGRAM_GRADE_SUBJECT_CURRICULUM`
- `AcademicContextProvider.test.tsx` — адаптеры-моки

**Удаляемые:** `features/context/**` (6 файлов, мёртвый legacy, A3.6).

**Риски:** миграция сохранённых контекстов (localStorage + preferences) — nullable-нормализация; cascade-очистка при смене subject сбрасывает curriculum (каскадный reset уже реализован в сторе — расширить); 5 уровней в каскаде — переполнение UI (проверить макеты drawer/bar).

**Проверки:** `grep -rn "features/account\|app/providers" shared/context/academic` = 0; e2e `academic-context.spec.ts` зелёный; выбор ES→Program→Grade→Subject→Curriculum в drawer и bar.

**Тесты:** `AcademicContextProvider.test` на адаптерах; normalize-кейсы (отсутствующий curriculum); e2e-спека контекста.

**Критерии завершения:** контекст содержит curriculumId и корректно каскадируется; shared-контекст не импортирует features/app; `features/context` удалён.

## 3.7 — Cleanup

**Цель:** убрать мёртвые артефакты и устаревшие контракты.

**Удаляемые:**
- `features/assessment/app/AssessmentNav.tsx` (мёртвый; последняя ссылка `CONTENT_ROUTES.programs`)
- `CONTENT_ROUTE_SEGMENTS.programs*` и `CONTENT_ROUTES.programs` (если остались после 3.2)
- Устаревшие i18n-ключи (сверка `programs.*` и `education.programs.*`)
- Комментарии-«кадастры»: `contentTargets.ts:10-13`, `sharedTargets.ts` header, `augmentEducationSection.ts:82-83`
- Остаточные упоминания `/content/programs` в комментариях/доках кода

**Проверки:** `grep -rn "content/programs\|CONTENT_ROUTES.programs\|ProgramRouteContext\|shared/curriculum\|features/programs" src` = 0; `npm run build` (prod) без неиспользуемых чанков; `dist` не содержит программных чанков в content-бандле.

**Тесты:** полный прогон unit-тестов.

**Критерии завершения:** ни одного из 6 запрещённых артефактов (ЧАСТЬ D) в кодовой базе.

## 3.8 — Architecture Validation

**Цель:** автоматизированная и ручная верификация инвариантов.

**Новые файлы:**
- `eslint.config.js` — финальная конфигурация `no-restricted-imports` (правило активно с 3.1; здесь — аудит полноты overrides)
- `scripts/validate-boundaries.mjs` — grep-детектор: shared→features, PA↔CS, {PA,CS}→assessment, assessment→UI-слой, хардкоды `/content/programs`
- `scripts/validate-targets.mjs` — сверка `NavigationTarget` с использованием в `src` (нет недостижимых/неизвестных)

**Изменяемые:** `package.json` (scripts `validate:boundaries`, `validate:targets`), CI-плейбук.

**Проверки (ручные):**
1. `npm run typecheck && npm run lint && npm run test && npm run build`
2. `npm run validate:boundaries && npm run validate:targets` — 0 нарушений
3. Lazy-loading: dev-tools Network — `/admin/programs` не тянет чанки CS-поддоменов и наоборот
4. Пути: администратор (полный цикл программы, shell плана) и контент-менеджер (контекст → /content/topics → /content/lessons)
5. Прямой ввод старых URL (`/content/programs`, `/content/programs/1`, `/admin/reference/programs`) → 404/редирект
6. E2E: `playwright test` (academic-context.spec)

**Критерии завершения:** инварианты B2 выполняются автоматически (ESLint + скрипты); чек-лист ЧАСТИ D закрыт; регрессий по workspace не обнаружено.

---

# ЧАСТЬ D. ОБЯЗАТЕЛЬНЫЕ ПРОВЕРКИ (итоговый чек-лист)

| # | Проверка | Статус на сегодня | Целевое состояние |
|---|---|---|---|
| 1 | Нет скрытых зависимостей PA ↔ CS | ❌ `ContentStudioRoutes:56-95` монтирует программы в CS; `ProgramCurriculumsTab` — Mixed | Полная изоляция; связь только через context pre-set и данные контекстов |
| 2 | Нет `features/platform-administration → features/content-studio` и наоборот | ❌ (папки PA ещё нет) | 0 импортов; **блокируется ESLint + validate-boundaries** |
| 3 | Нет `shared → features` | ❌ 2 файла `shared/curriculum` (11 импортов) + `AcademicContextProvider:10` + `academicContextMapper:2` | 0 (3.1, 3.5, 3.6); shared = только инфраструктура |
| 4 | Нет бизнес-слоя в shared | ⚠️ `shared/curriculum` содержит CS-бизнес-логику | shared не содержит api/hooks/types фич и компонентов фич; `ProgramTabs`/`useActiveTab` — в PA (3.1, 3.5) |
| 5 | Lazy-loading не нарушен | ⚠️ программы ленивы в CS-роутах | Программы/поддомены ленивы в своих workspace (3.2, 3.5) |
| 6 | Barrel exports актуальны | ❌ `types/index.ts` не реэкспортирует `Reorder` | Барели поддоменов полные (3.1) |
| 7 | Нет мёртвых маршрутов | ❌ `/admin/reference/{programs,classes}`, `/admin/education-systems/:id/programs` → `/content/programs` | 0 редиректов в несуществующие маршруты (3.2) |
| 8 | Нет недостижимых NavigationTarget | ⚠️ `PROGRAMS` absolute — достижим из любого workspace | `PROGRAMS` только admin; `TOPICS`/`LESSONS` только content (3.3) |
| 9 | Нет ссылок на `/content/programs` | ❌ 25 ссылок (A4.1) | 0 (3.2, 3.7) |
| 10 | Нет `ProgramRouteContext` | ❌ 1 файл + 5 потребителей | Удалён, заменён outlet-context (3.1) |
| 11 | Нет `CONTENT_ROUTES.programs` | ❌ `routes.ts:194` + мёртвый `AssessmentNav.tsx:26` | Удалены (3.2, 3.7) |
| 12 | URL контента не содержат id учебной иерархии | ❌ сегодня контент внутри `/content/programs/:id/...` | `/content/topics`, `/content/lessons`; иерархия — в AcademicContext (3.2, 3.5) |
| 13 | Assessment импортирует только data-модули | ⚠️ 9 импортов hooks/types из programs | data-модули PA/CS, без UI (3.1) |

---

## Приложение. Сводка дефектов к исправлению

1. **D1** shared→features: `shared/curriculum/components/*` (11 импортов) → 3.5
2. **D2** shared→features/app: `AcademicContextProvider`, `academicContextMapper` → 3.6
3. **D3** Цикл `features/programs` ⇄ `shared/curriculum` → 3.1 + 3.5
4. **D4** Смонтированный в CS-воркспейс программный роут-дерево → 3.2
5. **D5** Cross-workspace absolute `PROGRAMS` + мёртвое поле `workspaces` → 3.3
6. **D6** 25 хардкодов `/content/programs` (страницы программ, dashboard, ContextRequiredEmptyState, redirects) → 3.2
7. **D7** `ProgramRouteContext` (дубль outlet-context) → 3.1
8. **D8** Скрытая связанность: `useProgramStructure → queryKeys.context.*` → 3.4 (зафиксировать как общий кэш)
9. **D9** Лакуна barrel `types/index.ts` (Reorder) → 3.1
10. **D10** Дубли query-ключей CS/PA хуков → 3.1
11. **D11** Мёртвые: `features/context/**`, `AssessmentNav.tsx`, устаревшие комментарии/редиректы → 3.6/3.7
12. **D12** Assessment → `features/programs` (9 импортов data-слоя) → 3.1
13. **D13** Нет эндпоинта curricula в content-context API (backend) → 3.6 (предусловие)
14. **D14** Нет данных `TOPICS`/`LESSONS` в backend-дереве навигации (DB) → 3.3 (проверка)

---

## Приложение Б. Открытые точки (решения по умолчанию)

| # | Вопрос | Решение по умолчанию в плане |
|---|---|---|
| Б1 | Судьба `ProgramSubjectDetailPage`/`Subject*Tab` | расформировать: реестр планов + PA-shell покрывают; контент — CS-страницы (3.5) |
| Б2 | Отдельная страница `/content/activities` | нет: активности внутри `/content/lessons` (текущий UX сохраняется) |
| Б3 | PA-shell плана (`/admin/programs/:id/curriculums/:curriculumId`) | оставить (lifecycle плана — PA-функция по правам `CURRICULUM_*`); без контентных вкладок |
| Б4 | Аккордеон планов из `CurriculumTopicsWorkspace` | встраивается в реестр планов (PA) либо остаётся в shell — фиксируется в коммите 3.5 по критерию «только PA-действия» |
| Б5 | Правило переезда UI/хуков в shared (`ProgramTabs`/`useActiveTab`) | только при появлении второго потребителя из другого bounded context; до этого — в контексте-владельце (3.1) |

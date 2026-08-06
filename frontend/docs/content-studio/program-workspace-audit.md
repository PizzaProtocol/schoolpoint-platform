# Аудит рабочего пространства Program (frontend)

Дата: 2026-08-02
Ветка: Этапы 1–2 миграции образовательного модуля завершены (UI очищен от legacy, инфраструктура консолидирована). Документ фиксирует целевую архитектуру перед Этапом 3 и карту переиспользования для Этапов 3–4.

## 1. Целевая схема (после Этапа 4)

```
ProgramDetails (/content/programs/:id)
 ├─ general    — Основная информация (ProgramOverviewTab)
 ├─ structure  — Структура программы (ProgramGradesTab: классы, предметы, мастер, порядок)
 ├─ curriculums — Учебные планы (ProgramCurriculumsTab)
 ├─ history    — История (продуманная заглушка)
 └─ settings   — Настройки (ProgramSettingsTab)

ProgramSubjectDetail (/content/programs/:id/subjects/:subjectId)
  ├─ topics    — CRUD учебных планов + тем (SubjectTopicsTab)
  ├─ lessons   — Уроки и активности (SubjectLessonsTab)
  └─ settings  — Настройки предмета (SubjectSettingsTab)
```

Это единственная точка управления образовательными сущностями. Никакие другие экраны программы / планов / тем / уроков не нужны.

## 2. Инвентаризация `src/features/programs/**` (37 файлов)

### API (`src/features/programs/api`)
- `programs.api.ts` — CRUD + publish/archive/restore программ
- `curriculums.api.ts` — CRUD планов по subject, publish/archive/restore
- `topics.api.ts` — CRUD тем по curriculum
- `lessons.api.ts` — CRUD уроков по topic
- `activities.api.ts` — CRUD активностей по lesson
- `grades.api.ts` — useProgramGrades (classGradeLevelService)
- `subjects.api.ts` — предметы программы

### Хуки (`src/features/programs/hooks`)
- `usePrograms`, `useProgramGrades`, `useProgramSubjects`
- `useCurriculums` (+create/update/delete/publish/archive/restore) — ключ `['program-grade-subjects', subjectId, 'curriculums']`
- `useTopics` (+CRUD) — ключ `['curriculums', curriculumId, 'topics']`
- `useLessons` (+CRUD) — ключ `['topics', topicId, 'lessons']`
- `useActivities` (+CRUD) — ключ `['lessons', lessonId, 'activities']`

### Страницы / компоненты (`src/features/programs/pages`)
- `ProgramsListPage` — список программ
- `ProgramDetailsPage` — контейнер вкладок (TABS general/structure/curriculums/history/settings)
- `ProgramOverviewTab`, `ProgramGradesTab`, `ProgramSubjectsTab`, `ProgramHistoryTab`, `ProgramSettingsTab`
- `ProgramSubjectDetailPage` — контейнер вкладок (topics/lessons/settings)
- `SubjectTopicsTab`, `SubjectLessonsTab`, `SubjectSettingsTab`

### Контекст / типы
- `context/ProgramRouteContext.tsx` — `useProgramRouteResolved`
- `types/Program.ts`, `Curriculum.ts`, `Topic.ts`, `Lesson.ts`, `Activity.ts`

## 3. Карта переиспользования (Этапы 3–4)

| Источник (родной) | Дубль / потребитель | Решение |
|---|---|---|
| `programs/hooks/useTopics.ts` | `assessment/hooks/useTopics.ts` — точный дубль (та же сигнатура `(curriculumId: number \| null)`, тот же `topicsApi` и queryKey) | Этап 4: убрать дубль, assessment переносит на hooks программ |
| `programs/hooks/useLessons.ts` | `assessment/hooks/useLessons.ts` — точный дубль (та же сигнатура `(topicId)`, тот же `lessonsApi` и queryKey) | Этап 4: убрать дубль |
| `programs/hooks/useCurriculums.ts` (listBySubject) | `assessment/hooks/useCurricula.ts` — `curriculumsApi.listByProgram(programId)`, queryKey `['programs', programId]` | НЕ дубль (разные эндпоинты: plan по предмету vs по программе). Оставить оба; assessment-хук переименовать в `useCurriculaByProgram` для ясности |
| `programs/pages/SubjectTopicsTab.tsx` (CRUD планов+тем) | — кандидат на выделение повторяемых блоков (аккордеон планы→темы) | Этап 3: NA, переиспользуется сам |
| `features/programs/api/*` | `assessment-api` каскад использует queryKeys совпадающие | Этап 3: сконсолидировать queryKeys — общий кэш между табами |

## 4. К удалению после Этапа 4

Все следующие сущности являются устаревшими дублями современной иерархии и подлежат удалению.

### Страницы (папки `features/topics`, `features/lessons`, `features/activities`)
- `TopicsListPage`, `TopicDetailPage`, `LessonsListPage`, `LessonDetailPage`, `ActivitiesListPage` — ✅ удалены (Этап 4, Коммит 0)
- `features/lessons`, `features/resources/{topics,lessons}` — связанный мёртвый код

### Маршруты
В `CONTENT_ROUTE_SEGMENTS.topics`, `.lessons`, `.activities`, учебные маршруты `/content/topics/**`, `/content/lessons/**`, `/content/activities/**`, в `ContentStudioRoutes.tsx` — lazy-импорты и маршруты этих страниц + контекстовый guard — ✅ удалены (Этап 4, Коммит 0). Сохранены: `programSubjectTopics`/`programSubjectLessons` (SubjectDetail), `contentTargets.ts` (независимый навигационный словарь), `dashboard.mock.ts` (мок-данные), аудит `resourceNavigation.ts` (Этап 3.1).

### Остальное
- `assessment/hooks/useTopics.ts`, `assessment/hooks/useLessons.ts` (дубли) — ✅ удалены (Этап 4, Коммит 1); `useLearningHierarchy` переключён на `programs/hooks/useTopics|useLessons` (queryKey идентичны → общий кэш; нюанс: assessment-версии имели `staleTime: LOOKUP_STALE_TIME`, у программных его нет).
- `assessment/hooks/useCurricula.ts` — ✅ переживает как `assessment/hooks/useCurriculumsByProgram.ts` (`listByProgram` по programId — семантика отлична от `programs/hooks/useCurriculums`, который `listBySubject`).
- Legacy i18n-ключи под удалённые экраны (проверить в `src/features/i18n/locales/ru.json`), которые ссылаются на темы/активности как самостоятельные экраны.

## 5. Границы Этапов

### Этап 3 — Program Workspace (без смены навигации, без аудита)

Принцип: пользовательский UX не меняется; компоненты готовятся к переиспользованию. `ProgramDetailsPage` становится единственным рабочим пространством программы; из `SubjectTopicsTab`/`SubjectLessonsTab` извлекаются переиспользуемые CRUD-компоненты без изменения поведения.

| # | Коммит | Содержание | Статус |
|---|---|---|---|
| 0 | `chore(programs): prepare workspace refactoring` | карта компонентов, инвентаризация контейнеров, кандидаты для `shared/curriculum/components`; устранение ЛОКАЛЬНЫХ дублей (обработчики вкладок, мёртвый код) без изменения публичного API; TODO-разметка под следующие коммиты | ✅ `5f5c6b7` |
| 1 | `refactor(programs): consolidate ProgramDetails workspace` | единый источник данных, консолидация вкладок, устранение дублей между ProgramDetails и SubjectDetail | ✅ `ca5bdf1` |
| 2 | `refactor(curriculum): extract reusable curriculum components` | вынос CRUD-компонентов из `SubjectTopicsTab`/`SubjectLessonsTab` в `shared/curriculum/components/` без изменения поведения | ✅ `8fc790d` |

Запрещено в Этапе 3: изменение маршрутов, React Query, UX, бизнес-логики.

**Коммиты 3 и 4 отменены (не «отложены»).** После Коммита 2 архитектурная цель Этапа 3 достигнута: общие workspace-компонент есть, контейнеры тонкие, дубли устранены. Планировавшийся Коммит 3 (интеграция workspace в ProgramDetails) оказался рефакторингом ради рефакторинга: минимальная ценность (удаление двух тонких обёрток), риск регрессий в дереве роутов, а «вкладка Учебные планы» по своим критериям — уже смена UX и переносится в Этап 4. Дальнейшее улучшение требует не ещё одного слоя рефакторинга, а следующего пользовательского сценария.

### Этап 3 — завершён (после верификации)

### Этап 3.1 — Audit Integration (отдельно)

Подключение реальной истории/аудита (вместо заглушки `ProgramHistoryTab`). Не смешивается с программой: это самостоятельная интеграционная задача, зависящая от Audit Module. Образовательной модели и Этапа 3 не касается; выполняется после (или вне) Этапа 3.

### Этап 4 — смена UX и деструктивная чистка

Настоящая смена пользовательской навигации:

```
Program → Учебные планы → создать план → открыть план → Темы → Уроки → Активности
```

Достигнутое (коммиты 2–3): вкладка «Учебные планы» стала главным элементом `ProgramDetailsPage` (заменила вкладку «Предметы классов», `ProgramSubjectsTab` удалён). Реестр планов (`ProgramCurriculumsTab`) группирует планы программы по классам → предметам; открытие плана ведёт в воркспейс `ProgramCurriculumDetailPage` (роут `/curriculums/:curriculumId`) с вкладками Темы / Уроки / Настройки. Вкладка «Темы» переиспользует вынесенный `TopicsSection`, «Уроки» — `LessonsActivitiesWorkspace` с фокусом на план (`initialCurriculumId`).

- Осталось: репрофайл концепции `ProgramSubjectDetailPage`/`SubjectTopicsTab` (остались как legacy-воркспейс предмета, доступен по `/subjects/:subjectId`).

| # | Коммит | Содержание | Статус |
|---|---|---|---|
| 0 | `refactor(frontend): drop legacy topic/lesson/activity routes` | удалить `features/{topics,lessons,activities}` stub-страницы, их lazy-импорты маршруты в `ContentStudioRoutes.tsx`, `CONTENT_ROUTE_SEGMENTS.{topics,lessons,activities}` | ✅ `4a4f93d` |
| 1 | `refactor(assessment): dedupe curriculum/topic/lesson hooks` | дубли `assessment/useTopics`/`useLessons` убраны, `useCurricula` → `useCurriculumsByProgram` (единый источник в `programs/hooks`) | ✅ `b1b63bf` |
| 2–3 | `feat(programs): curriculum plans workspace` | вкладка «Учебные планы» на ProgramDetails, реестр планов по классам/предметам, воркспейс плана (Темы/Уроки/Настройки), удаление `ProgramSubjectsTab` | текущий |
| 4 | верификация | — | |

## 6. Инвентаризация контейнеров (для Коммитов 0–1)

### `ProgramDetailsPage`
- Загрузка программы: `useProgram(id)`, educationSystems, CRUD-мутации (update/publish/archive/restore/delete).
- Шапка: `PageHeader`, status `Chip` (маппинг `STATUS_COLORS`), actions с `PermissionGuard`.
- Вкладки: локальный `TABS`, `activeTabId` (useMemo+endsWith), `handleTabChange` (`navigate(newValue, {relative: 'path'})`), `Tabs` sx-стайл.
- `ProgramRouteProvider`, `<Outlet/>`, `ProgramForm`, 4 `ConfirmDialog`.

### `ProgramSubjectDetailPage`
- Загрузка subject через `useProgramSubjects(programId)` + `find`.
- Breadcrumbs, back-button, title + chips (gradeLevel, gradeLevelName).
- Вкладки: локальный `TABS` (topics/lessons/settings), тот же паттерн `activeTabId`/`handleTabChange`.
- `<Outlet context={{ programId, subjectId, subject }} />`.

### Локальные дубли (кандидат на удаление в Коммите 0)
- Одинаковые `activeTabId` (useMemo+endsWith) и `handleTabChange` — 3 копии (ProgramDetails, ProgramSubjectDetail, `account/SettingsLayout`). Выделяется в общий хук внутри features/programs.
- `STATUS_COLORS` объявлен в `ProgramDetailsPage` (+ `ProgramsListPage`), в `ProgramSubjectDetail` — мёртвый (не используется).

### Кандидаты для `shared/curriculum/components` (Коммит 2)
- из `SubjectTopicsTab`: аккордеон «учебный план → темы», диалог темы/плана, панель комментария плана.
- из `SubjectLessonsTab`: селектор plan→тема (chips), ряд урока (`LessonRow` с раскрытием активностей), диалоги создания урока/активности.
- Публичный API компонентов не меняется в Коммите 0.

## 6. Факты для миграции

- Коды прав `CURRICULUM_*`, `PROGRAM_CURRICULUM_*` — валидны в backend `PermissionCode.java`; не удалять.
- Бэкенд не читает `X-Education-System` (удалён в Этапе 2). Фильтр по `educationSystemId` в программах сохранён как бизнес-фича.
- `by-education-system` для программ существует в `ProgramController.java` и зарегистрирован в реестре endpoints.
- 3 сгенерированных файла `auditCategoryLabels.ts`/`resourceTypeLabels.ts` — НЕ оба коммита (untracked), как и `audit_phase0.sql`.

Следующие артефакты не входят в коммит (untracked by design): `../backend/audit_phase0.sql`, `src/features/audit/i18n/generated/`.
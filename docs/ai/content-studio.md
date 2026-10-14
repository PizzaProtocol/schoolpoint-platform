# Content Studio

## Current Implementation

### Hierarchy

```
Education System → Program → ProgramGrade → ProgramGradeSubject → Topic → Lesson → Activity → Question
```

Reusable library: Exercise (referenced by Activity)

### Frontend Structure

`features/content-studio/` with subdirectories:
- `dashboard/` — KPIs, quick actions, drafts overview
- `topics/` — Topic CRUD and detail views
- `lessons/` — Lesson CRUD, detail, activities workspace, homework tab
- `activities/` — Activity management per lesson
- `exercises/` — Exercise bank (reusable library)
- `homework/` — Homework/quiz assignment (LessonHomeworkWorkspace)
- `questions/` — Question CRUD
- `lifecycle/` — Content lifecycle state machine (draft/published/archived)
- `layout/` — AcademicContextBar, ContextDrawer, NavigationGuardDialog
- `services/` — content-editor.service.ts (Copy-on-Write logic)

### Backend Services

- LessonCommandService — lesson CRUD
- HomeworkService (CQRS) — homework CRUD
- QuestionBankService — question CRUD
- QuizBuilderService — quiz construction
- ExerciseService — exercise library

### Content Lifecycle

States: DRAFT → PUBLISHED → ARCHIVED

Copy-on-Write (ADR-014): When editing a published program, a working draft is created via `copied_from_program_id`. Only one active draft per program is allowed.

### Content Visibility

Topics support: PRIVATE, CLASS, SCHOOL, PUBLIC, RESTRICTED

### Homework Integration

Homework is the 5th tab in LessonDetailPage:
1. Активности (Activities)
2. Домашнее задание (Homework) — active
3. Тесты (Tests) — disabled
4. Материалы (Materials) — disabled
5. История (History) — disabled

Homework is 1:1 per lesson (enforced by unique partial index).

### Exercise Library

Exercise types: QUIZ, TASK, FLASHCARDS, GAME, SIMULATION

Exercise status: DRAFT → PUBLISHED → ARCHIVED

Activities reference Exercises via exercise_id FK.

### Exercise Audio (интерактивный PDF)

Exercise-level audio sidecar (`Exercise 1:N ExerciseAudioDocument`, V193 —
`exercise_audio_documents`, без привязки к вопросу): автор загружает новый
файл или привязывает существующий lesson-less `AUDIO`-asset по storage key,
ученик видит read-only панель треков в карточке интерактивного PDF.

- **Автор:** `ExerciseAudioSection` (единая CRUD-реализация) — в
  `ExerciseEditorPage` и во вкладке «Аудио» `PdfQuestionComposer`
  (PDF-редактор при этом остаётся смонтирован, скрыт через CSS — состояние
  полей/истории переживает переключение вкладок); upload / attach /
  rename / replace / reorder (DnD, last-write-wins, серверная валидация
  полного набора id) / delete; общий React Query key на упражнение.
  Плееры видны прямо на странице PDF: тонкий read-only
  `PdfComposerAudioStrip` (тот же `ExerciseAudioPlaybackPanel`, без CRUD)
  над редактором; пусто/загрузка/нет прав → `null`. Вкладки
  взаимоисключающие — второго экземпляра трека нет.
- **Привязка существующего:** основной сценарий — пикер
  `GET …/audio-documents/available-audio-assets?search=` (только lesson-less
  `AUDIO`: свои загрузки + ссылки видимых упражнений, серверный поиск по имени,
  флаг `alreadyAttached`; ручной UUID оставлен вторичным «Указать UUID вручную»
  для кросс-упражнений через кнопку ⧉). `POST …/audio-documents/attach` — сервер
  проверяет существование, тип `AUDIO` (`BlockAssetTypes`), отсутствие
  lesson-владения и доступность ресурса пользователю (свой upload либо
  ссылка из видимого упражнения); знание UUID ничего не даёт. Повторная
  привязка одного asset разрешена (shared-asset семантика, GC-защита).
- **Ученик:** `ExerciseAudioPlaybackPanel` (read-only, вне поддерева страниц
  PDF) через student-safe `GET …/audio-documents/student-list`
  (`EXERCISE_VIEW or QUESTION_ANSWER` + предикат видимости упражнения, тот же
  что у PDF student-documents); воспроизведение — существующий
  `SchoolPointAudioPlayer` + streaming transport, без второго плеера.
  В ответы (`FillValuesMap`, `buildSubmitAnswers`) аудио не входит.
- **Единое воспроизведение:** `exerciseAudioPlaybackCoordinator` (module
  singleton) — старт нового трека вызывает `pause()` (с сохранением позиции)
  у остальных; действует и между двумя карточками; аудиоблоки урока не
  затрагиваются.
- **Fullscreen:** `ExerciseAudioSessionHost` — единый долгоживущий владелец
  панели на карточку; при входе/выходе стабильный контейнер перемещается
  (`appendChild`, прецедент `LessonPdfHost.useStablePortalBox`) между якорем
  карточки и целью `InteractivePdfFullscreenEditor` — тот же инстанс плеера,
  позиция и буфер сохраняются, повторной загрузки нет, второго активного
  инстанса нет.
- **Soft-delete/restore упражнения:** аудиопривязки не каскадируются и не
  удаляются; активные документы удерживают asset для GC
  (`MediaAssetReferenceService`, скан игнорирует состояние parent-объекта);
  после restore аудио снова доступно при наличии прав. Reorder —
  `last-write-wins` без версионирования списка.
- **Поток:** `AudioStreamAccessPolicy.requireStreamableAudio` — lesson-less
  `AUDIO`-asset разрешён iff на него ссылается активный аудиодокумент,
  чьё упражнение видимо пользователю; иначе 403 (deny-by-default).

## Known Issues

- Content Studio is the largest feature module (15 subdirectories).
- Some content lifecycle operations may lack complete audit coverage.

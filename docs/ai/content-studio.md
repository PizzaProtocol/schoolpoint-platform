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

## Поле «Количество баллов» в редакторе вопроса

Верхняя панель диалога вопроса (`QuestionComposer`, `/content/exercises/:id/edit`)
содержит поле баллов — компонент `PointsField`
(`features/content-studio/exercises/components/PointsField.tsx`).

- **Подпись** «Количество баллов, которое можно получить» связана с полем через
  `aria-labelledby`; текст переносится (`maxWidth: 160`), поэтому панель не
  разъезжается и не перекрывает соседние поля (сложность, формат ответа).
  Строка панели переносится целиком на узких экранах.
- **Поле хранит текст**, а не число: `ComposerState.pointsText` — сырое
  значение поля, `ComposerState.points` — последнее разобранное допустимое
  число. Очистка поля и промежуточные значения («0», «1.5») не откатываются на
  предыдущее число. В payload уходит `points` (`questionPayload.ts`) — контракт
  сохранения не менялся, API/DTO/миграции не затронуты.
- **Допустимость** задаёт домен: `QuestionVersionEntity#validateFields`
  (`points` — целое `int` > 0). Фронтенд-зеркало — `parsePointsInput`
  (пустая строка, «0», дробь и нечисловой текст недопустимы).
- **Ошибка** показывается только после ухода фокуса (очистка — нормальная
  часть редактирования) у поля и дополнительно в нижней панели диалога при
  попытке сохранить: «Укажите количество баллов — целое число больше нуля».
  Кнопка сохранения из-за баллов не блокируется — клик даёт объяснение, а не
  серую кнопку без видимой причины.

## Редактор вопроса: инварианты правки (`QuestionComposer`)

Диалог редактора вопроса (`features/content-studio/exercises/components/QuestionComposer.tsx`).

- **Иммутабельность состояния.** Удаление блока — чистая функция
  `removeBlockFromState(state, id)`: возвращаются новые объекты блоков, объекты
  прежнего состояния не мутируются. Updater'ы `setState` не содержат побочных
  эффектов (React вызывает их дважды в Strict Mode); запись истории пропусков
  выполняется в основном потоке, а не из updater'а.
- **Исходный текст пропуска.** Блок пропуска хранит `sourceText`
  (`AnswerPlaceholderContentBlock`) — текст автора, закрытый пропуском. Удаление
  пропуска восстанавливает именно его, а не «правильный ответ» (ответ автор
  может изменить или удалить). Поле не сериализуется: контракт `content_json`
  и `buildQuestionPayloadFields` не менялись.
- **Горячие клавиши.** `Ctrl+Z` / `Cmd+Z` / `Ctrl+Y` перехватываются на уровне
  окна только вне обычных полей ввода: в `input` / `textarea` /
  `contentEditable` сочетание принадлежит браузеру (штатная отмена правки
  текста). Исключение — холст `FILL_GAPS` (`FillGapsInlineEditor`): нативный
  отменный в нём заблокирован редактором, Undo/Redo ведёт композитор.
- **Создание пропуска.** Источник истины — сохранённый диапазон выделения
  (точные смещения внутри блока); поиск текста используется только как
  fallback и берёт БЛИЖАЙШЕЕ к позиции выделения вхождение, а не первое
  (`indexOf` ставил пропуск на «кот» вместо «кота»).
- **Вычисленный результат → ответ.** При нескольких полях «Ответ» и отсутствии
  фокуса запись в первое попавшееся поле запрещена: показывается подсказка
  «Выберите поле „Ответ“…». Для прямых типов (`NUMBER`, `SHORT_TEXT`) ответ
  один и пишется в `correctAnswer`.
- **Сохранение.** Пока идёт запрос, повторный вызов `handleSave` отбрасывается
  (`saveInFlightRef`) — быстрый двойной клик не создаёт два вопроса.

## Known Issues

- Content Studio is the largest feature module (15 subdirectories).
- Some content lifecycle operations may lack complete audit coverage.

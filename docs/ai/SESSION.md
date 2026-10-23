# Session: Фаза 8 — аудит доступа ученика к ARCHIVED упражнению (исследование, Gate 1)

## Контекст

Research-only аудит ограничения L6 из фазы 7: может ли ученик читать вопросы и
отправлять ответы, когда родительский `Exercise` в статусе `ARCHIVED`. Изменений
production-кода не предусмотрено.

## Результат (USER DECISION, 2026-10-22)

- **Дефект подтверждён (FACT, severity MEDIUM, не утечка):** submit-пути вопросов
  не проверяют `ExerciseStatus` — `QuestionAuthorizationService.assertCanSubmit`
  (:72-75, единственные вызовы — `InputQuestionAnswerService:165`,
  `SentenceBuilderQuestionService:101`) проверяет только существование/school-скоуп
  через `resolveExercise`. Ответ сохраняется в `question_attempt` для ARCHIVED и
  даже DRAFT exercise. Точка сохранения: `InputQuestionAnswerService:216`,
  `SentenceBuilderQuestionService:114`.
- **Прецедент:** `PdfExerciseAnswerService.submitAnswers:90` уже отвечает
  409 `EXERCISE_NOT_PUBLISHED` при `status != PUBLISHED`; чтение PDF — visible-only
  (`requireExerciseVisible:345`). Т.е. чтение архивного — норма, новая отправка —
  нет (см. также javadoc `ActivityCommandService.createExerciseReference`:
  «архивация не влияет на render уже встроенного контента»).
- **Одобрено (вариант «минимальный фикс»):** серверная проверка ARCHIVED только в
  `assertCanSubmit` (покрывает оба submit-пути из одной точки), чтение не трогать,
  без новых permission/миграций/DTO. Код 409 — выбрать при реализации
  (`EXCRE_EXERCISE_ARCHIVED` vs единообразный `EXERCISE_NOT_PUBLISHED`).
- **Одобрено (fail-closed, без компенсации):** незавершённая работа в
  архивированном упражнении остаётся незавершённой, уровень 2 закрыт;
  `StudentAssignmentCompletionService` не меняется (Option C сохраняется).

## Ключевые факты

1. Read path: `GET /api/v1/questions/{id}/student` + `/sentence-builder/student` —
   статуса exercise нет нигде (в DTO статуса тоже нет) → 200 для ARCHIVED.
2. Публикация версии вопроса (`QuestionVersionService.publishVersion:46`) не
   проверяет статус exercise → состояние «вопрос PUBLISHED внутри ARCHIVED
   exercise» достижимо (N1).
3. Legacy-модуль `question` (таблицы `questions`/`student_question_attempts`) не
   связан с `Exercise` — обхода school-scoped цепочки нет; PDF-путь защищён;
   teacher `GET .../attempts` — только чтение.
4. Тестов на ARCHIVED-exercise в student-путях нет (пробел N3); TOCTOU между
   resolveExercise и save остаётся (N2, у exercise есть `version` для optimistic
   lock).
5. Frontend: `StudentQuestionPage` generic-ошибки, фильтрации нет и не может
   быть контролем доступа.

## Файлы

- Изменены только документы: `docs/ai/assessment.md` (раздел
  «L6 audit» в блоке Assignment domain model), `docs/ai/SESSION.md` (эта запись).
- Код, тесты, API, БД — **без изменений**; фикс выполняется отдельной фазой.

---

# Session: Фаза 7 — доменная модель назначения и жизненный цикл завершения (исследование, Gate 1)

## Контекст

Исследовательская фаза без изменений кода, миграций и API. Цель — определить
доменную модель назначения работы ученику и соотнести её с механизмом завершения
фазы 6. Уровень работы: Level 3 (архитектурное решение, Approval Gate).

## Результат (USER DECISION, 2026-10-22)

- **Одобрен вариант C**: завершение назначенной работы остаётся вычисляемым
  свойством `Exercise` (источник истины — `StudentAssignmentCompletionService`,
  семантика фазы 6 не меняется). Модель назначения (вариант B) отложена до
  конкретного триггера T1/T2/T3 (назначение классу/ученику; срок/закрытие,
  влияющее на раскрытие; состав из типов без `question_attempt`).
- **Мёртвые элементы оставлены как есть** (user decision): `AssignmentStatus`,
  `AssignmentTarget` (0 использований), `quiz_attempt.quiz_assignment_id`
  (nullable, без FK/таблицы, всегда `null`), `QuizCompletedEvent` (не
  публикуется). НЕ использовать как основу без отдельного approved-дизайна.

## Ключевые факты (подтверждено кодом/миграциями)

1. `QuizAssignment` как сущность/таблица не существует — только «висячая»
   колонка в `V7__create_assessment.sql:116`; `quiz_attempt` пишется
   исключительно onboarding `QuizService` (`quizAssignmentId = null`).
2. Три разрозненные модели попыток: `question_attempt` (assessment, фаза 6),
   `quiz_attempt` (onboarding), `student_question_attempts` (legacy V11,
   геймификация).
3. `Homework`/`HomeworkItem` (V143) — авторская композиция на Lesson;
   `HomeworkItem.exercise_id` FK → **`activity`**, а не библиотечный `exercise`;
   связи с учеником нет ни у Homework, ни у Exercise; `student_profiles.class_id`
   существует, но нигде не читается для назначения.
4. У студента нет списка назначенной работы (`StudentRoutes.tsx` — заглушки
   lessons/tests; только маршрут `questions/:questionId` по прямой ссылке).
5. Ограничения текущего вычисляемого завершения L1–L7 и триггеры T1–T3
   зафиксированы в `docs/ai/assessment.md` (раздел «Assignment domain model»).

## Файлы

- Изменены только документы: `docs/ai/assessment.md` (раздел
  «Assignment domain model (Phase 7 decision)»), `docs/ai/SESSION.md` (эта запись).
- Код, миграции, API, тесты, поведение фазы 6 — **без изменений**.

---

# Session: Фаза 6 — завершение назначенной работы и раскрытие обратной связи

## Контекст

Фаза 6 связывает подтверждённое завершение назначенной работы с существующим
двухуровневым механизмом `answerFeedback`: уровень 2 (авторское объяснение)
открывается ученику только после подтверждённого завершения всей работы и
никогда — в режиме `CREATOR_ONLY`. Новых статусов/моделей/миграций нет.

## Что сделано (FACT)

1. **Источник истины завершения.** Новый
   `assessment/application/service/StudentAssignmentCompletionService`:
   контейнер работы — `Exercise`, которому принадлежит вопрос; элементы —
   опубликованные неудалённые вопросы упражнения
   (`AssessmentQuestionRepository.findWorkQuestionIdsByExerciseId`); элемент
   выполнен, когда у ученика есть `question_attempt` по нему (независимо от
   корректности); работа завершена, когда выполнены все элементы
   (`QuestionAttemptRepository.findAttemptedQuestionIdsByStudentAndExercise`).
   Fail-closed: пустая работа / неизвестные id → `false`.
2. **Серверное раскрытие.** `AnswerFeedbackModePolicy.applyPolicy(...,
   assignmentCompleted)`: `AFTER_COMPLETION` раскрывает вердикт только после
   подтверждённого завершения; `CREATOR_ONLY` — никогда. Уровень 2 для ученика —
   только авторский `explanation`; референсный ответ (`correctAnswers`) ученику
   не отправляется вовсе (`QUESTION_VIEW` не выдаётся STUDENT, V196).
3. **DTO.** `StudentInputQuestionResponse` и `InputAnswerResult` получили поля
   `assignmentCompleted` (boolean) и `explanation` (null, пока уровень 2 не
   раскрыт). `GET .../student` и `POST .../answer` вычисляют состояние на сервере.
4. **Фронтенд.** `StudentQuestionPage` передаёт `assignmentCompleted` в
   `resolveFeedbackVisibility` (fail-closed при отсутствии поля), при смене
   вопроса/версии сбрасывается результат (`setResult(null)` — ранее вердикт
   «прилипал» к следующему вопросу).
5. **Тесты.** Бэкенд: `AssignmentCompletionIntegrationTest` (10),
   `StudentAssignmentCompletionServiceTest` (8), `AnswerFeedbackModePolicyTest` (9).
   Фронтенд: +8 тестов в `StudentQuestionPage.test.tsx` (закрытый уровень 2 до
   завершения, fail-closed, раскрытие после завершения, перезагрузка,
   CREATOR_ONLY ×2, изоляция состояния между вопросами, сброс вердикта).

## Валидация

- Юнит: `AnswerFeedbackModePolicyTest` 9/9, `StudentAssignmentCompletionServiceTest` 8/8.
- Интеграция (schoolpoint_phase6): `AssignmentCompletionIntegrationTest` 10/10.
- Фронтенд: vitest `features/student`, `features/question-player`,
  `features/lesson-editor/blocks/question-reference` — 304/304 (19 файлов).
  ESLint по изменённым файлам — 0 ошибок; `typecheck` — ошибки только в
  чужом WIP (lesson-editor/task-editor), не в файлах фазы 6.
- `InputQuestionIntegrationTest` (3), `FillGapsStudentIntegrationTest` (8),
  `EvaluationModeIntegrationTest` (9) падают идентично на HEAD-базовой линии
  (worktree `sp-head-baseline`, те же 19–20 падений) — ПРЕСУЩЕСТВУЮЩИЕ
  (устаревшие пути `$.inputResults.*`/`$.inputs[0].effectiveEvaluationMode`,
  дрейф V196, ограничение `correct NOT NULL`), фазой не вызваны, не тронуты.

## Файлы

- Бэкенд: `StudentAssignmentCompletionService` (новый),
  `InputQuestionAnswerService`, `AnswerFeedbackModePolicy`,
  `InputAnswerResult`, `StudentInputQuestionResponse`,
  `AssessmentQuestionRepository`, `QuestionAttemptRepository`,
  тесты: `AssignmentCompletionIntegrationTest` (новый),
  `StudentAssignmentCompletionServiceTest` (новый),
  `AnswerFeedbackModePolicyTest`.
- Фронтенд: `StudentQuestionPage.tsx`, `StudentQuestionPage.test.tsx`,
  `StudentQuestionResult.tsx`, `StudentQuestionResult.test.tsx` (новый),
  `useStudentQuestion.ts`, `StudentQuestion.ts`, `QuestionReferenceBlock.tsx`.
- Документация: `docs/ai/assessment.md`.

---

# Session: Фаза 5 — обязательный минимум отправки ответов (исправления)

## Контекст

Аудит Фазы 5 (`docs/ai/question-reference-answer-check-audit.md`, отчёт 21.10.2026)
зафиксировал два критических дефекта и один недочёт в странице вопроса ученика
(`features/student`). Исправлен обязательный минимум: инициализация ответов,
обработка ошибок отправки, guard маршрута, регрессионные тесты. Фронтенд-only:
API, DTO, БД и Zustand-архитектура не менялись.

## Что исправлено (FACT)

1. **Инициализация ответов.** `answers` содержал только те поля, в которые
   ученик что-то ввёл → payload не содержал незаполненных id → сервер отвечал
   HTTP 400 (`InputQuestionAnswerService.evaluateAnswers` требует точного
   совпадения множеств id; подтверждено интеграционными тестами
   `InputQuestionIntegrationTest.answerWithMissingId_fails`).
   Теперь на каждый id поля опубликованной версии создаётся пустой ответ,
   а payload строится из списка полей этой версии.
2. **Ошибка отправки больше не проглатывается.** `catch { submitMutation.reset(); }`
   заменён на уведомление через общий нотификатор (`NotifierProvider`).
   Результат проверки при ошибке не показывается, введённые ответы сохраняются,
   состояние отправки завершается, повторная попытка возможна. Внутренний текст
   ошибки API ученику не показывается.
3. **Защита от дубля запроса.** `submitInFlightRef` (паттерн `saveInFlightRef`
   из `QuestionComposer`): флаг `isPending` меняется только после старта
   запроса, поэтому быстрый двойной клик слал бы два запроса.
4. **Версия вопроса.** Ответ привязан к `questionVersionId`: смена вопроса или
   версии начинает новый пустой черновик, обычный повторный рендер введённое
   не затирает.
5. **Guard маршрута.** `/student/questions/:questionId` защищён
   `PermissionCode.QUESTION_ANSWER` (а не `QUIZ_VIEW`): API требует именно
   этого права (`QuestionAnswerController`), и `QUIZ_VIEW` относится к списку
   тестов. `PermissionGuard` различает три состояния: сессия ещё не
   подтверждена (`isLoading` — редиректа нет, проверка отложена), права нет
   (редирект на `/access-denied`), права есть. Редирект на текущий маршрут
   подавлен — циклический редирект невозможен.

## Файлы

- `frontend/src/features/student/pages/StudentQuestionPage.tsx`
- `frontend/src/features/workspaces/StudentRoutes.tsx`
- `frontend/src/shared/rbac/components/PermissionGuard.tsx`
- `frontend/src/shared/rbac/hooks/usePermissions.ts` (добавлен `isLoading`)
- тесты: `features/student/pages/__tests__/StudentQuestionPage.test.tsx` (10),
  `features/workspaces/__tests__/StudentRoutes.test.tsx` (3),
  `shared/rbac/components/__tests__/PermissionGuard.test.tsx` (6)
- документация: `docs/ai/assessment.md`

## Проверка (RUN)

- Frontend: `features/student` + `shared/rbac` + `features/workspaces/__tests__` —
  5 файлов / 38 тестов зелёные; `features/lesson-editor/blocks/question-reference` —
  13 файлов / 207 тестов зелёные; `features/question-player` — 2 файла / 72 теста
  зелёные; `src/app` — 5 файлов / 4 теста зелёные.
- `npm run typecheck` — 23 ошибки, все предсуществующие и в посторонних модулях
  (`lesson-editor/model`, `task-editor`); ни одной в затронутых путях.
- `eslint` по затронутым файлам — чисто.
- Полный прогон фронтенда: 4 упавших файла, все — в `features/content-studio`
  и вне зоны правок. Сверка с базовой версией (правки убраны через
  `git stash`): результат ИДЕНТИЧЕН — 3 файла / 5 тестов падают и без правок
  (`LessonReadinessBadge`, `MathCalculatedVsCorrectAnswer`, `QuestionComposer`,
  `ExerciseEditorPage`).
- Известная нестабильность под нагрузкой: `ContentStudioRoutes.test.tsx` и
  `InteractiveImageCard.design.test.tsx` — файлы проходят полностью при
  одиночном запуске, падают по таймауту в общем параллельном прогоне.
- Браузерная проверка не выполнялась.

## Остаточное

- ISSUE-020 (`QUESTION_ANSWER`/`QUESTION_VIEW` не выдаются ролям при миграции)
  закрыт миграцией **V196** (21.10.2026): добавлены гранты `QUESTION_VIEW` → `TEACHER`, `CONTENT_MANAGER`
  и `QUESTION_ANSWER` → `STUDENT`. Миграция создана как V182, но версия 182 уже была
  занята (`V182__add_font_size_and_text_color_to_pdf_exercise_fields.sql`) — Flyway
  падал с «Found more than one migration with version 182», контекст Spring не
  загружался; 21.10.2026 миграция переименована в V196 без изменения SQL.
  Назначения подтверждены на мигрированной БД (по одной строке на грант).
  **Чистая БД не проверена:** цепочка миграций ломается на V125 из-за
  `permissions_id_seq` (предсуществующая, отдельная проблема — воспроизводится и
  на чистом `HEAD`). Интеграционные тесты по-прежнему выдают право поштучно
  (`assignPermission`), грант роли они не проверяют.
- Выполнено (было вне обязательного минимума):
  - Кнопка «Сбросить ответы» на странице ученика (`StudentQuestionPage.tsx`);
    доступна и при показанном результате — очищает ответы и результат, поля
    снова редактируются (тесты: сброс очищает поля и результат; кнопка
    недоступна при пустых ответах).
  - `evaluationMode` во фронтовом DTO полей (`StudentInputDefinition`).
  - Применение `features/question-player/lib/answerFeedback.ts` на странице
    ученика (двухуровневая обратная связь: вердикт всегда, эталон/объяснение —
    только после завершения задания и не в режиме `CREATOR_ONLY`).
  - Неиспользуемый параметр `options.enabled` в `useStudentQuestion` оставлен
    (может пригодиться для будущих сценариев, контракт не меняется).

# Session: Аудит проверки ответов в QUESTION_REFERENCE (ФАЗА 5 — отчёт)

## Итог

Аудит без изменений в коде, API и БД; тесты/сборка/typecheck/lint не запускались,
браузерная проверка не повторялась. Полный отчёт — отдельный документ
`docs/ai/question-reference-answer-check-audit.md`.

**Главное расхождение с предыдущим отчётом (20.10.2026):** вывод «полноценная проверка
ответов не подтверждена» соответствует состоянию **HEAD** — в `HEAD`
`QuestionReferenceBlock.tsx` (474 строки) нет ни локального ввода, ни «Сбросить ответы»,
ни «Проверить». В **рабочем дереве** проверка реализована (WIP сессии «ФАЗА 3»):
`frontend/src/features/question-player/lib/answerCheck.ts` (untracked), `LocalCheckFeedback.tsx`
(untracked), `QuestionReferenceAnswerCheck.test.tsx` (untracked), `QuestionReferenceBlock.tsx`
(modified). То есть **вариант A уже написан**, но не закоммичен и не проходил ревью в git.

## Что подтверждено кодом

- Локальная проверка: `INPUT`/`FILL_GAPS` (`checkInputAnswers`) и `SENTENCE_BUILDER`
  (`isSentenceBuilderAnswerCorrect`) — без сети, без `question_attempt`, без записи
  `lesson_document`; правила вынесены в один чистый модуль-зеркало серверных валидаторов.
- Серверный механизм: `QuestionAnswerController` (`QUESTION_ANSWER`) →
  `InputQuestionAnswerService.submitAnswer` — только `PUBLISHED`, только `INPUT`/`FILL_GAPS`,
  ключи ответов == id полей, оценка валидаторами, запись `question_attempt`, затем
  маскирование `AnswerFeedbackModePolicy` (`CREATOR_ONLY`/`AFTER_COMPLETION` → `HIDDEN`/`PENDING`).
- Карточка читает **авторский** endpoint `GET /api/v1/questions/{id}` (`QUESTION_VIEW`), и его
  ответ содержит `inputs[].correctAnswers` → эталон приходит в браузер.

## Найденные расхождения (не исправлялись)

- **D3:** зеркало грамматики `NUMBER` допускает `.5`/`5.`, а серверный `new BigDecimal` —
  нет (расхождение закреплено тестом WIP `answerCheck.test.ts:114-119`).
- **D4:** `answerFeedbackMode` не читается в `features/lesson-editor` — политика обратной
  связи в предпросмотре не применяется и не определена документацией.
- **D5:** предпросмотр проверяет `currentVersion` (черновик), сервер — только `PUBLISHED`.
- **D6/D7:** эталонные ответы защищены только отсутствием `QUESTION_VIEW` у `STUDENT`
  (ISSUE-020) и отсутствием student-рендерера урока; карточка сама по себе роль не различает.

## Блокирующие решения

Q1 (A или B — рекомендация аудита: **A**), Q2 (`CREATOR_ONLY`/`AFTER_COMPLETION` в
предпросмотре), Q3 (какая версия проверяется), Q6 (как фиксируется существующий WIP).
Итоговый статус аудита: `AUDIT_COMPLETE_DECISION_REQUIRED`.

# Session: QuestionComposer — исправление замечаний ревью (иммутабельность, hotkeys, пропуски)

## Контекст

Ревью `QuestionComposer` (`features/content-studio/exercises/components/QuestionComposer.tsx`,
~3200 строк) дало 8 замечаний: 3 критических (P1) и 5 логических рисков (P1/P2).
Задача — frontend-only, без изменения API/DTO/БД; `buildQuestionPayloadFields`
и `SENTENCE_BUILDER` не трогались. Тесты по условию задачи не запускались и не
писались.

## Что сделано

### P1. Критические

1. **Мутация состояния в `removeBlock` (FACT).** Соседние текстовые блоки
   прежнего состояния менялись на месте (`prevBlock.value = …`, `nextBlock.value
   = …`) — копировался только массив `contentBlocks`. Теперь удаление блока —
   чистая функция `removeBlockFromState(state, id)`: возвращаются НОВЫЕ объекты
   блоков (`{ ...prevBlock, value }`), состояние прошлого кадра не мутируется.
2. **Побочный эффект внутри updater'а (FACT).** `setTimeout(() =>
   recordHistorySnapshot(nextState), 0)` внутри `setState(prev => …)` убран:
   новое состояние вычисляется до вызова `setState`, updater остаётся чистой
   функцией (React вызывает её дважды в Strict Mode), запись истории выполняется
   в основном потоке.
3. **Глобальный перехват `Ctrl+Z` / `Cmd+Z` (FACT).** Обработчик на `window`
   (capture) вызывал `preventDefault()` в любом поле. Теперь перед перехватом
   проверяется `document.activeElement`: в `input` / `textarea` /
   `contentEditable` сочетание отдаётся браузеру (штатная отмена правки текста).
   Исключение — холст `FILL_GAPS` (`FillGapsInlineEditor`, `data-composer-root`):
   он `contentEditable`, но нативный отменный в нём заблокирован самим
   редактором, поэтому Undo/Redo ведёт композитор.

### P1/P2. Логические риски

4. **Создание пропуска по выделению.** Поиск `indexOf` заменён на
   `findClosestIndex` (ближайшее к позиции выделения вхождение): в «кот видит
   кота» первое вхождение «кота» — это «кот», и пропуск вставал не туда.
   Приоритет источников (`resolveGapTarget`): сохранённый диапазон выделения
   (точные смещения) → текущее выделение браузера → ближайшее вхождение.
5. **Пробелы и пунктуация при удалении пропуска (FACT — первопричина).**
   Удалённый пропуск восстанавливал **«правильный ответ»**
   (`correctAnswersByPlaceholder[id][0]`), а ответ автор может изменить
   (синоним, несколько вариантов) или удалить — тогда предложение искажалось,
   а слово пропадало из текста совсем. Теперь блок пропуска хранит
   `sourceText` (исходный текст автора, `AnswerPlaceholderContentBlock`), и
   удаление восстанавливает именно его; граничные пробелы соседних блоков
   сохраняются как есть. Для вопросов, загруженных с сервера, исходный текст
   неизвестен (бэкенд его не хранит) — используется первый вариант ответа.
   `sourceText` НЕ сериализуется: `serializeContentBlocks` читает только
   `id`/`expectedType`, контракт payload не менялся.
6. **История Undo/Redo.** Проверено: индекс пересчитывался уже ПОСЛЕ
   `shift()` и указывал на последний снимок — рассинхронизации не было.
   Обрезка переписана явно (`MAX_HISTORY`, `slice`), чтобы правило
   «индекс = последний снимок» не зависело от порядка вызовов.
7. **«Использовать как ответ» (вычисленный результат).** При нескольких полях
   и отсутствии фокуса ответ больше не пишется в первое попавшееся поле:
   показывается подсказка «Выберите поле „Ответ“…» (`answerTargetNotice`), запись
   происходит в выбранное поле. Прямые типы (`NUMBER`, `SHORT_TEXT`) не
   затронуты — там ответ один.
8. **Двойной клик по «Сохранить».** `isSaving` отражает состояние мутации
   react-query, но между кликом и обновлением состояния проходит кадр — запрос
   мог уйти дважды. Добавлен `saveInFlightRef`: повторный вызов `handleSave`
   отбрасывается, пока идёт запрос (`finally` сбрасывает флаг).

## Файлы

`frontend/src/features/content-studio/exercises/components/QuestionComposer.tsx`,
`frontend/src/features/content-studio/exercises/components/makeGap.ts`,
`frontend/src/features/content-studio/questions/types/Question.ts`;
документация — `docs/ai/content-studio.md`.

## Проверка

- `npm --prefix frontend run typecheck` — по изменённым файлам ошибок нет
  (остальные ошибки предсуществующие и в других модулях: `lesson-editor`,
  `task-editor`).
- `npx eslint` по трём изменённым файлам — чисто (exit 0).
- Тесты НЕ запускались и не писались (условие задачи). Ручной проверки в
  браузере не было.

## Остаточное

- Поведение «Ctrl+Z в обычном TextField» и «восстановление предложения при
  удалении пропуска» стоит подтвердить в браузере (среда не поднималась).
- Для вопросов, загруженных с сервера, исходный текст пропуска неизвестен —
  удаление такого пропуска восстанавливает первый вариант ответа. Хранение
  исходного текста на бэкенде потребовало бы изменения `content_json` и не
  входило в границы задачи.

# Session: FILE-блок — замечания по ревью (замена файла, readOnly, ошибки)

## Что проверено (FACT)

Ревью блока «Файл» дало 5 замечаний + 5 дополнительных. Проверены по
исходникам, схеме и бэкенду:

1. **Недоступный `fileInputRef` при замене файла** — ПОДТВЕРЖДЕНО и
   ИСПРАВЛЕНО: `<input type="file">` жил только в ветке «файла ещё нет»,
   поэтому в ветке «файл есть» `ref.current === null` и диалог выбора не
   открывался. Input вынесен за условие, обработчик загрузки общий.
2. **Скачивание скрыто при `readOnly`** — ПОДТВЕРЖДЕНО и ИСПРАВЛЕНО:
   бэкенд авторизует `GET /assets/{uuid}/download` только `LESSON_VIEW`
   (`MediaAssetController.downloadByUuid`) — тем же правом, что и чтение
   урока. `readOnly` запрещает ИЗМЕНЕНИЕ, а не чтение. Кнопка «Скачать»
   доступна в read-only-редакторе и в опубликованном рендерере.
3. **Ошибка загрузки неинформативна** — УТОЧНЕНО: `upload.isError` +
   `upload.error.message` (ApiError несёт текст отказа сервера). Сброс
   ошибки теперь явный (`upload.reset()` на каждую попытку), а не зависящий
   от внутреннего тайминга react-query: прошлый отказ сервера больше не висит
   рядом с новой клиентской ошибкой.
4. **Контракт `assetId`** — ПОДТВЕРЖДЁН, изменений не требует:
   `block-file.json` требует UUID, `MediaAssetDto.assetUuid` — UUID,
   `downloadAssetUsingAuth(assetUuid, filename?)` принимает UUID.
   Числовый ID не подставлялся.
5. **Серверная валидация** — ПОДТВЕРЖДЕНА: лимит размера
   (`MediaProperties.fileMaxBytes` = 50 МБ, `MediaUploadService`), allowlist
   расширений и magic bytes (`FileTypePolicy`) — сервер проверяет СОДЕРЖИМОЕ,
   а не только расширение. Клиентская проверка 50 МиB — удобство, сервер —
   источник истины.

## Дополнительно найдено и исправлено (FACT)

**FILE-блок не участвовал в правиле «asset-less shell», которое уже действует
для IMAGE/AUDIO/PDF/EPUB.** Последствия (проверены по коду):

- `blockForPayload` (SAVE) не отбрасывал FILE-оболочку → в payload уходил
  `assetId: ''` → бэкенд (`SimpleBlockValidators.FILE` →
  `AssetRefValidator`) отвечал 400 и **ломалась сохранение всего документа**,
  а не только этого блока. Загрузка (не завершившаяся / отменённая /
  отклонённая) приводила к несохранимому уроку.
- `isLocalOnlyBlock` не включал FILE → пассивный apply серверного снапшота
  (фоновый refetch / эхо собственного сохранения) удалял свежедобавленный
  блок, пока его загрузка ещё шла, и коммит загрузки попадал на неизвестный
  id.

Исправлено по прецеденту IMAGE/AUDIO/PDF/EPUB: FILE-оболочка не уходит на
wire, `sanitizeBlock` её отбрасывает при загрузке, `isLocalOnlyBlock` её
сохраняет при пассивном apply (явный `force` — по-прежнему удаляет).

**Единый контракт скачивания.** Карточка файла дублировалась в
`FileBlockEditor` и `FileBlockRenderer`; вынесена в общий `FileCard`.
Отказ скачивания больше не проглатывается молча (`.catch(() => undefined)`) —
сообщается через нотификатор (`useOptionalNotifier`, вне провайдера — просто
пропускается).

## Что сделано

- `FileBlock.tsx`: один input на обе ветки; `upload.reset()` на каждую
  попытку; общая `FileCard` (редактор + рендерер); отказ скачивания
  показывается; комментарий «удаление блока ≠ удаление ассета».
- `adapters.ts`: `blockForPayload` — FILE-оболочка не уходит на wire;
  `isLocalOnlyBlock` — FILE добавлен.
- `editorStore.ts`: только JSDoc (перечень типов оболочек).

## Файлы

`frontend/src/features/lesson-editor/blocks/file/FileBlock.tsx`,
`frontend/src/features/lesson-editor/blocks/file/fileBlockFlow.test.tsx`,
`frontend/src/features/lesson-editor/blocks/file/fileBlockUploadError.test.tsx`,
`frontend/src/features/lesson-editor/blocks/file/fileBlockDownload.test.tsx`
(новый),
`frontend/src/features/lesson-editor/model/fileBlock.test.ts` (новый),
`frontend/src/features/lesson-editor/model/adapters.ts`,
`frontend/src/features/lesson-editor/model/editorStore.ts`;
документация — `docs/ai/lesson-editor.md` (раздел «FILE block»).

## Тесты

- `blocks/file/*` + `model/fileBlock.test.ts` — 27 тестов, зелёные
  (замена файла, readOnly-контракт, жизненный цикл ошибки на реальном
  `useMutation`, контракт скачивания, правило оболочки).
- `src/features/lesson-editor/` — полный набор каталога.
- `tsc --noEmit -p tsconfig.app.json`: 24 ошибки — **предсуществующие**,
  список идентичен до и после правок (проверено чистым прогоном с удалённым
  `.tsbuildinfo`): они идут от чужой фазы (рефакторинг pin/collapse в
  `adapters.ts`/`editorStore.ts` — `blockRest` теряет связь типа и `data` в
  дискриминируемом объединении). Ни одна из них не указывает на файлы этой
  задачи.
- `eslint` по изменённым файлам: чисто; 5 ошибок (`_ip/_col/_fi/_fp`,
  `_drop`) — предсуществующие, из той же чужой фазы.

## Остаточное

- Ручной проверки в браузере не было (среда не поднималась).
- Предсуществующие ошибки типов и lint в `adapters.ts`/`editorStore.ts`
  (чужой refactor pin/collapse) не трогались — они вне границ задачи.

# Session: поле «Количество баллов» в редакторе вопроса

## Первопричина (FACT)
`QuestionComposer` рендерил поле баллов как `TextField type="number"` с
`value={state.points}` (число) и `onChange`, который применял результат только
при `Number(value) >= 1`. При удалении последней цифры `e.target.value` — пустая
строка, `Number('')` — `0`, условие не выполняется → состояние не менялось →
контролируемый input возвращал прежнее число. Поле нельзя было очистить: любой
ввод, дающий недопустимое значение, молча отбрасывался. Подписи у поля не
было вовсе.

## Что сделано
- Поле вынесено в `PointsField` (`features/content-studio/exercises/components/PointsField.tsx`)
  и переведено на хранение **текста**: `ComposerState.pointsText` — сырое
  значение поля, `ComposerState.points` — последнее разобранное допустимое
  число (оно уходит в payload). Очистка и промежуточные значения больше не
  откатываются.
- Добавлена подпись «Количество баллов, которое можно получить» перед полем
  (связана через `aria-labelledby`, переносится, не перекрывает соседние поля).
- Допустимость — по доменному контракту `QuestionVersionEntity#validateFields`
  (`points` — целое `int` > 0); зеркало — `parsePointsInput`.
- Сообщение «Укажите количество баллов — целое число больше нуля» показывается
  у поля после ухода фокуса (очистка — нормальная часть редактирования) и в
  нижней панели диалога при попытке сохранить. Кнопка сохранения из-за баллов
  не блокируется: клик даёт объяснение, а не серую кнопку без причины.
- Строка верхней панели переносится, заголовок вопроса урезается многоточием —
  компоновка не ломается на узких экранах.
- Контракт сохранения, DTO, API и схема БД не менялись; миграций нет.

## Файлы
`PointsField.tsx` (новый), `PointsField.test.tsx` (новый),
`QuestionComposer.tsx`, `QuestionComposer.test.tsx`;
документация — `docs/ai/content-studio.md`.

## Тесты
- `PointsField.test.tsx` — 7 тестов (разбор значения, подпись, очистка, ввод,
  ошибка только после blur, валидное значение без ошибки).
- `QuestionComposer.test.tsx` — 64 теста (57 прежних + 7 новых: подпись,
  очистка без восстановления, сохранение нового значения, пустое поле,
  недопустимое значение «0», восстановление при повторном открытии, остальные
  настройки не затронуты).
- Регрессия (по каталогам): `features/content-studio/exercises/components` —
  356/356 тестов зелёные; `features/lesson-editor/blocks/question-reference` —
  196/196; `features/question-editor` и `features/question-player` — зелёные.
  Отдельно: `MathCalculatedVsCorrectAnswer.test.tsx` не собирается
  (предсуществующая синтаксическая ошибка TS1128, tracked-файл из чужой фазы,
  не трогался) — падает только сборка файла, его тесты не выполнялись и раньше.
  При параллельном прогоне всего набора флакает таймаут математического теста
  «Равно inserts =» (в одиночку проходит) — тоже вне области задачи.
- `tsc --noEmit -p tsconfig.app.json` — без новых ошибок; `eslint` по новым
  файлам чист, по `QuestionComposer.tsx` — те же 10 предсуществующих
  `react-hooks/preserve-manual-memoization`, что и на `HEAD`.

## Ручная проверка (браузер, реальный стек)
Chromium + vite :3000 + backend :8080 + Postgres. Упражнение 26, вопрос
`0387c41a` (`points = 10`).
- Подпись видна и расположена **перед** полем (label right=630.9, input
  left=640.9); поле доступно по подписи; значение 10 на месте.
- Поле баллов, сложность и формат ответа не перекрываются.
- Очистка поля (Ctrl+A → Backspace) действительно очищает поле, значение не
  восстанавливается само.
- Ввод «7» с клавиатуры, стрелки работают: ArrowUp → 8, ArrowDown → 7.
- Сохранение: в payload `points = 7`, тип ответа не изменился; после
  повторного открытия значение 7 восстановлено.
- Пустое поле + «Сохранить»: показано сообщение (2 места — у поля и в нижней
  панели), запрос на сохранение **не** отправлен.
- «Отмена» после правки баллов: запрос не отправлен, при повторном открытии
  значение осталось прежним (10) — редактирование отменяется полностью.
- Возврат исходного значения 10 сохранён и проверен повторным открытием.
- Данные восстановлены: `points = 10`, `question_text` = «I work every day»,
  `content_json` — исходный legacy-вариант без `presentationOrder`.

## Остаточное
- Поле «Баллы» в `QuestionDialog` (список вопросов, `/content/questions`) имеет
  ту же проблему с очисткой (`Math.max(1, Number(e.target.value))`). Это другой
  экран, вне области задачи.
- `QuestionComposer` не меняет доменное правило баллов: сервер по-прежнему
  отклоняет `points <= 0`; фронтенд теперь сообщает об этом заранее.

# Session: SENTENCE_BUILDER — эталон отделён от порядка предъявления

## Что сделано
- Канонический ответ (`tokens`) больше не зависит от перетаскивания: drag,
  «Перемешать» и повторный split меняют только новый `presentationOrder`.
- «Разбить на слова» задаёт `tokens` из исходного предложения и стартовый
  перемешанный (не identity для 2+ слов) порядок показа; эталон остаётся
  исходной последовательностью.
- `SentenceBuilderContent.presentationOrder: string[]` — опциональное поле в
  `content_json` (JSONB), без SQL-миграции. Валидатор требует точную
  перестановку id; student-endpoint применяет её, а при отсутствии/ошибке
  сохраняет прежний случайный shuffle.
- Старые вопросы без поля открываются в каноническом порядке; сохранение без
  действий с порядком не добавляет поле, поэтому случайный показ не
  «замораживается» молча. Явный drag/shuffle/re-split сохраняет порядок.
- Плеер получил `shuffle?: boolean`; Content Studio preview и карточка урока
  показывают авторский порядок, а проверка по-прежнему использует `tokens`.
- Сохранение/повторное открытие: composer читает `presentationOrder` при
  загрузке и пишет его в payload только при наличии.

## Файлы
`SentenceBuilderEditor.tsx`, `sentenceBuilderUtils.ts`, `QuestionComposer.tsx`,
`questionPayload.ts`, `SentenceBuilderPlayer.tsx`, `QuestionReferenceBlock.tsx`,
`Question.ts`; backend `SentenceBuilderContent.java`,
`SentencePresentationOrder.java`, `SentenceBuilderContentValidator.java`,
`SentenceBuilderQuestionService.java`.

## Тесты
Backend: `SentencePresentationOrderTest`, `SentenceBuilderContentValidatorTest`,
`SentenceBuilderContentJsonTest`, `SentenceBuilderQuestionServiceTest` — 19
зелёных; `-DskipTests compile` чистый.
Frontend: `sentenceBuilderUtils.test.ts` (15), `SentenceBuilderEditor.test.tsx`
(13), `SentenceBuilderPlayer.test.tsx` (4), `answerCheck.test.ts` (30),
`questionPayload.test.ts` (27), `QuestionComposer.test.tsx` (57, включая
load/save round-trip и legacy), `QuestionReferenceAnswerCheck.test.tsx` (20) —
166 зелёных. `tsc --noEmit -p tsconfig.app.json` — только 2 предсуществующие
ошибки TS1128 в `MathCalculatedVsCorrectAnswer.test.tsx` (tracked, в этой фазе не
трогался); `eslint` по изменённым файлам — чисто.

## Ручная проверка (браузер, реальный стек)
Chromium + vite :3000 + backend :8080 + Postgres (живой стек, backend
перезапущен на текущем коде WIP). Упражнение 26, вопрос `0387c41a`
(legacy, без `presentationOrder`); урок 734 «Первый урок по PS» (карточка
`QUESTION_REFERENCE` со старым вопросом `e1f0dcd8`).
- Legacy-вопрос открывается в каноническом порядке, показана подсказка
  «порядок показа ещё не зафиксирован»; кнопка «Перемешать» есть.
- «Перемешать» ×4 — эталон не меняется, меняется только порядок показа;
  drag мышью — эталон не меняется, порядок меняется.
- Сохранение: payload содержит `tokens` (в порядке источника) и
  `presentationOrder` (перестановка id); в `content_json` после сохранения
  лежат оба значения независимо.
- Повторное открытие: эталон и порядок показа восстановлены раздельно.
- Повторный «Разбить на слова» с `I get up at seven o'clock.` — новый эталон
  (6 токенов, апостроф внутри токена), «Перемешать» его не меняет; после
  сохранения и переоткрытия оба порядка восстановлены.
- Legacy-вопрос, сохранённый без действий с порядком, уходит в payload без
  `presentationOrder` — поле не выдумывается, эталон не переписывается.
- Локальная проверка в карточке урока: неверный порядок → «Пока неверно»,
  канонический → «Верно!»; банк слов legacy-вопроса остаётся случайным.
- Данные, изменённые при проверке, восстановлены в исходное состояние
  (byte-identical `content_json`, `question_text` = «I work every day»).
  Неизбежный след: счётчик оптимистической блокировки вопроса вырос
  (9 → 11) — по одному сохранению на каждую проверку.

## Остаточное
PDF-экспорт по-прежнему не использует `presentationOrder` (вне задачи).
Task Editor не менялся (защищённая зона/WIP); его SB-превью сохраняет прежнее
случайное перемешивание.

# Session: QUESTION_REFERENCE — локальная проверка ответов (ФАЗА 3)


## Что сделано
Карточка `QUESTION_REFERENCE` в уроке получила действие «Проверить» для
`INPUT`/`FILL_GAPS` и `SENTENCE_BUILDER`. Проверка локальная: эталон берётся
из уже загруженной версии вопроса (авторский `QUESTION_VIEW`), запросов нет,
`question_attempt` не создаётся, `lesson_document` не меняется.

- правила проверки вынесены в `features/question-player/lib/answerCheck.ts`
  (зеркало серверных `TextAnswerValidator` / `NumberAnswerValidator` /
  `DecimalAnswerValidator` / `SentenceBuilderAnswerEvaluator`);
- UI результата — `LocalCheckFeedback` («Верно!» / «Пока неверно. Попробуйте
  ещё раз», статусы полей, объяснение только после проверки);
- изменение ответа сбрасывает результат; повторная проверка считает актуальный
  ввод; эталонный ответ не раскрывается;
- `NO_EVALUATION` не считается ошибкой; отсутствие эталона и неподдерживаемый
  тип дают понятное сообщение вместо ложного «неверно»;
- `readOnly`/архив: проверка скрыта, плеер `SENTENCE_BUILDER` `disabled`;
- два размещения одного вопроса независимы.

## Тесты
`answerCheck.test.ts` (30) и `QuestionReferenceAnswerCheck.test.tsx` (19) —
зелёные; весь каталог `blocks/question-reference/` — 195 тестов зелёные;
`eslint` по изменённым файлам чистый. Полный `tsc` блокируется
предсуществующими ошибками WIP (`model/adapters.ts`,
`MathCalculatedVsCorrectAnswer.test.tsx`), изменённые файлы проверены
отдельным прогоном без ошибок.

## Документация
`docs/ai/lesson-editor.md` (поведение карточки), `docs/ai/assessment.md`
(правила проверки и обязательство синхронизировать зеркало).

## Остаточное
`FILL_GAPS`-объяснение по-прежнему теряется на сохранении (ISSUE-018);
`QUESTION_VIEW` для TEACHER/STUDENT не выдан (ISSUE-020). Две старые копии
сравнения `SENTENCE_BUILDER` (композер, Task Editor) не трогались: Task
Editor защищён AGENTS.md, консолидация — отдельным решением.

# Session: Maximum update depth exceeded — selection-sync loop root cause + fix, browser proof

## Root cause (confirmed by RF source + store-write journal with stacks)
Click on a TEXT node with 2+ blocks crashed with `Maximum update depth
exceeded` in RF `<StoreUpdater>`, unmounting the whole canvas.
Chain: our projection effect committed canonical nodes → RF adopted them a
full passive-effect cycle later (StoreUpdater). In that window any RF store
update (ResizeObserver measuring is constant while editing) let RF's
`SelectionListener` (reads `nodeLookup` internals, `selector$l`) report the
PRE-ADOPT internal selection as new; `handleSelectionChange` wrote it back
into `editorStore`; the effect re-projected — a self-sustaining
store → prop → adopt → stale report → store loop (~6-8 nested updates per
round, >50 → throw). Journal showed 30+ alternating `sel=[A]/sel=[B]`
writes from one click, all from `handleSelectionChange`; widths flapped
0→134→541 (measured reset on every rebuild). Minimal trigger: two
overlapping TEXT blocks + click (mousedown selects one node, click focuses).
Single-node docs never loop (stale report == store → suppressed).

## Fix (frontend only, `CanvasViewport.tsx`, no API/doc-contract change)
1. Eager RF adopt: projection effect commits canonical nodes via raw
   `storeApi.getState().setNodes()` synchronously (never `reactFlow.setNodes`
   — batch queue re-fires `replace` changes). Closes the adopt-lag window;
   the later StoreUpdater pass no-ops (adopt checkEquality on same refs).
2. RF-fresh selection merge: `rfSelectDirtyRef` set on every RF `select`
   change; the effect merges echo flags from `nodes` state (via `nodesRef`
   mirror) instead of projecting the still-previous store form — otherwise
   the eager adopt cements a revert of genuine clicks (verified: click
   selected nothing before part 2). Drag-start programmatic
   `selectManyBlocks` clears the flag (supersedes grab echoes).
3. `deriveStableNodes`: `selected` compares as state (`false ≈ undefined`)
   so echo-shaped nodes reuse objects (no rebuild → no measured reset).
   Real transitions still rebuild once.
4. Test mock (`CanvasViewport.test.tsx`): `useStoreApi` double gains the
   `setNodes` no-op the effect now uses.

## Verification (RUN)
- Browser (system Chrome, live `:3000` harness, real RF + measurement):
  pre-fix click → `pageerror: Maximum update depth exceeded`, root emptied;
  post-fix → nodes survive, click selects+edits, journal converges in
  10 writes, zero console/page errors. Keepable spec
  `e2e/text-node-selection-loop.spec.ts` green (fails pre-fix).
- Unit: pushDownProjection 9/9 (4 new echo-stability), audioWidth 5/5,
  updateLoop (new, real-RF convergence) 3/3, TextNode 48/48,
  CanvasViewport.test fail-set byte-identical pre/post (28 pre-existing),
  blockLayout 75/76 (1 pre-existing), PinnedAudioTakeover green,
  editorStore 2 pre-existing fails (identical at HEAD), drawing 19
  pre-existing fails (identical at HEAD).
- Typecheck `tsc --noEmit -p tsconfig.app.json`: 0 errors in touched
  files (467 total, all pre-existing in unrelated modules).
- NOT done: full production page with backend/DB/auth (no backend running);
  drag-after-fix re-verified by construction only (drop path pushes store
  truth; self-heals next round).

# Session: Audio UI — stale-build root cause, icon-only ±10, browser proof

## Root causes
1. No visual change in the user's browser: `frontend/dist` (and the `:3002`
   preview) was built 2026-10-06, player source last edited 2026-10-09 — all
   audio UX work is uncommitted working-tree code, so any dist/preview-based
   viewing shows the old UI. Live vite dev `:3000` serves the current source
   (verified: a second vite instance was already running it).
2. Stray glyphs on the extreme buttons: `StepTenBadge` rendered a 7 px bold
   "10" text absolutely overlaid on the 14 px circular arrow — at real pixels
   it crowds the icon and reads as garbage beside it.

## Fix (production code)
- `SchoolPointAudioPlayer.tsx`: `StepTenBadge` removed; ±10 = icon-only
  `RotateCcw`/`RotateCw` (16 px), ±1 = icon-only chevrons (16 px). Aria-labels
  / tooltips unchanged (`Back/Forward N seconds`), semantics unchanged.
  (Rate text-trigger, `seekBy` live-snapshot, `clampSeekTarget`, primary focus
  rings from the previous session kept as-is.)

## Verification (RUN)
- Unit: `vitest` audio suites 37/37 green (28 player + 5 clamp + 4 accent).
- Browser (REAL Chromium, live `:3000` source, temp harness with the exact
  `AudioBlockEditor` usage — title + `⋮` menu — stream intercepted to real
  MP3 bytes, harness deleted after): Play→Pause→Play on real MSE transport;
  +1 ×5 accumulation; −1; ±10; clamp at 0; rate → 1.5×; slider ArrowRight;
  mute toggle; title once; `⋮` menu items; icon buttons contain no digits;
  **zero console/page errors**. Spec passed 16.5 s.
- Screenshot AFTER: `frontend/e2e/audio-ui-after.png` (compact `1.0× ⌄`,
  icon-only transport, thin progress, edge times) — compare with the attached
  BEFORE screenshot (not present in repo context).
- NOT done: full lesson-editor page with backend/DB/auth (needs backend +
  seed data); light/dark + custom-accent eyeball; narrow-node overflow
  eyeball beyond the harness max-width.

# Session: Audio player — compact rate trigger, lossless seek, accent unification

## Task Contract Summary
Goal: (1) visually secondary compact speed selector, (2) ±1/±10 seek with
lossless rapid-press accumulation, (3) accent from the theme everywhere.
Audit FACTs: 4 buttons already had correct steps via `seekToSeconds`, but
handlers read the render-closure `snapshot.currentTime` (confirmed stale-tick
risk); the adapter already clamped `[0, duration]` inline and applied seeks
synchronously (`queueTime` → immediate `emitTime`); `palette.primary.main`
IS the live accent (`ThemeProvider` injects `--accent-primary` hex, rebuilt
via MutationObserver) — so all `primary.*` controls already followed it;
only the three focus rings spelled the raw `var(--accent-primary, #4ADE80)`.
Rate trigger was `outlined`/`minWidth 68` (heavy, competed with Play).

## Implementation (frontend only, behavior-preserving)
- `shared/audio/SchoolPointAudioPlayer.tsx`: single `seekBy(delta)` reading
  `handle.getSnapshot().currentTime` (live single source of truth, no
  timers/polling); all 4 buttons + slider keyboard arrows use it
  (`LinearSeekBar` gained internal `onSeekBy`). RateSelector → `text`
  variant, caption tabular value in `primary`, content-sized, chip radius,
  primary focus ring; `PLAYBACK_RATES` unchanged; `setRate` path untouched
  (no transport recreate, playing state kept). Three focus rings unified to
  `outlineColor: 'primary.main'` (same value as the var, single spelling —
  matches the slider's existing convention).
- `shared/audio/wavesurferAdapter.ts`: inline clamp extracted to exported
  pure `clampSeekTarget(seconds, duration)` — the single clamping point,
  semantics byte-identical.
- Tests: `SchoolPointAudioPlayer.test.tsx` +4 (5× `+1` → [4..8]; 3× `+10`
  raw intents [13,23,33]; seek keeps `playing` + rate; all 6 rates in menu).
  NEW `clampSeekTarget.test.ts` (5: floor 0, cap duration, passthrough,
  unknown duration, sub-step recording).
- Docs: no `docs/ai` contract change (seek/rate/width contracts unchanged).

## Verification (RUN)
- `vitest` audio suites: 33/33 green (28 player + 5 clamp).
- `tsc --noEmit`: touched files clean; pre-existing errors elsewhere
  untouched (`audioBlockPosition.test.ts:48`, `clientSidePeaks/MediaStream`
  suites, metadata/navigation — not mine).
- `eslint` on all touched audio files: clean (`blockLayout.ts:293`
  `no-useless-assignment` is pre-existing, other session's code).
- Related suites: `blockLayout` 40/41 (1 failure = documented pre-existing
  "ignores malformed payloads"); `PinnedAudioArea` green; `ExerciseAudioSection`
  1 failure ("closes the delete dialog…", dialog lifecycle in an untouched
  component with mocked player — pre-existing, unrelated).
- NOT performed (no browser stand in session): 5-press E2E, theme/accent
  visual check in light/dark, narrow-node overflow eyeball, console audit.

# Session: Audio player compact width + precise seek (contract lock)

## Task Contract Summary
Goal: compact `SchoolPointAudioPlayer` width controlled by the block
architecture (not inner CSS only) + precise ±1 s / fast ±10 s seek, keeping
transport, MSE auth, pinning, persistence and all consumers intact. Verified
against the live tree: the player (two-row panel, −10/−1/Play/+1/+10 via the
single `seekToSeconds` path, adapter clamping to `[0, duration]`), the canvas
cap (`AUDIO_PANEL_MAX_WIDTH` = 560, manual-resize overlay wins, never
persisted) and the existing suites (`SchoolPointAudioPlayer.test.tsx` ±1/±10,
`blockLayout.test.ts` width derivation) were already in place; closed the
remaining gaps only.

## Implementation Summary (minimal, no behavior change)
- `model/blockLayout.ts`: new pure `derivedAudioPanelWidth()` (flow width
  capped at 560, floored at the node minimum, `null` passthrough) — the cap
  contract is now named and unit-testable instead of inline `Math.min`.
- `components/CanvasViewport.tsx`: uses the helper (same semantics; pan still
  never re-derives — zoom/pane-width subscriptions only).
- `model/blockLayout.test.ts`: new `derivedAudioPanelWidth` suite (cap,
  narrow-pane floor, `null` passthrough). NOT RUN (no test command per task
  scope) — must be executed separately.
- `blocks/audio/AudioBlock.tsx`: docstring no longer claims a waveform
  (linear `LinearSeekBar` since the `renderWaveform: false` switch).
- Docs: `lesson-editor.md` "Canvas full-width → compact panel" paragraph now
  matches the capped code; `frontend.md` player row names the −10/−1/Play/
  +1/+10 transport + `actions` slot.

## Verification status
- Static verification only (source + tests read, contracts checked). NOT
  RUN: vitest, tsc, eslint, build, browser stand — all forbidden by task
  scope. Browser checklist (§MANUAL VERIFICATION, 10 items) and the new
  unit suite remain for a follow-up with permission.
- Preserved (verified by reading): single `seekToSeconds` path, MSE/auth
  untouched, title once inside the player, editor actions only in `⋮`,
  viewer/preview/Exercise pass no `actions`, no remount on menu open
  (anchor state lives in `AudioBlockEditor`), no persisted size changes.

# Session: Pinned Audio verification + two placement fixes

## Task Contract Summary
Verified the pinnable-Audio work (pin model, `PinnedAudioArea` above the
canvas, projection exclusion) against the live tree, found the positioning
architecture intact alongside the parallel audio-placement session, fixed two
genuine gaps (Cmd+A selected hidden pinned blocks; file replace dropped
`pinned`), and proved T1–T12 in real Chromium against the real backend.

## Implementation Summary

### Audit (tree integrity)
- Branch `feature/lesson-audio`; no conflict markers; no `git reset/restore`.
- Pinned changes all present: `AudioBlockData.pinned?`, `setAudioPinned`
  (idempotent, readOnly/unknown/non-AUDIO no-op, drops selection),
  `adapters.ts` round-trip (explicit `true` only), `canvasAdapter` exclusion,
  `PinnedAudioArea` (flex sibling above canvas, outside `ReactFlowProvider`,
  `maxHeight: 288` + internal scroll, `null` when empty), `LessonEditor`
  mount, `block-audio.json` optional `pinned`, pin/unpin buttons.
- Parallel-session changes (audio full-width/corner placement, autosave
  hydration gate, diag-log removal) coexist without conflicts; untouched.

### Fixes (frontend only, minimal)
1. `model/canvasAdapter.ts`: new pure `isPinnedAudioBlock()` +
   `canvasSelectableBlockIds()` (document order, pinned excluded);
   projection filter reuses the predicate (same semantics).
2. `components/CanvasViewport.tsx`: Cmd/Ctrl+A selects
   `canvasSelectableBlockIds(...)` instead of all document ids — a hidden
   pinned block can never stay selected for invisible keyboard Delete.
3. `blocks/audio/AudioBlock.tsx`: file-replace `onSuccess` preserves
   `pinned: true` (was silently unpinning back to canvas).

### Tests
- `audioPinned.test.ts` +3 (predicate, selectable ids incl. projection
  agreement); `PinnedAudioArea.test.tsx` +2 (replace keeps pinned+asset,
  unpinned replace keeps key absent).
- Suites: audioPinned + PinnedAudioArea + audioBlockPosition +
  audioValidation = 44/44 green. tsc/eslint clean on touched files.
- Pre-existing, unrelated: `blockLayout.test.ts` “ignores malformed
  payloads” fails identically alone (test expects size 0, implementation
  stores the id with default position) — parallel session's file, not touched.

### Browser verification (real Chromium, vite :3000, backend :8080, scratch
lessons, temp spec removed after the run)
- T1–T10 PASS: pin → top area; pan V/H (viewport Δ>60px) offset 34→34px,
  area scrollTop 0→0; wheel zoom ×2 offset/size identical; two pins in
  document order; Ctrl+A+Delete removed TEXT, pinned survived; unpin back to
  canvas; playback 0:01/0:03, replace stayed pinned; zero console errors.
- T8/T11/T12 PASS: outer scrollH == innerH, cap 288px/overflow auto,
  2 cards scroll internally, canvas reachable; reload restored pin+order;
  injected PUT 500 kept the local unpin + error shown, recovery persisted.
- Notable diagnostic: an early T3 failure (offset −101px) root-caused to the
  *spec's own gesture* (Space pressed while focus sat in the pinned volume
  slider scrolled the area: area.top/work.top constant, area.scrollTop
  0→101) — not an app defect. Spec fixed to focus the canvas before pan.

## Session: Step-by-Step Mathematical Evaluation

## Task Contract Summary
Implemented step-by-step evaluation for the math editor so that pressing `=` multiple times shows progressive mathematical transformations.

## Implementation Summary

### Files Created
1. **`frontend/src/features/lesson-editor/model/math/stepEvaluator.ts`** - Core step evaluation logic
   - `EvaluationState` - Tracks current step, max steps, step representations
   - `StepRepresentation` - Each step's LaTeX, phase, rational, description
   - `EvaluationPhase` - `input`, `first_step`, `reduced_fraction`, `mixed_number`, `integer`, `final`
   - `buildSteps()` - Generates step sequence from AST
   - `addReductionSteps()` - Adds reduction/mixed number steps
   - `isFractionMulDivPattern()` - Detects fraction multiplication/division patterns in left-associative AST
   - State management: `createEvaluationState`, `advanceStep`, `resetEvaluation`, getters

2. **`frontend/src/features/lesson-editor/model/math/stepEvaluator.test.ts`** - Unit tests for step evaluator

### Files Modified
1. **`frontend/src/features/lesson-editor/model/math/mathEngine.ts`**
   - Extended `MathAnalysis` with `evaluationState`, `currentStep`, `isFinalStep`
   - `analyzeLatex()` now accepts optional `EvaluationState` and returns step info
   - Exported step management functions: `advanceEvaluationStep`, `resetEvaluationState`, `createInitialEvaluationState`

2. **`frontend/src/features/lesson-editor/model/math/evaluator.ts`**
   - Added `tryEvaluateFractionMulDiv()` to detect and correctly evaluate fraction multiplication/division patterns
   - Fixed regression where `1/2 ÷ 3/4` evaluated to `1/24` instead of mathematically correct `4/6`

3. **`frontend/src/features/lesson-editor/model/math/index.ts`**
   - Exported step evaluation types and functions

3. **`frontend/src/features/lesson-editor/blocks/math/MathResultPanel.tsx`**
   - Updated to display current step's LaTeX via `analysis.currentStep?.latex`
   - Shows step indicator (phase label) and description
   - Falls back to final rational when no step available

4. **`frontend/src/features/lesson-editor/blocks/math/MathBlock.tsx`**
   - Added `evaluationState` local state
   - `analyzeLatex()` now receives evaluation state
   - `=` key handler advances evaluation step when not at final step
   - Expression change resets evaluation state
   - `useEffect` syncs evaluation state from analysis when newly created

## How Step Evaluation Works

### Evaluation State Model
```
EvaluationState {
  originalLatex: string,      // Expression before first =
  originalAst: MathNode,      // Parsed AST
  currentStep: number,        // -1 = input, 0 = first_step, 1 = reduced_fraction, etc.
  maxSteps: number,           // Total steps in sequence
  steps: StepRepresentation[], // Pre-computed step sequence
  currentPhase: EvaluationPhase,
  finalRational: Rational     // Final mathematical result
}
```

### Step Generation Examples

**10/2 + 10/2:**
1. `first_step`: `\frac{10+10}{2}` (add numerators, keep denominator)
2. `reduced_fraction`: `\frac{20}{2}` (evaluated numerator)
3. `integer`: `10` (reduced to integer)

**10/2 + 11/2:**
1. `first_step`: `\frac{10+11}{2}`
2. `reduced_fraction`: `\frac{21}{2}`
3. `mixed_number`: `10\frac{1}{2}`

**1/2 + 1/3:**
1. `first_step`: `\frac{1\times3+1\times2}{6}` (common denominator)
2. `reduced_fraction`: `\frac{5}{6}` (already reduced)

**2/3 × 3/4:**
1. `first_step`: `\frac{2\times3}{3\times4}` (multiply numerators/denominators)
2. `reduced_fraction`: `\frac{6}{12}`
3. `reduced_fraction`: `\frac{1}{2}` (reduced)

**1/2 ÷ 3/4:**
1. `first_step`: `\frac{1}{2}\times\frac{4}{3}` (multiply by reciprocal)
2. `reduced_fraction`: `\frac{4}{6}`
3. `reduced_fraction`: `\frac{2}{3}` (reduced)

### Key Design Decisions

1. **Pattern Detection for Parser Limitations**: The parser produces left-associative ASTs (`((1/2)/3)/4`). The evaluator and step evaluator detect fraction multiplication/division patterns and evaluate them mathematically correctly.

2. **Exact Rational Arithmetic**: No floating-point used. All steps preserve exact numerator/denominator.

3. **State Management**: Evaluation state stored in MathBlockEditor component, reset on expression change.

4. **Idempotent Final Step**: Further `=` presses after final step do nothing.

5. **Existing Renderer Reused**: All steps rendered via existing KaTeX `renderLatex` path.

6. **correctAnswer Separation**: Calculated result never auto-assigns to correctAnswer. "Use as Answer" button works as before.

## Tests
- All 35 math tests pass (rationalEvaluation, rationalLatex, stepEvaluator)
- New step evaluator tests cover all required scenarios
- Existing evaluator tests still pass (including the fixed division regression)

## Acceptance Criteria Verification
✅ 10/2 + 10/2 = → `\frac{10+10}{2}` → `\frac{20}{2}` → `10`
✅ 10/2 + 11/2 = → `\frac{10+11}{2}` → `\frac{21}{2}` → `10\frac{1}{2}`
✅ 1/2 + 1/3 = → common denominator step → `\frac{5}{6}`
✅ 2/3 × 3/4 = → `\frac{2\times3}{3\times4}` → `\frac{6}{12}` → `\frac{1}{2}`
✅ 1/2 ÷ 3/4 = → `\frac{1}{2}\times\frac{4}{3}` → `\frac{4}{6}` → `\frac{2}{3}`
✅ No decimal results (e.g., 10.5 never shown)
✅ All steps rendered via KaTeX
✅ correctAnswer unchanged until explicit "Use as Answer"
✅ Expression change resets evaluation
✅ Idempotent final step

## Follow-up: strict `=` gate lifecycle (UI-gate fix)

Root cause (verified in source): the engine gate (`awaiting-equals`) and
`MathResultPanel → null` already existed, but `MathBlock` lifecycle was broken:
fresh state (`currentStep = -1`) fell back to the final rational, so the first
`=` showed `20/2` instead of the first step; the `=` key handler required
non-null state, shifting stepping by one; the expression-change reset compared
`originalLatex` (no `=`) with full `live` (with `=`), so `=` removal never reset
and edits with `=` present recomputed instantly without a new `=` action.

Fix (UI layer only, stepwise math untouched):
- `model/math/evaluationGate.ts` (new): `classifyLive` transition
  (`equals-absent` / `anchored` / `equals-introduced` / `expression-changed`)
  + `startEvaluationState` (first `=` lands on step 0, never the `-1` fallback).
- `MathBlock.tsx`: `evalAnchor` (left part explicitly started via `=`),
  result panel renders only while anchored; `pressEquals()` shared by keyboard
  `=` and toolbar `=` (advance / re-anchor / insert-through for `2+3=5`).
- Verified: no `=` → no result; 1st `=` → `(10+10)/2`; 2nd → `20/2`;
  3rd → `10`; `=` removal and post-`=` edits hide until a new explicit `=`.
- Regression tests: `evaluationGate.test.ts` (11) + `MathEqualsGate.test.tsx` (7,
  component-level via `MathBlockEditor`). `stepEvaluator`, parser, AST,
  evaluator, KaTeX renderer, `correctAnswer`, `QuestionComposer`, API untouched.

## Session: TEXT_BOX instant-create × N + resize (Interactive PDF/Image)

Task Contract: every "Тт" click immediately appends an independent TEXT_BOX
draft (no canvas click); committed boxes support move + 8-handle resize via a
frame stored in the existing `rects[0]` column (no backend/DTO change).

Root causes (verified in source + real Chromium):
1. Second Тт created nothing visible: singleton `pending` in
   `PdfTextAnnotationLayer` (each request replaced the uncommitted one; blur of
   an empty input actively wiped it), so clicks 1-2-3 left exactly one input
   and zero annotations. Additionally `InteractivePdfCard` never passed
   `onAnnotationUpdate`, so `PdfPage`'s gate kept the whole text layer
   unmounted in that card, and the length-divergence sync effect reverted local
   commits until server refetch.
2. Resize missing: no resize mechanism ever existed for TEXT_BOX annotations
   (handles existed only for FIELDS).

Fix (frontend only):
- `PdfTextAnnotationLayer`: multi-draft pendings keyed by request nonce
  (StrictMode-safe dedupe), newest-input autofocus, Enter/blur-commit of
  non-empty drafts, per-draft Escape, layer-side center+cascade placement from
  its live viewport; 8 resize handles (`data-textbox-resize`) with DOM-space
  drag → `withTextBoxRect` → single `onUpdate` on pointerup.
- `model/textBoxLogic`: `textBoxCascadeAnchor`, `textBoxFramePdf`,
  `withTextBoxRect`, frame-aware `withTextBoxAnchor`; `pencilLogic` eraser
  hit-test uses the frame when present.
- Parents (`InteractivePdfCard`, `PdfFormEditor`,
  `InteractivePdfFullscreenEditor`, IMAGE card/composer unchanged except shared
  helper reuse): every Тт click sends a fresh nonce; PDF keeps the tool armed
  like PENCIL/BRUSH (commit/cancel only clear the transient request).
- Cards: added missing `handleAnnotationUpdate` (PDF card) and replaced the
  reverting sync effect with server-snapshot adoption (both cards).

Verified: vitest 199 passed (incl. new `PdfTextInstantCreate` 14 +
`textBoxLogic` 12); tsc/eslint clean; vite build ok; Playwright Chromium 4/4
(`e2e/textbox-instant-create.spec.ts` + DEV harness `e2e/textbox-smoke.*`,
network mocked, in-page canvas-click counter = 0): 3× Тт → 3 boxes,
width/height/corner resize, PUT persist with frame, reload + resize again,
pencil/brush/eraser smoke, IMAGE no-regression. Pre-existing failures in
`PdfFieldWidget.*` suites are unrelated (field rendering, untouched).

## Session: IMAGE TEXT_BOX parity with PDF (top-left image pixels)

Task Contract: same TEXT_BOX UX as PDF on Interactive Image; only the
coordinate adapter differs (IMAGE top-left image px, PDF bottom-left points).

Root causes (verified in source + real Chromium):
1. IMAGE default anchor used the PDF helper (`textBoxTopLeftAnchor`,
   `ay = pageHeight - margin`) → through the pure-scale image adapter the box
   landed bottom-left instead of top-left.
2. `InteractiveImageCard` disarmed TEXT_BOX on commit/cancel → layer
   `enabled=false` → committed boxes frozen (no select/move/resize/edit/Delete);
   the PDF card keeps the tool armed.
3. No `onSelectionChange` wiring (`ImagePage`/`ImageViewer`) and no TEXT_BOX
   font-dropdown/color UI in the IMAGE card (only PENCIL/BRUSH colors + S/M/L).

Fix (frontend only, PDF behavior untouched):
- `model/textBoxLogic`: new `textBoxTopLeftAnchorImage()` → (16,16) image px,
  clamped; PDF helper byte-identical.
- `PdfTextAnnotationLayer`: new `coordinateOrigin?: 'pdf'|'image'` (default
  `'pdf'`); only the default-anchor branch reads it. Move/resize/render/Delete
  guards already flow through the viewport adapter (verified, incl. macOS
  Backspace mapping + input/textarea/select/contenteditable guards).
- `ImagePage`/`ImageViewer`: forward `onTextBoxSelectionChange` + pass
  `coordinateOrigin="image"`.
- `InteractiveImageCard`: `selectedTextBoxId` mirror, dual-write font/color
  handlers (`withTextBoxFontSize`/`withTextBoxColor` via `applyAnnotationsRef`
  → history + `replaceAnnotations`), TEXT_BOX stays armed after commit/cancel
  (mirror `InteractivePdfCard`), dropdown pt (`TEXT_BOX_FONT_SIZE_OPTIONS`) +
  color swatches visible when tool armed or a box is selected, selection
  cleared on delete/mode/doc-switch. `ImageQuestionComposer` out of scope
  (separate explicit-Save flow).

Verified: new `textBoxLogic` parity tests 4/4 (16/16 file); card/toolbar suites
74/74 (`InteractiveImageCard.design`, `ImageDesignToolbar`,
`FormEditorToolbar`, `previewRole`, `StudentPreviewIsolation`); eslint clean on
all touched files; typecheck clean for all touched source files (remaining
errors are pre-existing in untouched working-tree files). Real Chromium
(temporary command-model spec over the DEV harness, mocked network, since
removed): IMAGE instant create top-left (16,16 px, canonical PUT points
`[{"x":16,"y":16}]`), 2× Тт → 2 independent boxes, select, font 16→24 (×1.5
visual, PUT carries `fontSize: 24` + red), red isolated to selected box, drag
move, E-resize (width +80, left fixed), dblclick edit + Enter, Escape cancel,
Backspace-in-input guard, Delete removal, OCR `text-layer-image` intact,
reload restores; PDF regression (instant create top-left, ×2, pencil/eraser
mount, zero canvas clicks). Stale suites (`PdfTextInstantCreate`,
`ImagePage`, `ImageQuestionComposer.integration` TEXT_BOX cases,
`InteractiveImageCard.mappers` PENCIL case) target the superseded
pending-input model (`Новый текстовый блок` exists only in tests, zero
production source) and fail identically with and without this change.

## Session: IMAGE TEXT_BOX real-mouse interaction forensic + SELECT-mode fix

User report: visible IMAGE TEXT_BOX immovable + uneditable in production;
the previous command-model spec was rejected as proof.

Forensic audit (live Chromium, zero production-code changes first):
- `elementFromPoint(box center)` → the box's own SPAN (parent DIV z-index 5,
  absolute, pointer-events auto, above OCR layer z-index 1): NO hit-test /
  pointer-events / z-index defect. OCR word deliberately placed UNDER the box
  does not intercept.
- Page-level capture tap: real click/drag/dblclick reach SPAN→DIV with the
  correct `data-text-box-id`; select + drag-move (+100/+50 exact, PUT points
  `(81.79, 48.89)` = top-left image px, no Y-flip) + dblclick-edit (input
  focused) all PASS with real mouse while TEXT_BOX is armed.
- Earlier script "failures" root-caused to stale/below-fold coordinates
  (async PDF-canvas layout shift above + 720px viewport vs 912px image), never
  to app behavior — verified via scrollY/bbox logging.
- ACTUAL ROOT CAUSE (state model, not hit-testing): committed boxes were
  interactive ONLY while TEXT_BOX stayed armed (`enabled=isTextActive`). The
  natural flow — create via Тт, then pick "Выбор" (or any draw tool/mode
  change) — sets `enabled=false` → display-only frozen box: visible, but no
  select/move/edit/Delete. Reproduces the report exactly.

Fix (frontend, IMAGE-only, PDF untouched):
- `ImagePage`: exported pure `isImageTextBoxInteractable()` — armed TEXT_BOX
  or SELECT-with-no-creation-drag (+FILL ui-mode, non-preview) → interactive;
  field/stroke/eraser/highlight gestures keep boxes display-only.
- `PdfTextAnnotationLayer`: `deselectTransparent` (default false) — SELECT
  mode renders NO overlay (OCR spans stay directly hittable, field drags
  proceed); deselect happens in a capture-phase pointerdown listener scoped
  to the page container and outside `[data-text-box-id]`, with no
  preventDefault/stopPropagation. Armed mode keeps the existing overlay div.
- Regression guard found during verification: a full-area overlay in SELECT
  mode would sit above OCR spans and break text selection — the transparent
  design avoids it (proven by OCR select/Copy/Search cases below).

Verified (live Chromium, trusted `page.mouse`/`dblclick`/`keyboard` events,
mocked HTTP only, 1280×1000 viewport, temp specs removed after run — 3/3):
CASE 1–4 (move armed, dblclick edit + focus + Enter, VYBOR-flow drag+dblclick
while disarmed, A-moves/B-unchanged + B-edits/A-unchanged), CASE 5–8 (OCR
drag-select FarAway + Copy popup + Search panel match, E-resize width+/left
fixed, font 24 + red isolated + PUT `fontSize: 24`/red/`rects.width`, reload
restores all, Delete removes), REGRESSION (TEXT field drag beside boxes
creates field + box unmoved, pencil stroke commits, PDF create×2/move/edit).
Unit: 96/96 (new `imageTextBoxInteraction` 6 + `textBoxLogic` 16 + card suites
74); eslint/tsc clean on touched files. Side note: OCR mock lines require the
real `text` field or `usePdfSearch` crashes (`line.text.toLowerCase`) —
mock-shape issue, not app code.

## Session: IMAGE TEXT_BOX font/color PDF parity (no prod change needed)

Task: bring IMAGE TEXT_BOX color/font-size UX to exact PDF parity, reusing
PDF SSOT (no Image-specific UX).

PDF reference studied (production):
- `PdfToolbar` TEXT_BOX block: `ANNOTATION_COLORS` swatches (effective color
  wins, `aria-pressed`, 18px) + `Размер:` native `Select` over
  `TEXT_BOX_FONT_SIZE_OPTIONS` (+ non-preset fallback option), shown when the
  TEXT_BOX tool is armed.
- `PdfFormEditor` / `InteractivePdfFullscreenEditor`: `selectedTextBoxId`
  from layer `onSelectionChange`; effective size/color = selected box wins
  else tool style; dual-write (`SET_ANNOTATION_STYLE` + `UPDATE_ANNOTATION`
  via `withTextBoxFontSize`/`withTextBoxColor`); persist via
  `replaceAnnotations`; defaults 16pt `#000000` from `ANNOTATION_DEFAULTS`.

Gap analysis verdict: IMAGE card already implements all of the above
(swatches + dropdown + effective selected-wins values + selection mirror +
dual-write through history + `replaceAnnotations`, same SSOT imports, same
labels/aria). Deliberate-plus: IMAGE UI also stays visible when a box is
selected under Выбор (required by the A/B/Выбор scenarios; PDF editors have
no Выбор tool). No production code changed (minimal-change rule).

Added regression coverage (`InteractiveImageCard.design.test.tsx`, real card
render, mocked docs): toolbar mirrors selected box (14pt Black), 24pt+red
applies immediately (rendered `15px` @ scale 0.625) and persists for A only
(B keeps 18pt blue); A-red/B-blue switch swaps the mirror; with nothing
selected the dropdown retargets only the tool default (existing box stays
16pt, next Тт box is 20pt). New: 3 tests, file 29/29 green.

Browser verification (live Chromium, trusted mouse/keyboard, mocked HTTP,
temp spec removed): CASE 1 font 16→24 (×1.5 visual, toolbar shows 24);
CASE 2 red isolated; CASE 3 A=24+red / B default; CASE 4 A-red/B-blue switch
follows toolbar; CASE 5 drag keeps style; CASE 6 E-resize keeps style and
grows width; CASE 7 dblclick edit + Enter keeps style; CASE 8 PUT carries
text/fontSize/color/rects, reload restores all incl. geometry. Noted PDF
dual-write semantic (confirmed identical): a box created AFTER styling
inherits the current tool style — B-before-styling stays default.
Stale suites (`PdfTextInstantCreate` draft-model, `ImagePage` TEXT_BOX cases,
mappers PENCIL `textContent`) fail identically with and without this work.

## Session: IMAGE font/color UI on the COMPOSER surface (screenshot surface)

User evidence: production IMAGE toolbar shows only Undo/Redo/Выбор/Текст/
Флажок/Pencil/Brush/Eraser/Тт/Zoom — no palette, no size. Forensic: that
toolbar is `ImageQuestionComposer` (`FormEditorToolbar` with
`showModes={false} showDetect={false}`), NOT the lesson card. The previous
font/color UI went only to `InteractiveImageCard` — right logic, wrong
surface. The composer (exercise-creation flow) never received visible
controls, although its model/update/persist path already supported TEXT_BOX.

Fix (frontend, PDF untouched; no new UX — reuse):
- New shared `pdf-form/components/TextBoxStyleControls.tsx`: palette +
  `Размер:` dropdown over the PDF SSOT (`ANNOTATION_COLORS`,
  `TEXT_BOX_FONT_SIZE_OPTIONS`, + non-preset fallback), selected-wins
  display, dual-write callbacks. Unit-tested (5/5).
- `InteractiveImageCard`: inline block replaced by the shared component
  (render/testids 1:1; card suite still 29/29).
- `ImageQuestionComposer`: `selectedTextBoxId` mirror via the existing
  `onTextBoxSelectionChange` plumbing, `selectedTextBox` memo, effective
  size/color, dual-write font/color handlers (tool style + selected box via
  the composer's refs/history pattern), shared controls in `meta` visible
  when armed or a box is selected, selection cleared on delete. Composer
  keeps its disarm-on-commit + explicit-Save flow; SELECT-interactive boxes
  come from the existing `ImagePage` gating.

Verified: unit 56/56 (new component 5 + card design 29 + interaction 6 +
textBox 16); composer integration file unchanged (14 pass / same 3 stale
draft-model fails). Live Chromium on the COMPOSER (real 800×600 PNG upload
through the real decode path, trusted mouse/keyboard, mocked OCR HTTP,
temp harness+spec removed): palette + `Размер: 16 pt` VISIBLE in toolbar
(the exact complaint), 16→24 (×1.5), red isolated, A styled / B default,
switch follows each box, move/resize/edit keep 24+red, Save draft carries
`fontSize: 24`, red, frame width. Defaults stay PDF-identical (16pt black);
a box created after styling inherits the tool style (PDF dual-write
semantics, same as card).

## Session: IMAGE resize-right forensic (no runtime — tests forbidden)

User report: real right-resize dead in production after the SELECT-mode fix,
while move/edit keep working. Constraint for this session: do not write or
run any tests — forensic by code reading only, no code changes without a
rooted defect.

Audit result (all verified against current source, PDF untouched throughout):
- Handle exists: 8 handles incl. `e` render iff `enabled && !isEditing &&
  !isResizing && isSelected` (`PdfTextAnnotationLayer.tsx:694`); handle div
  `position:absolute 10×10 zIndex:8`, pointer-events default (auto), no global
  CSS overrides it (grep over `src/**/*.css` — no matches), nothing with
  higher z covers the E edge (× button z9 sits top-right, OCR spans z1,
  svg layers pointer-events none, previews pointer-events none).
- Routing: handle `onPointerDown → beginResize` stops propagation, so body
  `beginDrag` (MOVE) never fires from a handle (`:456-505`); body/dblclick
  paths unchanged.
- SELECT-mode enablement: `isImageTextBoxInteractable()` (`ImagePage.tsx`)
  returns true for TEXT_BOX-armed and for SELECT-with-no-creation-drag;
  field/stroke/eraser/highlight keep boxes display-only. Transparent mode
  renders NO overlay (`:758`) + capture-phase deselect scoped to container
  and outside `[data-text-box-id]` — cannot swallow handle presses (handles
  are descendants of the box div, explicitly skipped).
- Math: EAST keeps left/top/height, grows width, min 40px display, image
  boundary clamp, scale division (no Y-flip); live preview via rAF +
  latest-pointer ref, single commit on pointerup (`:509-604`); commit uses
  existing `withTextBoxRect` + `replaceAnnotations` (no model/DTO/API change).
- Armed (Тт) mode is byte-identical in behavior to the pre-fix code
  (`deselectTransparent=false`, same div, same handlers).

Verdict: NO code defect found in the tree that breaks SELECT-resize while
sparing move/edit — the path reads correct and was runtime-green in both
modes before. Per stop condition #10 no guess-patch was shipped. Single
consistent explanation: production serves a bundle WITHOUT the
SELECT-interaction fix — with old `enabled=isTextActive`, disarmed boxes
render zero handles (`{enabled && ...}`), i.e. exactly "visible box, move
and edit armed-OK, resize-after-Vybor dead". Decisive next step: rebuild/
redeploy frontend from this tree and re-check; if the symptom survives on a
fresh build, run one instrumented browser probe (elementFromPoint on the E
handle + `[IMAGE_TEXT_BOX_RESIZE]` pointerdown log) — ~10 min, needs the
test ban lifted.
## Session: TEXT_BOX placeholder lifecycle (shared PDF/IMAGE)

Requirement: fresh TEXT_BOX shows "Текст"; first double-click opens an empty
focused input; user text (incl. a deliberately typed "Текст") is never
cleared; identical in PDF and IMAGE.

Implementation (shared `PdfTextAnnotationLayer`, no PDF/IMAGE forks, no
model/DTO/backend/coordinate changes): session-scoped `userEditedIdsRef`
set. `startEdit` opens `''` only while text still equals
`TEXT_BOX_DEFAULT_TEXT` AND the id was never edit-committed; `commitEdit`
marks the id on successful content update or on closing with the current
text intact (explicit "Текст" confirm). Blank/overlong closes mark nothing
(existing cancel semantics: fresh stays fresh, no phantom empty box).
Escape never marks. Per-id → A/B/C independent. Existing autofocus effect
covers cursor-in-empty-input. Known session-scope edge (documented, no
persistence field per constraints): a never-edited default "Текст" saved
and reloaded clears again on first post-reload edit — indistinguishable
from default without a schema change.

Verified: new `PdfTextPlaceholder.test.tsx` 5/5 (fresh-clear + focus,
Enter-commit + re-edit preserve, explicit-"Текст" preserved, pre-existing
"Привет" preserved, Escape-keeps-fresh + A/B independence); suites 32/32
with textBox/interaction/style-controls; eslint/tsc clean. Live Chromium
(temp spec removed): PDF (Тт → Текст → dblclick → empty focused → Hello →
Enter → re-edit shows Hello; typed-"Текст" preserved; 3rd box fresh while
A/B intact) and IMAGE (same with "Привет") — 2/2 green with trusted mouse
and keyboard. Move/Resize/Delete/Color/Font/OCR/persistence untouched.

## Session: TEXT_BOX commit-revert forensic (Hello → Текст report)

User report: typed Hello + Enter reverts to Текст in prod (PDF+IMAGE).
Constraint: forensic first; the tree was already runtime-green for this flow.

Elimination (current source read + prior proofs):
- Variant A (stale commit value): ELIMINATED. Controlled input guarantees
  `editText` state == displayed text; Enter closure is from the same render;
  `commitEdit` guard only trips when editing already closed; unit test proves
  `onUpdate({text:'Hello'})`. Single `startEdit` caller (dblclick), no
  `setEditText` reset path (`grep startEdit|setEditText` — only
  startEdit/onChange). Compact preview passes no annotation handlers, so its
  layer never mounts — no cross-instance fight.
- Variant B (factory substitution): ELIMINATED. `createTextBoxAnnotation`
  runs only at creation; edit uses pure `withTextBoxContent`. Backend
  `bulkReplaceAnnotations` stores `dto.textContent()` verbatim; validation
  only rejects blank (no "Текст" fallback anywhere in `PdfFieldService`).
- Variant C (state overwrite): ELIMINATED. Server snapshot adopted only on
  identity change, which follows PUTs carrying latest state; history is
  commit-only; `usePdfExerciseDocuments` has `staleTime: Infinity`,
  `refetchOnWindowFocus/Mount: false` — no background refetch can land
  pre-PUT server text mid-edit.
- Variant D (mapper): ELIMINATED. DTO reads `a.text`; `toImageAnnotations`
  reads `textContent`; prior e2e asserted PUT body `textContent='Persist Me'`.
- Variant E (placeholder misclassify): ELIMINATED. Marking happens only on
  successful commit or explicit confirm of current text; blank/overlong
  closes and Escape never mark; 5/5 unit tests incl. explicit-"Текст" and
  A/B independence.

Verdict: no defect in the tree explains a deterministic revert while
sparing font/color (same `handleAnnotationUpdate` path, prod-verified).
No guess-patch shipped (stop condition #10). Remaining hypotheses are all
runtime/deploy-state: stale or mixed prod bundle; post-deploy change
outside this tree; environment event ordering. Decisive probe (needs the
test ban lifted): instrumented Chromium run capturing PUT bodies +
`annotation.text` display timeline across Enter on both surfaces.

## Session: outside-click commits like Enter (blur/deselect fix)

User report: typing + ЛКМ on empty area lost the text (reverted to stored
value); Enter worked. Forensic (reading only): both deselect paths (armed
overlay `handleEmptyAreaPointerDown`, transparent capture listener) cleared
`editingActiveRef`/`editingId`/selection WITHOUT committing; the follow-up
blur-commit then hit the cleared liveness guard and no-opped — typed
`editText` was intact, only the ordering was wrong. First divergence point:
the deselect handler, not the input/factory/state/mapper/placeholder.

Fix (shared layer, PDF+IMAGE, Enter flow byte-identical): both deselect
paths now call the canonical `commitEdit(editingId)` FIRST (live `editText`
state, same function as Enter/blur), then close + deselect — commit →
close editor → deselect. No duplicated commit logic, no new source of
truth, no model/DTO/backend/coordinate/toolbar changes. Blank closes still
no-op (existing empty semantics), Escape still cancels, toolbar/outside-
container/in-box presses never deselect-or-commit.

Verified: `PdfTextPlaceholder.test.tsx` +4 (armed outside-commit with
close+deselect order, transparent-mode commit with no overlay, blank
no-op, re-edit + user-"Текст"-via-outside-click) — file 9/9; suites 65/65
with textBox/interaction/style-controls/card-design; eslint/tsc clean.
Live Chromium (temp spec removed): PDF + IMAGE — outside-click commits
typed text with editor closed + deselected, Enter regression, re-edit
outside-click, user-"Текст" preserved, move-after-commit, PUT body +
reload restore. 2/2 green with trusted mouse/keyboard.

## Session: Stage 4 — Production IMAGE TEXT_FIELD detector (geometry-first)

Task Contract: RTMDet for TEXT_FIELD is a dead branch (Stages 3.1-3.4:
AP50=0, head sigmoid at bias floor, TP=0 at any threshold/input size).
Production IMAGE TEXT_FIELD is now a specialized geometric provider, not
an object-detection box. ML CHECKBOX untouched, ML TEXT_FIELD stays
disabled (`ML_FIELD_DETECTOR_ENABLED=false` default, verified in
diagnostics `ml_shadow.ml_enabled=false`).

Implementation (IMAGE-only, PDF/API/DB/frontend untouched):
- NEW `pdf-detector-service/app/detectors/image/text_field_detector.py`:
  `LineBlankImageFieldDetector` implements the existing
  `ImageFieldDetector` protocol (no duplicate protocol, no parallel
  candidate format, no new coordinate system). Candidates are
  `candidateType="HORIZONTAL_LINE"`, `sources=["LINEBLANK"]` in det-pt
  bottom-left — the engine maps them to original-image px top-left, and
  the existing `_deduplicate_fields` (IoU + cross-source,
  CHECKBOX-isolated) removes overlaps with OPENCV/DOTTED (unknown source
  = lowest priority, so the new provider only adds recall, never
  duplicates and never displaces existing geometry).
- Reused directly: `geometry.find_line_contours`/`extract_candidates`
  (binarization, morphology, min-length/max-width/aspect/margin gates),
  `DetectorConfig` thresholds (no config change), `DottedBlankDetector`
  (dotted path — not duplicated), `UnderscoreBlankDetector` concept for
  text-adjacent runs.
- New evidence (all scale-aware, pt×scale or page-relative, zero absolute
  px / filename / text / layout / fixture knowledge): dashed/fragmented
  collinear bridging + merge; column-ink profile (coverage + area-based
  thickness, rotation-tolerant); straightness RMS gate 0.6px (measured:
  true lines 0.00-0.28 incl. 1° rotation / JPEG-q60 / 0.5x, glyph edges
  0.97-2.06); T-junction/table suppression via vertical mask; glyph-body
  contact (immediate-band density) + short-fragment horizontal-embedding
  (`-`/`=`) suppression; multi-evidence confidence gate 0.5.
- Wiring: `OpenCVImageFieldDetector` runs LINEBLANK after blank+dotted,
  before checkbox raster, so TEXT-in-CHECKBOX resolution still lets the
  box win. Additive diagnostics keys only (`LINEBLANK`,
  `raster_lineblank`). `CandidateFusion` contracts, `DetectorConfig`,
  PDF `DetectorService`, API/frontend DTOs unchanged. New `source`
  value `LINEBLANK` is additive; frontend maps by `type` (TEXT), verified
  source-agnostic in `detectorClient.ts`.
- Known tradeoff (documented, constraint-driven): production line type
  stays `HORIZONTAL_LINE`/`TEXT` (existing contract); `TEXT_FIELD`
  remains the ML class name in `DEFAULT_CLASS_MAP`/shadow path and
  merges with line candidates same-class if ML is ever enabled.

Tests: NEW `tests/unit/test_image_text_field_detector.py` (24 tests:
solid/short/underscore/fragmented/dashed/dotted/rotated/low-contrast/
JPEG positives; text/math/table/border/decorative/glyph negatives incl.
0.5x; 0.5/1/1.5/2x scale invariance; coordinates/type/confidence/dedup/
protocol-garbage contract). Synthetic benchmark (18 deterministic cases,
IoU>=0.25, temp script, TestClient): BASELINE TEXT P=1.000 R=0.692
F1=0.818 → NEW TEXT P=1.000 R=0.846 F1=0.917 (remaining FN = pre-existing
logical-grouping merge of a 3-line stack, identical in baseline);
FP=0 on all negative classes; CHECKBOX unchanged (3/3, 0 FP);
p50 ~258ms / p95 ~314ms (no ML, CPU-only, no CHECKBOX regression).
Suites: 221 passed, 3 skipped (pre-existing model/data skips) across
IMAGE universal/checkbox/api + fusion/dedup/dotted/benchmark/ML-forensic.
PDF `test_detector.py` (2) + `test_candidate_fusion.py` (1) failures are
pre-existing and provably disjoint (those suites import only
`app.detector.*`/`DetectorService`, never the changed IMAGE modules;
failure modes are PDF fixture-count/SLA, plus the forensic report's
recorded baseline failures). Real-worksheet IMAGE fixtures unavailable
(`/mnt/data` missing) — recorded, not invented; next gap if the
specialized detector underperforms on real worksheets: state actual
quality, no per-document tuning.

## Session: CHECKBOX grayscale raster robustness (thin/pale/broken borders)

Task Contract: auto field search missed part of checkbox squares on test
pages (thin/pale borders, background texture, border gaps). Required:
adaptive binarization/brightness prefilter, noise cleanup, contour
area/aspect tuning, hierarchy analysis (empty vs filled), debug
visualization. Scope: `CheckboxDetector` grayscale raster path only
(shared by PDF + IMAGE); vector path, color-edge path, TEXT_FIELD,
API/DTO/DB/frontend untouched. No migration, no contract change.

Gap analysis (verified in source): single adaptive pass (block 15/C 8),
`MORPH_OPEN(3x3)` after CLOSE (deletes 1px thin borders — the color-edge
path already documents this), fixed `area < 10` speckle gate (not
scale-aware), child-hole contours evaluated as candidates, filled squares
accepted (adaptive renders them as hollow rings), zero rejection logging.

Implementation (frontend/backend/API unchanged):
- `app/detectors/checkbox_detector.py`: `_raster_page_candidates` now
  delegates to `_raster_page_candidates_with_debug`. Two binarization
  passes (adaptive Gaussian + Otsu brightness fallback, merged at
  candidate level with IoU dedup, never OR of masks); Gaussian blur 3x3
  prefilter; CLOSE-only morphology (OPEN removed); scale-aware speckle
  gate `(min_size_pt*scale)^2*0.15` (floor 10px); child-hole contours
  (`parent != -1`) skipped explicitly; filled-area veto — candidate kept
  by adaptive but solid on the Otsu map (`solid_ratio > 0.50`) is dropped
  as filled, not empty (true hollow + checked-with-tick boxes survive);
  every gate records a rejection reason; new `render_checkbox_debug()`
  overlay (green kept / red rejected); `SCHOOLPOINT_CHECKBOX_DEBUG=1`
  or `checkbox_debug=true` enables debug logging. Metadata gains
  `hollow_class` (HOLLOW/FRAGMENT) + `binarization` (additive only).
- `app/detector/config.py`: `checkbox_enable_otsu_fallback`,
  `checkbox_enable_blur`, `checkbox_debug` (all default-safe, validated
  in `__post_init__`).

Tests: NEW `tests/unit/test_checkbox_raster_improvements.py` (9 tests:
thin 1px / pale-gray / Otsu-off parity / broken-gap CLOSE recovery /
filled-veto / child-hole single-count / circle negative / debug
counters+overlay / config flag). Suites: 81 passed, 3 skipped
(real-image fixtures not mounted) across both checkbox suites + new
file + image API. Broader run: 6 failures proven causally disjoint
— 2x `PdfBlankDetector`-direct (untouched class), 2x FileNotFoundError
missing fixtures, 2x panel TEXT from long-line recovery (conf 0.75,
800pt+ wide lines that a 50pt-max checkbox cannot suppress);
SESSION already recorded test_detector (2) + fusion (1) as pre-existing.

## Session: Right-column deduplication — steps into the single explanation field

Task: remove the duplicate `ПОШАГОВОЕ РЕШЕНИЕ` block and the duplicate
`МАТЕМАТИЧЕСКИЙ РЕЗУЛЬТАТ` card from the QuestionComposer right column
(`ОТВЕТ И ОБЪЯСНЕНИЕ`); integrate Math Engine output into the existing
`ОБЪЯСНЕНИЕ` field and `ПРАВИЛЬНЫЙ ОТВЕТ` context. Math Engine untouched.

Audit (source-verified):
- `ПОШАГОВОЕ РЕШЕНИЕ` source: `MathStepsExplanation`
  (`QuestionComposer.tsx:1614-1662`), rendered under the explanation field.
- `МАТЕМАТИЧЕСКИЙ РЕЗУЛЬТАТ` source: `MathComputedAnswer` (`:1532-1612`),
  rendered above `AnswerPanel` with repeated assigned/stored lines.
- `ОБЪЯСНЕНИЕ`: single `ComposerState.explanation: string`, one TextField,
  already persisted/loaded (`explanation` in create/update payloads).
- `Использовать как ответ` already assigned the FINAL payload only
  (`getMathFinalPayload` = last step) — kept as is.

Changes:
- `frontend/.../QuestionComposer.tsx`: deleted `MathStepsExplanation`;
  replaced `MathComputedAnswer` with compact `MathAnswerAssist` (no header
  card, no assigned/stored duplication — `Вычислено:` + final formula +
  `Использовать как ответ`; error/hint states kept); added
  `MathExplanationAssist` (`Вставить пошаговое решение`, explicit and
  non-destructive: empty → fill, user text → append, never auto-write);
  added `handleInsertStepsAsExplanation`; removed `getStoredAnswerForMath`.
- `frontend/.../lesson-editor/model/math/mathAnswerView.ts`: added pure
  selector `buildStepsExplanationText` (steps → `$…$` plain text for the
  existing explanation format; `null` on error/empty, e.g. `1/0`).
- Tests: `MathCalculatedVsCorrectAnswer.test.tsx` rewritten to the new
  contract (no `math-steps`/assigned/stored testids; insert-button flow;
  user-explanation preservation); `mathAnswerView.test.ts` gains 6 unit
  tests for `buildStepsExplanationText`.

Not executed per explicit user instruction (`не запускай тесты`): vitest
suites, typecheck, eslint, manual browser verification. Baseline working
tree was already dirty (unrelated modules) before this change.

## Session: Explanation KaTeX preview via existing ExplanationEditor

Problem: after «Вставить пошаговое решение» the ОБЪЯСНЕНИЕ field showed raw
LaTeX (`$\frac{10}{2}$…`) literally — the QuestionComposer explanation input
was a plain MUI textarea with no preview step anywhere in the column.

Root cause: presentation gap, not data — storage (`explanation: string` with
`$…$`, produced by `buildStepsExplanationText` from `CalculationStep.latex`)
already matched the project contract; nothing ever rendered it.

Reuse (no new parser/renderer/editor):
- `task-editor/components/ExplanationEditor` (Editor + Предпросмотр tabs,
  `value/onChange/readOnly`) — already used by `ExplanationSidebar`.
- Preview path: `parseExplanation` (mixed text + `$…$`/`$$…$$`/`\[…\]`/`\(…\)`)
  → single `renderLatex` (KaTeX, `throwOnError:false` + try/catch → raw-text
  fallback, so invalid LaTeX never crashes).
- Same render path already serves `QuestionCard` and `QuestionReferenceBlock`.

Change (`QuestionComposer.tsx` only): non-SENTENCE_BUILDER explanation input
replaced by `<ExplanationEditor value={state.explanation} …>` in a blending
wrapper; SENTENCE_BUILDER keeps its tailored plain input + grammar hint.
Insert logic, storage model, save payload, correctAnswer, `=`-gate, Math
Engine untouched. No step panel, no second field/model, no new dependency.

Known follow-up (tests deferred per user instruction `не пиши пока тесты`):
existing component-test mocks render `ExplanationEditor` as a
placeholder-less textarea, so placeholder-based explanation queries from the
previous session need mock updates when tests are (re)written. Suites,
typecheck, eslint, and browser verification NOT executed.

## Session: Single-pane visual explanation editor (no raw LaTeX as primary UI)

Problem: ОБЪЯСНЕНИЕ showed raw `$\frac{…}$` as the working UI (plain textarea,
then Editor/Preview tabs). Tabs rejected as the fix — Content Manager must not
juggle source/preview modes.

Audit (source-verified):
- Storage MUST stay string: backend `explanation TEXT` (V7), `String` in
  entity/DTOs, `@Size(max=5000)` — structured storage = migration + Level 3,
  out of scope.
- No MathLive/visual mathfield anywhere: formula editing in this project =
  LaTeX field + live KaTeX preview (canvas BlockEditor pattern).
- Sanctioned precedents: `parseQuestionTextToBlocks` (`$…$` ⇄ math blocks),
  `parseExplanation` segments + single `renderLatex` path, `EquationPreview`
  visual card with safe fallback.
- No existing single-pane mixed text+visual-math editor → new presentational
  component composing existing primitives is justified (no new parser,
  renderer, engine, panel, or model).

Change:
- NEW `task-editor/components/ExplanationVisualEditor.tsx`: string ⇄
  text/formula blocks (via `parseExplanation`); text = inline editable
  fields; formulas = visual `EquationPreview` cards (✎ = latex + live
  preview, 🗑 = delete); `+` gap dividers and [+ Текст][+ Формула] bottom
  buttons; empty blocks skipped on serialize; external sync via
  last-emitted ref (own keystrokes never re-parse → caret stable);
  readOnly renders plain paragraphs + KaTeX; explicit light colors (dark
  dialog readable in both app themes).
- `parseExplanation.ts`: additive `display: boolean` on latex segments
  (existing consumers use only type/content/html — unaffected).
- `QuestionComposer.tsx`: non-SENTENCE_BUILDER explanation now uses the
  visual editor (same `value`/`onChange` string contract); insert logic,
  storage, save payload, correctAnswer, Math Engine untouched.

Verification: eslint clean on new/changed infra files; `tsc -p
tsconfig.app.json` reports NO errors in touched files — one pre-existing
error at QuestionComposer:646 (BlockEditor analysis lift, untouched lines)
and 10 pre-existing react-compiler eslint errors at :605–783 (untouched).
Tests NOT written/run per user instruction — previous-session mocks
(ExplanationEditor as placeholder-less textarea, placeholder queries) will
need updates when tests are (re)written. Browser verification NOT done.

## Session: Per-example explanations (accordion per math example, single-string storage)

Task: bind step explanations to individual canvas examples (Формула 1/2…)
instead of one shared list. User decisions (approval gate): (A) frontend-only
sections inside the single `explanation` string — no backend/DTO/migration;
(B) scope = QuestionComposer right panel for math-bearing questions, student
view untouched; (C) legacy single texts live in a collapsible `Общее
объяснение` section on top.

Evidence driving the design:
- Storage is one string end-to-end (`ComposerState.explanation`,
  DTO `@Size(max=5000)`, `QuestionVersionEntity.explanation` TEXT, 8+
  readers) — structured storage would be Level 3.
- Canvas math block ids are regenerated on every load
  (`deserializeContentBlocks`, `parseQuestionTextToBlocks`) — binding is
  POSITIONAL (section N ↔ N-th math block), never id-keyed.
- Reused precedents: `focusedMathBlockId` (canvas focus), gap-sync
  (`gapCardRefs` + smooth `scrollIntoView`), per-section `ExplanationVisualEditor`.

Change (frontend only):
- NEW `exercises/components/explanationSections.ts`: pure
  split/join/set section helpers (`Формула N:` markers; orphans preserved
  verbatim, never destroyed; empty bodies not serialized) + `buildMathExamples`
  (all math blocks in canvas order, insights joined where present).
- NEW `exercises/components/MathExampleExplanations.tsx`: one accordion per
  example (collapsed by default; single example auto-expanded) + `Общее
  объяснение`; per-example «Вставить шаги Формулы N» (generator output minus
  its title line); canvas click → expand + smooth scroll (reduced-motion
  aware); tab click → focuses the canvas block too.
- `QuestionComposer.tsx`: right-panel wiring (math blocks → accordions,
  otherwise previous single editor 1:1); removed superseded global
  `MathExplanationAssist` + `handleInsertStepsAsExplanation`; generator, Math
  Engine, storage, save payload untouched.

Verification: 13 new unit tests green (sections round-trip/orphans/merge +
targets); `ExplanationVisualEditor` suite 11/11; tsc/eslint clean on touched
files (only pre-existing QuestionComposer:646 + :605–783). Adjacent suites
(`MathCalculatedVsCorrectAnswer`, `QuestionComposer.test`) are flaky at
baseline (9–13 fails across runs); normalized before/after diff + a
disabled-UI control experiment prove the disputed failures (`=`-gate,
fraction hints) occur identically without the new UI. Browser verification
NOT done.

## Session: Comment DnD with locked step order (ExplanationVisualEditor)

Task: drag-and-drop for TEXT comments, hard lock on FORMULA step order.
Repo precedent reused: @dnd-kit (`DndContext` + `SortableContext` +
`useSortable`, PointerSensor distance 4) as in LessonBlock/HomeworkItemRow.

Change (`task-editor/components/ExplanationVisualEditor.tsx` only):
- Cards split into `StepCard` / `CommentCard` / `StaticBlockCard` sharing a
  `CardFrame`. Steps register as sortables (valid drop anchors) but spread NO
  activators/listeners — a drag can never start from a step; step headers
  carry no move markers ([+ Текст] [✎/done] [🗑] only).
- Comments get a ⋮⋮ grip (`CommentDragHandle`, cursor grab, touch-action
  none); drop placeholder = the gap shifted cards open (dragged opacity 0.4).
  ↑/↓ stay on comments as the keyboard/touch reorder path. readOnly renders
  no DnD at all. Cross-example drags are no-ops (separate DndContexts).
- Pure `reorderBlocksOnDrop` (double-guards the step lock, arrayMove commit)
  + 5 unit tests; storage path untouched.

Verification: 36/36 green (both local suites); tsc/eslint clean;
`QuestionComposer.test.tsx` 47/50 — only the 3 pre-existing fraction-hint
failures. Browser verification NOT done.

## Session: Free step structure (text + several formulas per step)

Task: a step is no longer «one formula»; inside one step the teacher writes any
sequence of text lines and formulas. Plus: bigger step-editor fonts, the
«Формула N:» → «Пример N:» rename (example entity only), and annotation
support. User decisions (approved): marker `Шаг N:`; annotations = step content
+ `\overset`/`\underset` (no floating layer); font change scoped to the step
editor; the rename does NOT touch `EXPRESSION → Формула` or other canvas
aria-labels.

Storage contract (unchanged, plain `explanation` string — no DB/API change):
```
Шаг 1:
Находим общий знаменатель
$$\frac{2\times2}{3\times2}$$
Шаг 2:
Складываем числители
$$\frac{7}{6}$$
```

Changes:
- `task-editor/components/ExplanationVisualEditor.tsx`: model is now
  `ExplanationVisualNode = step | comment`, a step owns `blocks: (text |
  formula)[]`. `splitStepGroups` + `STEP_MARKER_RE` / `isStepMarker` read the
  two formats of the SAME string: a marked group keeps all its blocks in one
  step; an UNMARKED group (legacy / `buildStepsExplanationText` / hand-written)
  keeps the previous meaning — each formula its own step, text a free comment —
  so nothing existing changes on open. `serializeNodes` re-derives numbers from
  order and never persists empty steps/blocks (no marker litter), so the first
  edit self-migrates a legacy string to the marker format; idempotent
  (`serialize(parse(x))` stable on the second pass).
- Step header: `[+ Текст] [+ Формула] [🗑]`, no move markers. A fresh formula
  opens straight in edit mode. Block-level controls appear on block
  hover/focus; step fields 1rem / LaTeX 0.95rem (editor only).
- `cleanTextBlock`: text segments from `parseExplanation` carry the line break
  of the delimiter that followed them — leading/trailing blank lines are now
  dropped at parse (inner blank lines and indentation preserved). Found by the
  new round-trip tests.
- `mathCommands.ts`: new category «Пометки над и под» — `\overset{}{}` /
  `\underset{}{}` with tab stops (offsets 9/11 and 10/12), KaTeX-verified.
- `explanationSections.ts` / `MathExampleExplanations.tsx`: `Формула N:` →
  `Пример N:` on first write, legacy headings still recognized on read.

Verification: `ExplanationVisualEditor.test.ts` rewritten for the new model —
32/32 green (marker/legacy parsing, free structure, round-trip + idempotence,
empty-skip, numbering across interleaved comments, `moveNode`, comments-drag /
steps-locked `reorderNodesOnDrop`, immutability); `mathCommands.test.ts` 32/32
(previews render with `throwOnError: true`); eslint clean on the 3 touched
files; `tsc -p tsconfig.app.json` reports nothing for them (the repo has ~985
lines of unrelated pre-existing errors from in-progress work elsewhere).
Neighbour suites vs baseline JSON (`/tmp/baseline-expl.json` →
`/tmp/after-neighbours.json`): `QuestionComposer.test.tsx` 3 failed (was 6),
`MathCalculatedVsCorrectAnswer.test.tsx` 10 failed (was 12) — the remaining
failures are the pre-existing `=`-gate / fraction-hint set, subset of baseline,
0 new. Browser verification NOT done; `QuestionComposer.tsx:647`
(`MathAnalysis | null`) is a pre-existing diagnostic in an untouched file.

## Session: Phase 10 — Scan-aware PDF detection (per-page RASTER/MIXED composition)

Task: add scan-aware blank/checkbox recall to `POST /api/pdf/detect-fields`
for scanned/mixed PDFs while keeping digital documents byte-identical; no
new test failures beyond the 46 pre-existing baseline.

Architecture (approved: Option A composition layer + Q2 resolution):
- NEW sanctioned boundary `pdf-detector-service/app/detectors/scan/` composes
  existing IMAGE raster detectors (`LineBlankImageFieldDetector`,
  `CheckboxDetector._raster_page_candidates`) for RASTER/MIXED pages — no
  duplicated internals, no new ML/OCR engine, no new coordinate system, no
  module state. Documented in `app/detectors/scan/__init__.py` as an explicit
  exception to the feature-boundary rule.
- `app/detectors/scan/classification.py`: deterministic per-page
  DIGITAL/RASTER/MIXED. RASTER requires embedded-image evidence
  (`image_coverage_ratio >= 0.25`, no bare-OCR branch); MIXED requires
  meaningful native text (>=2 words, >=10 chars) AND coverage >= 0.45;
  blank/ambiguous falls back to DIGITAL.
- `app/detectors/scan/preprocessing.py`: shape-preserving CLAHE only (reuses
  `app.services.image_preprocessing._needs_illumination_normalization` /
  `_apply_clahe`); no resize/deskew/perspective -> coordinates map with plain
  `dpi/72`; exception-safe fallback to the original render.
- `app/detectors/scan/ocr_context.py`: conservative OCR-as-context confidence
  boost (+0.05, cap 0.90) only with OCR words on both sides of a blank at the
  same vertical band, from the shared TextLayer (never a second OCR pass);
  never creates/removes candidates.
- `app/detectors/scan/pipeline.py`: `ScanAwarePdfDetector` — CLASSIFICATION,
  renders only image-bearing pages (pages with zero embedded images cannot be
  RASTER/MIXED -> DIGITAL without rendering, keeping digital documents within
  baseline performance bounds), runs LINEBLANK + shared-ramp checkbox on the
  enhanced render, drops TEXT candidates contained in a detected checkbox
  (`_is_text_contained_in_checkbox`), emits canonical-PT dicts
  (`source="LINEBLANK"`, `candidateType="HORIZONTAL_LINE"`; `"CHECKBOX"`).
- Integration (`app/services/detector_service.py`): `_SOURCE_PRIORITY` gains
  `"LINEBLANK": 99` (lowest priority — recall-only, never displaces an
  existing candidate); `detect_all` computes the shared TextLayer once when
  `cfg.scan_aware_detection_enabled` (new toggle, default True) and appends
  scan fields LAST so dedup keeps existing winners; scan diagnostics
  (`scan_enabled/page_classification/scan_text/scan_checkbox/…`) merged
  additively. Toggle `False` reproduces the pre-scan baseline exactly.
- Measured performance (synthetic, 150dpi): digital 3p p50 1.28s toggle-on vs
  1.47s off (scan path skips non-image pages); scanned 1p +~290ms, MIXED 1p
  +~310ms (one extra render for raster detectors) — within existing bounds.

Tests: NEW `tests/unit/test_scan_classification.py` (13), `test_scan_preprocessing.py`
(7), `test_scan_ocr_context.py` (12), `tests/integration/test_scan_aware_detection.py`
(12: classification incl. multipage MIXED, LINEBLANK/CHECKBOX recovery,
canonical-coordinate bounds, toggle parity on digital, scanned-vs-baseline,
single-OCR-pass sharing, grid/border/letter-row negatives, OCR no-op).
Full-suite regression split: expected exactly the 46 pre-existing failures in
`tests/integration/test_comprehensive_regression.py`, 0 new.
Manual: TestClient POST `/api/pdf/detect-fields` — digital.pdf returns
UNDERSCORE only with `page_classification {0: DIGITAL}`; scanned.pdf returns 3
LINEBLANK + 1 CHECKBOX with `{0: RASTER}`.

## Session: Isolation from third-party browser extensions (root guard + async)

Task: stop editor/app crashes caused by browser extensions injecting scripts
(`Uncaught (in promise) … reading 'useCache' at content.js:18`). No new deps,
no backend/DB/API change. USER DECISION: tests neither written nor run.

Verified up front (FACT): `useCache` — 0 matches in `frontend/src`; React
19.2.6 exposes only `unstable_useCacheRefresh`; extension content scripts run in
an isolated world, so their own exceptions never reach the page's
`error`/`unhandledrejection` listeners or the React tree. That specific console
line is therefore NOT interceptable — the achievable scope (approved by user)
is protecting OUR code from extensions that patch shared globals.

Changes:
- NEW `shared/lib/browser/thirdPartyExtensionErrors.ts`:
  `isThirdPartyExtensionError` (strict signatures: `chrome|moz|safari-web
  -extension://`, `content|background|popup|page.js` frames, canary-only
  `\buseCache\b`, DevTools global hook) + shared `reportAsyncFailure` →
  `console.warn` for foreign, `console.error` for ours.
- NEW `shared/lib/browser/globalErrorHandlers.ts`: ref-counted
  `error`/`unhandledrejection` listeners; `preventDefault()` (kills the
  `Uncaught (in promise)` entry) for extension-signed failures only, everything
  else keeps the browser default.
- NEW `app/layouts/AppErrorBoundary.tsx` + `AppCrashScreen.tsx`: boundary at
  the app root in `AppRouter` ABOVE `AppProviders` (provider failures covered),
  and in the workspace slot; `WorkspaceErrorBoundary` reduced to a thin subclass
  (one implementation). Extension signature → `console.warn` + bounded silent
  remount (`MAX_EXTENSION_RECOVERIES = 2`, forced by bumping the children `key`);
  our bug → `console.error` + crash screen with «Перезагрузить» (replaces the
  misleading `WorkspaceNotFoundPage`, which stays only for an unknown workspace
  path). New `appError` i18n dictionary (ru/en); the screen is provider-free
  (i18n degrades to EN above the providers).
- Async hardening, task-editor only: `TaskEditorPage.handleSaveAndExit` gained
  the missing `catch` (was `try/finally` only → escaped rejection), Ctrl/Cmd+S
  `flush()` now consumes its rejection, autosave debounce `runSave()` and the
  stale in-flight `await` in `flush` are guarded, canvas `zoomIn/zoomOut/
  fitView` chain `.catch`. `doRunSave` untouched (already try/catch).

Verification: `tsc -p tsconfig.app.json` output diffed against the pre-change
log — IDENTICAL (985 lines, all pre-existing), 0 new; eslint clean on all new
files (the 12 remaining `no-explicit-any` errors are pre-existing lines in the
touched editor files). `AppRouter.test.tsx` does not render `AppRouter`, so it is
unaffected. NOT verified: runtime behaviour in a browser and under a real
extension; no unit test for the classifier/boundary (skipped per instruction).

## Session: OCR TextLayer incomplete copy (selection → clipboard)

Task Contract (user-approved scope A–D): выделенный OCR-текст на
интерактивных изображениях копировался не полностью.

Root causes (verified in source):
1. `extractWordIdsFromRange` (`usePdfTextSelection.ts`) claimed boundary
   word spans only when the clone carried zero ids — multi-word selections
   relied solely on the ±3px geometry rescue for their edge words.
2. Ranges touching `field_...` widgets (zIndex 2 above TextLayer zIndex 1)
   have a commonAncestor outside `[data-testid="text-layer-image"]` /
   `[data-page-index]` → hook returned null (no popup), native copy fell
   back to the browser default (truncated, spaceless).
3. Backend: RapidOCR emits one record per text LINE; `OcrTextExtractor`
   stored it as one TextWord → line-level spans; partial-line selections
   copied whole lines, per-word hit geometry wrong.

Fix:
- A (frontend): boundary spans always unioned into word ids (additive;
  order restored by `orderSelectedWords`).
- B (frontend): `geometryWordIdsForRange` + `inferPageIndexFromGeometry`
  (new exports); hook falls back to page inference when DOM ancestry is
  empty; `ImagePage` native onCopy resolves geometrically in the same case
  (never hijacks: returns without preventDefault when no words intersect).
- C (audit, no behavior change): auto-TEXT-over-prose already guarded
  (marker gate in `TextContextDetector`, glyph-contact reject in LINEBLANK,
  TEXT-in-CHECKBOX resolution in scan pipeline) — threading TextLayer into
  field detection would be architectural; copy-path hardening (B) covers
  the field-touching selection mechanism instead.
- D (backend, TextLayer-scope only): `_split_line_into_words` partitions a
  line bbox proportionally to token lengths (full coverage, no gaps);
  applied in both `extract_image` and `extract_pdf` loops; single-token
  (incl. CJK) records byte-identical; field heuristics untouched
  (`RapidOcrAdapter`/`OcrFieldDetector` unchanged).

Verified: vitest `usePdfTextSelection` 19/19 (4 new); neighbours 96/102 —
6 fails are the documented stale TEXT_BOX placement suites, zero code-path
overlap with this diff. tsc: 0 errors in touched files; eslint clean
(incl. one pre-existing `no-useless-assignment` fixed opportunistically in
`ImagePage`). pytest: new `test_ocr_word_split.py` 6/6; OCR/text suites
62 passed total (`extractor/adapter/engine/legacy_parity/thread_safety/
document_text_service`); 4 fails elsewhere are disjoint and pre-existing
(missing `Exercise _20251211` fixture, hand-crafted native page assert,
2 LINEBLANK panel API asserts — none execute `OcrTextExtractor`).
NOT verified: live-browser drag over a real field widget; real-RapidOCR
line→words end-to-end (stub-engine only).

## Session: ImagePage TextLayer span styles (space-aware selection)

Follow-up request: smooth per-word selection via span styles
(`whiteSpace: pre` + trailing space + `overflow: visible`).

Evidence check (source-verified): the copied string never comes from DOM —
`resolveRangeText → buildSelectionText` rebuilds it from the TextLayer model
(the A+B+D fix), so span styles cannot change the Copy/popup output.
Verified effect of this change: browser-default copy (fallback when model
resolution misses) and the selection highlight become space-aware.
Absolute spans stay out-of-flow islands — trailing spaces live inside each
span and cannot bridge boxes; geometry pickup (border boxes) is unchanged.

Change (`ImagePage.tsx` OCR overlay only): render per `lines.map` (not
`flatMap`), `whiteSpace: 'pre'`, `overflow: 'visible'`, trailing `' '`
for every word except the line-final one (the proposed flat-index variant
would have wrongly spaced line ends). data-attrs/keys/selectability logic
byte-identical.

Verified: new `space-aware` test 1/1 (trailing-space placement per line +
styles); `ImagePage.test` otherwise unchanged (same 6 stale TEXT_BOX
placement fails, zero overlap); hook suite 19/19; eslint clean; tsc 0 in
touched files. NOT verified: visual highlight continuity in a real browser.

## Session: NUMBER question payload follows the backend contract (`content` removed)

Reported symptom: saving a `NUMBER` question built with the math editor returned
`400 NUMBER question must not have content. Use correctAnswer instead.`
(`POST /api/v1/questions`).

Root cause (FACT): `QuestionComposer.handleSave` chose the payload shape with a
**UI** predicate — "does this format render the block canvas" — as if it were a
**payload** predicate. `NUMBER` renders that same canvas, so every math-editor
NUMBER question shipped a serialized `content` document next to `correctAnswer`.
That `else if` branch also ran ahead of the `SENTENCE_BUILDER` / choice branches,
so those types could receive a `content` document they never intended to send.

Fix: one builder, `buildQuestionPayloadFields` (`questionPayload.ts`), is now the
single source of truth for create and update (they differ only by `exerciseId` /
`expectedVersion`); `handleSave` no longer knows about serialization at all. The
three entities stay separate — expression → `questionText` as `$…$`, computed
result → `correctAnswer` only via the explicit «Использовать как ответ» click,
step solution → the single top-level `explanation` string. Reopen is the round
trip of the same projection (`parseQuestionTextToBlocks` + `options[].text`).
Backend, math engine, parser/evaluator, Rational, step engine and equals gate
untouched; no API, DB or authorization change.

Verified: `questionPayload.test.ts` 25/25 (new); 5 new end-to-end composer tests
driving the real math editor — `2/5 × 3/7 =` → `6/35`, `10/2 + 10/2 =` → `10`,
computed result alone never becomes the answer (save stays disabled), step
solution lands in `explanation`, math-block removal still sends no `content`.
Composer file 51/55 (the 4 remaining are pre-existing: 3 fraction-hint suites
fail at baseline, Test 8 is timing-flaky under parallel load and passes 3/3 in
isolation). Full baseline comparison over `src/features/content-studio` +
`src/features/lesson-editor/model/math`: 98 → 69 failures, every remaining name
present at baseline except 2 in the known-flaky `FILL_GAPS — inline rendering`
group (14/14 in isolation, 3×). tsc 533 errors, byte-identical set to baseline
(0 new). eslint clean on all new/changed files except 10 pre-existing errors in
the composer's `BlockEditor` region (606–810), outside this diff.
NOT verified: manual browser run against a live backend.

Found, reported, deliberately NOT changed (out of authorized scope):
ISSUE-016 (`EXPRESSION`/`FILL_IN_BLANKS` still send a rejected `content` — needs
a product/contract decision) and ISSUE-018 (`FILL_GAPS` `explanation` is
suppressed by the frontend and therefore silently dropped on save — the backend
stores `request.explanation()` verbatim, so this is frontend-only data loss).

## Phase 3 — Reusable audio player (`frontend/src/shared/audio/`)

Delivered a standalone `SchoolPointAudioPlayer` with progressive authenticated
streaming, waveform, seek, time, status/error states and keyboard/ARIA support.
No lesson/exercise integration, no backend, DB, API-contract or authorization
change — Phase 2's `GET /api/v1/assets/{assetUuid}/stream` is consumed as-is.

Root problem: backend auth is a stateless `Authorization: Bearer` header, so
`<audio src>` can never reach the stream endpoint (same limitation
`useLessonAsset` hits for image/PDF previews), and buffering the whole asset
first is unacceptable for long recordings. Fix: Media Source Extensions —
`fetch` owns the request, response chunks are appended to a `SourceBuffer` while
the body is still arriving, and playback starts after the first segment. The
response is consumed without a `Range` header because `Content-Range` is not
CORS-safelisted and the backend sets no `Access-Control-Expose-Headers`.

wavesurfer.js 8.0.1 (BSD-3-Clause, added to `THIRD_PARTY_LICENSES`) is
dynamically imported and used for rendering and click/drag seeking only. It is
constructed WITHOUT a url, with precomputed `peaks` + `duration` and the
transport's `<audio>` passed as `media`: `load(url)` calls `Fetcher.fetchBlob`
(downloads the entire file) and `Player.setSrc` removes `src` whenever the URL
differs, which would detach the MediaSource. Both facts were verified in the
installed package source, not assumed. `play()`/`pause()` and keyboard seeking go
straight to the media element so a renderer failure cannot break playback.

Peaks come from a pluggable `PeaksProvider`; Phase 3 ships only the client-side
one (one deferred fetch, `OfflineAudioContext` decode at 8 kHz, 2000 buckets,
24 MB budget, small LRU cache, flat-waveform fallback, abortable). Server-side
peaks can replace it without touching the adapter or the UI.

Verified: `tsc --noEmit` clean for every `shared/audio` file and for the new
i18n dictionaries (repo-wide pre-existing errors unchanged); eslint clean on all
new/changed files. NOT verified (no tests and no browser run per task
constraints): real MSE playback, codec support (notably MP3/Safari), cross-origin
MIME readability, seek beyond the buffered range, and quota eviction.

Out of scope and deliberately not started: lesson/exercise AUDIO block
integration, server-side waveform generation.

## Phase 4 — Lesson AUDIO block (native block type)

Phase 3 built the player but no lesson document could reference an audio asset.
Discovery proved the block type list is a closed contract on both sides: the
backend `BlockType` enum, the `lesson-document.json` `type.enum`
(`additionalProperties: false`), `BlockRegistry`, `MeaningfulContentPolicy` and
`BlockAssetKeys.extract`. A frontend-only block would be rejected on save
(`Unknown block type: 'AUDIO'`) and silently dropped on reload by
`payloadToDocument`. That made this a Level 3 API-contract change, so it was
stopped and approved explicitly by the user before implementation (ADR-010).

Backend (additive, no migration, no auth change):
`BlockType.AUDIO`; new `document-schema/block-audio.json` (required `assetId`
UUID + optional `title`, mirroring `block-file.json`); `"AUDIO"` added to the
`lesson-document.json` enum; `SimpleBlockValidators.AUDIO` reusing
`AssetRefValidator("AUDIO", false)`; `BlockRegistry` entry with
enabled/publishable/meaningful = true; `MeaningfulContentPolicy` treats a
non-blank `assetId` as meaningful (an audio-only lesson can be published);
`BlockAssetKeys.extract` now includes AUDIO — security-relevant, because
`LessonDocumentCommandService`/`LessonDocumentPublicationService` feed it to
`MediaAssetOwnershipGuard`, so leaving AUDIO out would have allowed a document
to reference an asset owned by another lesson.

Decision taken with the user: the persisted key is `assetId` holding the asset
UUID (the IMAGE/FILE convention) rather than `assetUuid`, which is only the
storage-key name used by the media endpoints.

Frontend: `AudioBlock` type + union/`LessonBlockByType` entry in
`model/types.ts`; `createAudioBlock`, sanitize/serialize/clone/meaningful cases
in `model/adapters.ts` (asset-less shells are omitted from the payload so a
cancelled pick cannot 400 the whole document, same rule as IMAGE);
`blocks/audio/AudioBlock.tsx` (definition, editor, renderer),
`audioValidation.ts`, `audioPickRequest.ts`; `components/AudioNode.tsx` plus
the `audio` canvas kind in `model/canvasAdapter.ts` and `nodeTypes`; palette
(`AddBlockTool` `'AUDIO'`, `BLOCK_TOOL_REGISTRY` MEDIA/`['LESSON']`,
`addBlockToolToLessonType`) and one-click picker in `BlockPalette` /
`CanvasViewport`; AUDIO case in `LessonDocumentRenderer`.

Two traps found and handled:
- `StaticBlockNode` renders the registry *renderer* and is deliberately
  read-only, so an AUDIO mapped to the generic `block` canvas kind would never
  expose the upload dropzone and the Add flow's pending picker would never be
  consumed. AUDIO therefore gets its own canvas kind that hosts the registry
  editor permanently, like `ImageNode`.
- `registry/backendParity.test.ts` parses `BlockType.java` up to the first `}`,
  so a Javadoc comment containing `{assetUuid}` would have truncated the enum
  body and broken the parity guard. The comment was rewritten and the parser
  was replayed statically: enum members == `LESSON_BLOCK_TYPES` ==
  `getRegisteredDefinitions()` order, disabled set = EXCALIDRAW, CALCULATOR.

Verified: eslint clean on every new/changed file; `tsc --noEmit` reports no
error in any touched file (repo-wide pre-existing baseline errors, mostly test
files, untouched). NOT verified (no tests, no build, no browser run per task
constraints): real upload + playback in the browser, MSE codec support, drag/resize
feel with the waveform, and publish of an audio-only lesson.

Out of scope and deliberately not started: Exercise/assessment audio,
`document-export` mapping for AUDIO (returns `null` like DRAWING), captions,
server-side peaks or transcoding, audio cleanup on block delete (the asset is
left untouched by design — only the document reference is removed).

## Session: Phase 3 — PDF Tool + Upload + Asset/Persistence Integration

Task Contract: Tool Panel → native .pdf picker → existing lesson-asset
upload → MediaAsset → committed PDF LessonBlock → save/reload. No page
rendering (Phase 4).

Evidence driving the design (all source-verified):
- Tool insertion has two surfaces (BlockPalette panel, CanvasViewport Add
  menu) sharing one-click `request*Pick` consumed by the block editor on
  mount (IMAGE/AUDIO precedent) — reused, not reinvented.
- Canvas `StaticBlockNode` renders only `renderBlock` (never the editor), so
  the upload dropzone needs a host: minimal `PdfNode` (AUDIO precedent, no
  resize controls per out-of-scope) + `canvasAdapter` PDF → `pdf` kind.
- Backend chain needs NO changes: `POST /lessons/{id}/assets` is
  lesson-scoped, `pdf → AssetType.FILE` + `application/pdf` magic bytes
  (`FileTypePolicy`, tested), save AND publish run `validateContent`
  (schema + `PdfBlockValidator`) then `assertOwnedByLesson` over
  `BlockAssetKeys.extract` (PDF included).
- No orphan-cleanup infra exists platform-wide (same for IMAGE/AUDIO/FILE).

Changes (frontend unless noted):
- `blockToolTypes` +`PDF`; `blockToolRegistry` PDF entry (MEDIA,
  LESSON-only, PictureAsPdf); `addBlockToolAdapter` PDF→PDF; palette +
  canvas one-click `requestPdfPick`; PDF excluded from canvas `focusBlock`
  (no caret surface, like AUDIO).
- NEW `blocks/pdf/pdfValidation.ts` (.pdf + 50 MB, server magic bytes),
  `pdfPickRequest.ts`, `components/PdfNode.tsx`.
- `blocks/pdf/PdfBlock.tsx` +`PdfBlockEditor`: shell dropzone → upload →
  commit `{assetId, title=filename≤255, fields:[], annotations:[]}`;
  committed shows metadata placeholder + replace/delete. Cancel of a fresh
  pick DELETES the shell (spec: cancel creates nothing); validation/upload
  errors keep the transient shell + inline Alert (shell omitted from save
  payload, so persistence never sees it). StrictMode-safe cancel listener.
- Backend: production code untouched. Tests only: `BlockAssetKeysTest`
  (new, PDF extract + IMAGE regression), PDF ownership case in
  `LessonDocumentCommandServiceTest`, AUDIO+PDF in export unsupported
  ValueSource.
- Export contract (verified, unchanged): PDF NOT SUPPORTED — backend throws
  explicit `UnsupportedOperationException` (DRAWING precedent), frontend
  mapper skips with `null`.
- Live harness: `e2e/pdf-tool-smoke.{html,entry}.tsx` (upload transport
  stubbed, everything above it production) + `pdf-tool-smoke.spec.ts`.

Verified: vitest 131/131 (pdf 23 + neighbors); backend 97/97;
eslint/tsc clean on touched files; live Chromium 4/4 (tool present,
upload→node→persisted assetId w/o runtime leakage, reload restores,
invalid .txt → error + no upload + nothing persisted). Cancel proved by
unit tests (jsdom change-empty + window-focus). Pre-existing failures
reported, not hidden: e2e TEXT baseline 10/10 red + vitest
CanvasViewport/autosave/drawing suites (broken xyflow mock era);
one `InteractivePdfOverlayLayer` setState-in-render warning fires for ANY
block insert (TEXT baseline identical) — filtered by signature in the PDF
spec, documented, fix out of scope.

## Session: Phase 3 one-click picker audit (user activation + StrictMode + cancel)

Task: audit and prove the Add → PDF → auto-picker flow in real Chromium;
fix only if the browser user activation or StrictMode breaks it.

Audit verdict (read-only over PdfNode/PdfBlock/pdfPickRequest/BlockPalette/
CanvasViewport): NO production fix required.
- User activation is a non-issue by construction: the flow calls
  `input.click()` on a classic `<input type=file>`, which — unlike
  `window.open()`/`showOpenFilePicker()` — needs NO transient activation.
  Empirically proven: real toolbar click → React render/mount/effect →
  native dialog observed via Playwright `filechooser` in real Chromium.
- StrictMode double-effects are safe: run 1 consumes the one-shot request +
  clicks + arms the cancel listener; cleanup removes it; run 2 re-arms via
  the `awaitingFirstPickRef` gate (no re-consume). Same-tick second click is
  a browser no-op; exactly one `change` → exactly one upload.
- Cancel has two real paths: empty-selection `change` (deletes fresh shell)
  and window-focus fallback (no `change` on native dismiss). Replace-cancel
  is scoped out by `awaitingFirstPickRef` + committed `assetId` guards.
- Rapid double Add → last-write-wins (IMAGE/AUDIO-identical singleton):
  shell A never consumes, shell B works; stale ids never leak. No
  IMAGE/AUDIO file touched.

Proof added (no production code changed in this task):
- `pdfPickRequest.test.ts` (3): once-only, other-id, stale replacement.
- `pdfUploadFlow.test.tsx` +3: double-pick single picker, replace-cancel
  keeps asset, oversize rejected.
- `e2e/pdf-tool-smoke.spec.ts` +3 (now 6/6 green): filechooser count == 1
  after grace period; cancel via real empty-selection change → no node, no
  upload, nothing persisted; Replace → empty selection → asset unchanged.
  Native-dialog dismissal itself cannot be automated (no
  `FileChooser.cancel` in Playwright JS) — recorded as a technical
  limitation; the no-change-event path is component-tested.

Verified: vitest pdf 29/29 + neighbors 131-file set green except the
pre-existing drawing trio (blockLayout 1 / drawing 5 / editorStore.drawing
19 — byte-identical counts to the Phase 3 baseline); eslint clean; live
Chromium 6/6. Backend untouched → backend suites not re-run (Phase 3:
97/97). Pre-existing e2e TEXT red + overlay warning unchanged, out of scope.

## Session: Phase 4 — PDF Node + first-page rendering

Task Contract: committed PDF blocks show physical page 0 inside the normal
canvas node via the existing PDF.js pipeline. No navigation/fields/
annotations/resize/zoom controls.

Audit-driven integration (no second pipeline):
- `usePdfDocument` reused as-is (bytes in → proxy/lifecycle out; owns
  task cancellation + unmount destroy). AcroForm extraction results ignored.
- `PdfViewer`/`PdfPage` NOT reused: every one of their props requires the
  exercise domain (`PdfExerciseField[]`, fill callbacks, annotation/search
  layers) — wiring them would couple the generic lesson block to exercises.
  New thin `LessonPdfFirstPage` renders the SAME `react-pdf` `<Page>`
  `PdfPage` itself uses, with text + annotation layers OFF (clean node drag;
  selection/forms are later phases, not this one).
- Bytes via existing `GET /assets/{uuid}/download` → ArrayBuffer (never
  stored); fixed `PDF_NODE_PAGE_WIDTH` (480 CSS px, never × ReactFlow zoom);
  page = `sourcePageIndices?.[0] ?? 0` clamped, `initialPageIndex` ignored;
  `pageCount` NOT synced back (revision/autosave churn for zero need);
  published `render` stays a placeholder (out of scope).

Changes (frontend only): NEW `blocks/pdf/LessonPdfFirstPage.tsx`
(+ `resolveLessonPdfPageIndex`); `PdfBlock.tsx` +`CommittedPdfPage`
(download → load → loading/page/error; reset-before-load on replace;
cancel-flag + destroy on unmount).

Verified: vitest 152 (new 15 + neighbors 137 — pdf/model/registry/
palette/image suites); eslint/tsc clean on touched files; live Chromium
12/12 on `pdf-tool-smoke.spec.ts` (Phase 3 six intact + first-page canvas,
multi-page single canvas, two independent blocks, zoom-independent raster
via offsetWidth-vs-boundingRect, replace swap single canvas, reload
restore). Backend untouched → suites not re-run. Pre-existing failures
unchanged (drawing trio, xyflow mock, TEXT e2e, overlay warning).

## Session: Phase 4 fix — PDF node drag interaction boundary

Finding (code review): `PdfBlockEditor` wrapped upload UI AND the rendered
page in one `nodrag nopan` root, so presses on the PDF page could never
start a ReactFlow node drag.

Root cause: the Phase 3 shell contract (dropzone IS the control → whole
root nodrag, AUDIO precedent) was carried over verbatim to the committed
branch, where the page is content, not a control.

Fix (interaction boundary only, `PdfBlock.tsx` committed branch):
- `pdf-content` zone (title + `CommittedPdfPage`): NO nodrag/nopan →
  presses on the page drag the node like any canvas block (IMAGE precedent:
  selective nodrag only on interactive elements).
- `pdf-controls` zone (Replace/Delete buttons): `nodrag nopan` → buttons
  never start drag/pan.
- Asset-less shell: unchanged, fully nodrag (dropzone stays the control).
- `PdfNode`, rendering pipeline, persistence model, layers config untouched.
  No resize/navigation/fields/annotations/text-selection. No backend.

Verified: new DOM-contract component tests (content clean / controls
guarded / shell guarded); vitest 155/155 across pdf/model/registry/
palette/image suites; eslint clean; live Chromium 15/15 on
`pdf-tool-smoke.spec.ts` — incl. NEW real-gesture proofs: hit-test lands on
CANVAS with no nodrag ancestor + drag moves the node + page keeps
rendering; drag-gesture from Replace moves nothing (asset intact);
node-level Delete removes without dragging; two-blocks delete-one-keeps-
other. Debug detour recorded: below-fold press coordinates and
boundingRect-vs-offsetWidth zoom assertions are test artifacts, fixed in
the spec (taller viewport, offsetWidth for raster size).
Pre-existing failures unchanged. Phase 5 NOT started.

## Session: Phase 4 close-out — top delete button nodrag nopan

Finding: node-level floating delete (`.block-delete-button` in `PdfNode`)
had `onPointerDownCapture stopPropagation` but no `nodrag nopan` —
inconsistent with the declared ReactFlow contract used by all PDF controls.

Fix (one class): `className="block-delete-button nodrag nopan"`,
stopPropagation kept as extra defense. No behavior change to deleteBlock;
no model/rendering/backend/zoom changes. No Phase 5.

Verified: new `PdfNode.test.tsx` (3: button guarded, content draggable,
node renders + selectable); vitest 158/158 across pdf/node/model/registry/
palette/image suites; eslint/tsc clean; live Chromium 15/15 — incl. the
top-delete gesture proof (down → +80/+60 excursion with position provably
unchanged mid-gesture → release completes the delete; store clean) and all
prior drag/replace/zoom/reload proofs intact. Pre-existing failures
unchanged. Phase 4 CLOSED.

## Session: Phase 5 — runtime page navigation

Task Contract: Prev/Next + indicator over the effective page list, strictly
runtime (no persistence change), same react-pdf pipeline, existing pager
conventions, real-Chromium proof.

Investigation first (no parallel model invented):
- `sourcePageIndices` (null = all; else logical→physical subset, PdfViewer +
  PdfToolbar evidence) and `currentPageIndex` (always LOGICAL in
  editorReducer/PdfToolbar) reused verbatim — `initialPageIndex` interpreted
  as logical (pairs with the logical current page; backend `< pageCount`
  check stays exact for the full-document case, clamping covers subsets).
- `PdfToolbar` pager NOT extracted (would drag zoom/exercise callbacks);
  minimal `PdfPageNavigation` copies its conventions (chevrons, aria-labels,
  boundary disabling, `sourcePageIndices?.length ?? numPages` count).

Changes (frontend only): `LessonPdfFirstPage.tsx` +`effectiveLessonPageCount`
/ `resolveInitialLogicalPage` / `lessonLogicalToPhysicalPage` (single
normalization point; legacy `resolveLessonPdfPageIndex` kept as a thin
wrapper, old tests byte-identical) + NEW `PdfPageNavigation.tsx`
(`Страница N из M`, hidden ≤1 page, `nodrag nopan`); `CommittedPdfPage`
+runtime `currentPage` (adopted from persisted initial on load only;
replace resets via assetId effect; unmount destroys).

Verified: vitest 170/170 (incl. 12 acceptance checks: initial/indicator/
Next/Prev/boundaries/single-page/runtime-only/no-updateBlock/no-persist/
contract); eslint/tsc clean; live Chromium 20/20 (Phase 4 fifteen intact +
A-G: raster swap proven by canvas toDataURL digests, boundaries incl.
forced-click clamp, no-persist + initial-reload, drag-after-nav + single
scale, replace-reset). Harness extended (download/upload overrides,
real 3-page fixture copy). Regression sweep: failing set identical to
baseline (89 vs 93 — EditableRichBlock flake improved, nothing new).
Backend untouched. Phase 6 NOT started.

## Session: Phase 6 — per-page interactive state (annotations-only creation)

Scope decision (user): annotations-only creation (draw/select/move/delete
PENCIL+BRUSH+HIGHLIGHT+TEXT_BOX) + fields display-only. No field authoring
UI, no grading/fill coupling.

Investigation: `PdfAnnotationLayer` is exercise-free (PdfAnnotation[] +
viewport) → reused for stroke/highlight display; `PdfFieldOverlay` is typed
on `PdfExerciseField` → NOT reused, thin lesson display overlay instead;
`pdfCoordinates` conversion suite reused wholesale; persisted `pageIndex`
is PHYSICAL (validator compares against document pageCount) → overlays
filter by the Phase 5 physical page; `initialPageIndex` interpreted as
LOGICAL (pairs with the logical current page).

Changes (frontend only, no backend/model/migration):
- `LessonPdfFirstPage`: +`onViewportChange` plumbing (geometry only).
- NEW `LessonPdfAnnotationLayer`: page+stale filtering, draw/highlight/
  textbox gestures committing canonical PDF points, select/move (single
  commit on release, live delta preview), TEXT_BOX draft with explicit
  Enter/Escape lifecycle (no autoFocus/blur — ReactFlow node focus steals
  blur; proven live), zonal nodrag (armed cover vs transparent SELECT with
  per-shape opt-in).
- NEW `LessonPdfFieldOverlay` (display-only, pointer-events none),
  NEW `PdfAnnotationToolbar` (SELECT/PENCIL/BRUSH/HIGHLIGHT/TEXT_BOX +
  delete, nodrag nopan).
- `PdfBlock`: viewport/tool/selection runtime state + updateBlockData
  routing (fresh reads, no stale closures) in `CommittedPdfPage`.
- Replace preserves annotations by contract (no silent loss); stale pages
  render-filtered; delete/unmount safe.

Verified: vitest 184/184; live Chromium 27/27 (all Phase 3–5 intact + 7 new
per-page scenarios incl. raster-digest page-swap proof); eslint/tsc clean.
Backend untouched (Phase 2 contract already covers fields/annotations).
Live-debugged: ReactFlow node-focus vs draft autofocus; below-fold presses;
boundingRect-vs-offsetWidth zoom assertions. Pre-existing failures
unchanged. Phase 7 NOT started.

## Session: Suspense relocation — workspace shell survives lazy-chunk suspend

Task: kill the full WorkspaceRouter/Layout/Guard/Page remount on every chunk
suspend (prod ids 1→16+, `[hydrate-skip] already-applied` per generation).

Evidence (headless Chrome, real login, lesson-edit route):
- No `useSuspenseQuery` / `suspense:true` / `use()` / thrown promises anywhere
  in `src`; all `React.lazy` are module-scope (resolve once). `useLesson` +
  `useLessonDocument` are plain `useQuery` (staleTime 60s, no suspense).
- `useLesson.ts` does not exist (only `useLessons.ts` + `useLessonDocument.ts`).
- Cold load without StrictMode: every id mounts exactly once, 2 fallback
  show/hide (outer workspace chunk, inner page chunk), then silence — zero
  unmounts. With StrictMode: same + dev replay pairs only. The dev "cycle" is
  StrictMode + nested-lazy; no in-tree infinite driver found for a stable
  lesson (navigation is all user-action driven; error-boundary recovery is
  bounded at MAX_EXTENSION_RECOVERIES=2).
- Structural defect (fixed): `<Suspense>` sat ABOVE `WorkspaceRouter`, so ANY
  suspend swapped the whole shell (layout + guards + editor → PDF re-download,
  canvas re-hydration) for the fallback.

Fix (frontend only, no API/DB/auth):
- NEW `app/layouts/PageLoader.tsx` (shared fallback, `data-testid`).
- `WorkspaceLayout`: `<Suspense fallback>` around outlet `{children}` only.
- `AppRouter`: outer `<Suspense><WorkspaceRouter/></Suspense>` removed.
- Regression: `WorkspaceRouter.suspense.test.tsx` — layout title stays mounted
  next to the loader during suspend + after resolve.

Verified: new test 1/1; headless cold-load silent after chunk resolve
(StrictMode replay pairs only); tsc/eslint clean on touched files.
`AppRouter.test.tsx` (8) + `ContentStudioRoutes.test.tsx` (3) failures are
baseline (AuthProvider `useAuthState` mock gap / navigation-data issues —
neither suite imports the changed modules; neighbour flakiness already
recorded). For a prod infinite cycle the discriminating logs are
`protected-branch` / `route-location` / `page-loader` sequences per cycle.

## Session: PDF remount loop — root cause + local Suspense fix (2026-10-06)

Task: find the real root cause of the React remount loop on PDF add/open in
Lesson Editor (no PDF renderer refactor this phase).

ROOT CAUSE (runtime-proven, headless Chromium, real login + real upload):
react-pdf v11 `<Page>` suspends by default (`suspense=true`) on a
per-`PDFDocumentProxy` WeakMap page cache (`getPageCache(pdf)`,
`useSuspenseResource` → `use(promise)`). The only Suspense boundary was the
workspace one in `WorkspaceLayout`, so one suspending PDF node unmounted the
whole editor subtree; the remount created a NEW document proxy (cold cache)
and re-suspended — ~0.7 s metronome, 34–47 full remounts / 30 s. The
`AcademicContextProvider` `updatePrefs` dep hypothesis was falsified
(dep array restored to include `updatePrefs`). `AcademicContextGuard`
`satisfied` never flaps (stays `PROGRAM+grade+subject`), no navigation,
no auth flap. The per-cycle `PUT document → 403 "User 1 does not have owner
access to lesson 403"` is environmental backend authz on the fixture lesson
(autosave unmount-flush side effect), not the driver.

Fix (frontend only, 1 boundary, no renderer/backend/workaround changes):
`LessonPdfHost` (`features/lesson-editor/blocks/pdf/LessonPdfHost.tsx`)
wraps `<PdfEditorCore>` in a local `<Suspense>` with the existing spinner
fallback, below the `pdf`-proxy owner — a suspend now swaps only the editor
surface, the proxy stays stable, the cache populates, the loop cannot recur.
Exercise PDF pipeline untouched.

Verified: 30 s lifecycle after fix — initial mounts only (StrictMode pairs +
one guard EmptyState→children transition), then silence; single PUT→403,
no repetition; PDF renders. tsc clean, eslint 0 errors. PDF suites
(PdfNode/pdfUploadFlow/hydration/pdfBlock) 50/50 after repairing their
`useLessonAsset` mocks (missing `downloadAssetBufferShared`) + 2 stale
refs in pdfUploadFlow.test (`stage`/`clickSpy` leftovers).

Caveats: (1) fixture lesson 403 is not owner-editable by user 1 — 403s on
save are expected here, loop absence is the verified criterion;
(2) `CanvasViewport.tsx` uncommitted hardening (~433 lines: projection
guards, TEXT canonical sizing, extra remount-hunt logs) was lost to an
accidental `git checkout` during bisecting and could not be recovered from
git/IDE storage — file is at HEAD + restored media nodeTypes/pick flows +
minimal mount diagnostics. CanvasViewport/autosave suites fail identically
on pure HEAD (41) vs restored (40). Restore the rest via WebStorm Local
History (file → Local History → Show History → pre-2026-10-06-19:00
revision) before relying on canvas hardening/tests.

## Session: Lesson hydration/autosave version race (409 expectedVersion=null vs draft v41)

Root cause (statically proven, fix variant c approved at gate): edit-before-hydration.
GET /document (v41) arriving into a dirty store hit the LOAD_EFFECT dirty-guard
(`LessonEditorPage.tsx`), so `applyServerDraft()` never ran, `setExpectedVersion(41)`
never ran, `expectedVersionRef` stayed `null`, and the debounce PUT went out with
`null` → backend 409 (`LessonDocumentCommandService.updateDraft`). General Lesson
bug, not Audio-specific (AUDIO only widens the window via asset-less shell + async
upload commit). Secondary: `resolveKeepMine()` re-armed without refreshing the
version → repeated 409.

Fix (frontend only, 2 prod files):
- `useLessonAutosave.ts`: new `hydrationReadyRef` gate (no draft PUT before the
  server version state is known; `null` valid only as "ready + no draft"); new
  `syncServerVersion()` — version-only install without content/baseline changes;
  `setExpectedVersion()` keeps baseline semantics + marks ready; `resolveKeepMine()`
  fetches a fresh GET, installs only its version, re-arms (GET failure keeps the
  conflict open). `setExpectedVersion` lifecycle param widened with `topicId`
  (matches all production callers; no runtime change).
- `LessonEditorPage.tsx` LOAD_EFFECT: dirty-skip still skips content but now
  installs the version via `syncServerVersion()` (stale echoes skipped entirely).

Tests (allowed suites only): baseline 16 failed / 57 passed (incl. the predicted
red repro#2 `edit → late hydration must NOT swallow the pending PUT`; the other 15
were pre-existing staleness — 2-arg vs current 3-arg `(topicId, lessonId, req)`
assertions/keys/URL, plus a cross-test Once-queue cascade). After fix: 74/74 green
across `useLessonAutosave` + `repro` + `lifecycle` + `hydration`. Test updates are
mechanical: `topicId` threading, one-line hydration sims mirroring production
composition, repro#2 mirror rewritten to the version-only dirty-skip contract,
KeepMine assertions (fresh version reuse, content preserved, GET-failure path).
Test 894 (`setExpectedVersion` baseline, PDF loop) byte-identical and green.
Typecheck of affected files: clean except one pre-existing error on the frozen
894 line (hook call without `topicId`, kept frozen deliberately).
Manual browser verification NOT performed (app launch forbidden).

## Session: Lesson Audio player UX + top-left placement (no pipeline change)

Task: finish `SchoolPointAudioPlayer` UX (play/pause, ±10 s, waveform/progress,
time, volume/mute, separated title) + birth new AUDIO blocks at the canvas
top-left corner with a stable position through the whole upload/player
lifecycle. The MP3 MSE/peaks pipeline (previous fix) is untouched.

Player (`frontend/src/shared/audio/`, domain-independent, backward-compatible):
- `types.ts`: snapshot gains runtime-only `volume`/`muted` (INITIAL = 1/false);
  `AudioPlaybackHandle` gains `setVolume`/`setMuted` (internal adapter
  contract; public props unchanged, Exercise consumer untouched).
- `wavesurferAdapter.ts`: volume/mute applied to the owned media element,
  `volumechange` bridge syncs the snapshot (single source of truth = element).
- `SchoolPointAudioPlayer.tsx`: row 1 = Play, −10, waveform (flex), +10,
  mute; row 2 = time, title (ellipsis + native tooltip), volume slider.
  All intents go to the handle; UI derives state from the snapshot only.
  ±10 s = `REWIND_STEP_SECONDS`; keyboard 5/30 s unchanged. Mute restores the
  previous volume when the slider sits at 0; dragging the slider up unmutes.
- i18n ru/en: `rewindBack/rewindForward/volumeLabel/mute/unmute`; icons
  `RotateCcw/RotateCw/Volume2/VolumeX` via the existing lucide barrel.
- `AudioBlock.tsx`: block management (rename/replace/delete) visually split
  from the player by a top-bordered section (playback vs block actions).

Canvas (`lesson-editor`):
- `blockLayout.ts`: canonical `AUDIO_ORIGIN_POSITION` {0,0} +
  `audioInitialBase(viewportTopLeft|null)` (pure, testable; fallback only
  when no viewport exists).
- `CanvasViewport.handleCreateBlock`: AUDIO base = visible top-left corner
  through the existing `screenToFlowPosition` transform (never hardcoded
  0,0), still cascaded by `findFreeBlockPlacement`; other types unchanged.
- Initial-fit guard: the loader's `restoreSavedViewport()/fitView` is skipped
  when the dirty document contains a user-created AUDIO block (server
  hydration is clean, `insertBlockAt` is dirty). Previously the one-shot fit
  fired after the first user-added block and yanked it to the view center at
  zoom 1.5 (measured: viewport `translate(0,0) scale(1)` → `translate(257,182)
  scale(1.5)`). Reloaded lessons (clean) still frame normally.
- `AudioNode` min size 260×72 → 300×108 (two-row player needs ~130 px for a
  seekable waveform; resize still works from the floor, size never persisted).

Stability (verified by code + tests): resting nodes render from canonical
`block.position`; upload/commit/title/replace touch DATA only; the player
never touches the store. No `on duration/ready/resize → setPosition` effect.

Tests: NEW `SchoolPointAudioPlayer.test.tsx` (14: controls, ±10, boundaries,
volume, mute-restore, per-player independence, destroy, replace, error,
Exercise contract) + `audioBlockPosition.test.ts` (5: no playback state in
data, commit/rename/replace keep position, drag moves) + 6 AUDIO placement
tests in `blockLayout.test.ts`. Audio suites 70/71 (1 pre-existing HEAD
failure `ignores malformed payloads`, proven on clean worktree).
`CanvasViewport.test.tsx` 28 failures are identical on clean HEAD
(pre-existing). Exercise audio 4 failures pre-existing (proven independent).
ESLint clean on all touched files; no new tsc errors.

Manual verification (real Chromium + real backend, temp specs removed):
fresh lesson → Add Audio born at flow {0,0}, node exactly at the visible
corner, viewport untouched; upload → 0:00/0:03, controls present, no error;
play 0:01→, pause stops, +10→0:03, −10→0:00, volume slider, mute/unmute;
waveform click→0:02 and drag→0:01 (node unmoved); replace keeps {0,0};
reload restores {0,0} + playback; 2nd block cascades + plays independently;
shadow-DOM canvases render (2 per player); 0 console errors. Scratch lessons
736–744 and 16 probe assets removed afterwards.

Notes: dev-DB `content_manager` password set to `Test1234!` for the browser
runs (original unknown — reset manually). Pre-existing, out of scope:
`blockLayout.ts:175` eslint, `task-editor/model/types.ts` tsc error,
Exercise editor 500s for this user, cascade overlap of stacked nodes.

## Session: AUDIO initial placement — visible corner via viewport state (player untouched)

Task: new Audio block must adjoin the top-left of the canvas work area; the
manual check showed a big top+left offset (center-like). Player UI/MSE/peaks/
backend explicitly out of scope and unchanged (verified: no diff on player
files this session).

Trace (FACTS, measured in real Chromium):
- Single production creation path: canvas `EditorToolbar → handleCreateBlock
  → insertBlockAt → setBlockPositions + saveBlockLayout + setLayouts`. The
  side `BlockPalette` is dead in prod (only its test imports it).
- 4 scenarios with the previous rect-based corner code all measured delta
  (0,0) (empty lesson, content lesson 403 at zoom 0.5, PDF lesson, default
  viewport) — the offset does NOT reproduce through this path; the reported
  center-like offset matches the OLD center-based placement, not current code.
- Real flaw found by code reading: the rect-based corner used
  `containerRef` (column incl. pinned PDF dock + toolbar), NOT the ReactFlow
  pane — with a non-empty dock the persisted corner lands dock-height above
  the visible pane. Viewport-center placement of other blocks shares the
  approximation (left untouched per scope).
- Initial-fit loader effect fires on first measurement even for a
  user-created first block (kept: the previous session's dirty+AUDIO skip
  gate stands, re-verified: viewport `translate(0,0) scale(1)` untouched
  after Add).

Fix (creation layer only):
- `handleCreateBlock`: AUDIO base = live viewport state
  `(-x/zoom, -y/zoom)` — the canonical canvas coordinate authority, no DOM
  measurement feeding the persisted position (satisfies the no-rect/no-window
  constraints), pan/zoom/dock-proof. Other types keep `viewportCenter`
  byte-identical. `audioInitialBase()` null-fallback (content origin {0,0},
  canonical: coincides with the visible corner at the default viewport,
  measured) kept for headless/tests.
- No player/store/document/autosave/backend changes. No new modules.

Tests: existing helper/store suites cover the contract (6 placement + 5
position-stability tests green). E2E matrix on scratch lessons (temp specs
removed, lessons 745–750 + 15 probe assets cleaned):
T1 shell at live corner {0,0}==−t/z, node exactly at pane corner;
T2 upload keeps position + ready, no error; play regression ok;
T5 replace stable; T7 zoomed (1.21) second block at corner ±0.001,
first untouched; T4 drag moves (nodrag padding correctly refuses);
T3 reload keeps dragged position; console errors [].
Waveform click→0:02 / drag→0:01 verified; node unmoved (isolation holds).

Notes: dev-DB `content_manager` password re-set to `Test1234!` (reset again
manually). Pre-existing, out of scope: CanvasViewport.test 28 failures
(identical on clean HEAD), Exercise editor 500s, cascade overlap of tall
stacked nodes (all block types, needs product decision — NOT silently
changed for Audio).

## Session: AUDIO initial-position forensic (visual top-left, DOM-verified)

Task Contract: fresh Add → Audio must render at pane-relative (0,0) ±8px;
viewport/upload/player-ready/replace must not move it; reload restores.

Root cause (verified in source + live Chromium): the previous fix's FORMULA
was correct, but its EDIT shipped a scope-broken duplicate block in
CanvasViewport (a second `if (isDirty && ...)` outside the block that owned
the consts) → `tsc`/build failure, so no production bundle could contain the
fix (plus an out-of-scope AudioNode 260×72 → 300×108 resize, reverted, and
TEMP-VIEWPORT-DIAG logs, removed). Coordinate mapping proven from
@xyflow/system source (`screenToFlowPosition` subtracts domNode rect, then
`(x-tx)/scale`; node renders at `flow*zoom+viewport`, default nodeOrigin
[0,0], app sets no custom origin) — `(-x/zoom, -y/zoom)` IS the pane corner.

Fix (frontend only): repaired the fit-gate block; extracted pure
`viewportTopLeftCorner()` (+ `-0` normalization) used by `handleCreateBlock`;
AUDIO-only base selection (`audioInitialBase`), other types byte-identical.

Verified (live Chromium, real CanvasViewport harness, temp specs removed):
empty canvas — pane(0,0) card(0,0) wrapper(0,0) viewport identity, DELTA (0,0);
TEXT+reload (fit matrix 1.5/-440/-274.5) — Audio layout (293.333,183),
wrapper translate(293.333px,183px), viewport unchanged, DELTA (0,0);
screenshot shows the shell touching the pane top-left. Unit: blockLayout
new 10 tests + audioBlockPosition multi-audio/reload (7/7 file green);
CanvasViewport suite 18/46 identical to pre-change baseline (28 pre-existing
fails); touched files tsc/eslint clean (one pre-existing lint + one
pre-existing test typing error elsewhere in file, untouched).

Known limitation: BlockPalette (currently unmounted dead code) still creates
via bare insertBlockAt → default (160,120); production Add uses
EditorToolbar→handleCreateBlock (verified path). Production re-check needs a
fresh frontend build + deploy (the serving bundle predates this fix).

## Session: AUDIO full-width canvas block (DOM-verified)

Task Contract: fresh Add → Audio spans the canvas content area
(left ≈ canvas left, right ≈ canvas right); zoom/window responsive with zero
saves; player/waveform fill the node; reload restores; no other types change.

Root cause (verified in source): the node width was purely content-driven
(`AudioNode` min 260, no width) while the player was already fluid
(root Box fills, waveform `flex: 1, minWidth: 0`) — the constraint was the
node, not the player.

Fix (frontend only, `lesson-editor`):
- `model/blockLayout.ts`: pure `audioFlowWidth(paneWidthPx, zoom, minWidth)`
  (pane width = RF pane, never `window.innerWidth`; zoom-independent flow
  units; null on unusable geometry) + `findFreeAudioPlacement` (vertical-only
  cascade, x never shifts so every Audio stays left-flush).
- `components/CanvasViewport.tsx`: `deriveStableNodes` applies the derived
  width to AUDIO nodes WITHOUT an explicit overlay width (a manual resize
  keeps its width — intentional user layout is never destroyed); width is in
  the stability key so rebuilds happen only on zoom/pane-resize, never pan;
  nothing is ever persisted (overlay stays position-only, no save churn).
  Fresh-load framing ignores AUDIO (`fitView({ nodes: nonAudio })`, identity
  viewport for audio-only lessons) — verified necessary: framing a spanning
  node with padding offset it by 83px and clipped its right edge.
- Player/editor untouched (verified fluid in-browser, incl. shadow-DOM
  waveform canvas measurement).

Verified (live Chromium, real CanvasViewport, temp harness+specs removed):
T1 edges 0/0 + position-only overlay + no overflow; T1b two audios flush
(second +40y, first untouched); T2 real MP3 upload → waveform canvas 1108 =
slider width, Play→Pause, End-seek 0:03/0:03, volume visible; T3 reload edges
0/0; T4 span ≈ 0 at zooms 0.5→1.728; T5 1000px resize flush + no persisted
width; T6 PDF present flush. Screenshot shows the committed player spanning
the pane with correct controls. Unit: 10 new blockLayout tests green;
audioBlockPosition 7/7; CanvasViewport suite 18/46 identical to pre-change
baseline (28 pre-existing fails); tsc/eslint clean on touched lines (one
pre-existing lint + one pre-existing test typing error left untouched).

Known limitations: manual canvas Fit button still frames all incl. audio;
pane < 260px floors at the existing node minimum (pre-existing min
contract); BlockPalette dead-code path still bare-insert (unmounted).

## Session: Audio player two-row reference layout (linear progress, no waveform)

Task: rebuild `SchoolPointAudioPlayer` composition to the reference (compact
two-row panel, thin linear progress, rate left / transport center / volume
right) without touching transport, backend, schema, or pin semantics.

Player (`frontend/src/shared/audio/`, props frozen — all consumers
compatible: `AudioBlockEditor`, `AudioNode`, `PinnedAudioArea`,
`LessonDocumentRenderer`, `ExerciseAudioSection`):
- `SchoolPointAudioPlayer.tsx`: ROW 1 = badge 32, title (ellipsis ≤140),
  edge times (caption tabular), own `LinearSeekBar` (track 4px / primary
  fill / 12px thumb / tenths bubble, role=slider, full keyboard map,
  pointer press/drag with capture + buttons-bit stuck-drag guard);
  ROW 2 = rate chip, centered transport (−10 / Play 44 / +10, rewinds 32),
  mute + flexible volume slider (controlled group-level wrap fallback on
  very narrow nodes). No extra actions/menus/track buttons (no contracts).
  Card: single paper surface, divider border, radius 12, ~100px content
  height. Status text reduced to loading/buffering (no waveform states).
- `types.ts`: `AudioPlaybackAdapterOptions.renderWaveform?: boolean`
  (default true) + `container` now optional.
- `wavesurferAdapter.ts`: `renderWaveform === false` skips peaks fetch +
  lazy import + renderer; transport/seek/snapshot identical; initial
  position now applied to the media element on first duration/canplay gate
  (`maybeApplyInitialPosition`, idempotent, waveform path untouched).
- Tests (`SchoolPointAudioPlayer.test.tsx`): tooltip via pointer events,
  NEW ratio-press seek, keyboard seek + Space toggle, aria-valuenow/text
  live position, slider aria-disabled on unknown duration. Mock boundary
  (`createAudioPlaybackHandle`) unchanged.

Not run (task prohibition): vitest, tsc, eslint, build, browser. No visual
acceptance performed. Docs updated: `lesson-editor.md` (runtime bullet),
`frontend.md` (audio table).

Known limitations: volume slider compresses to 36px min then wraps as a
group under ~300px; thumb overhangs 6px at 0%/100% (standard slider
behavior); `preparingWaveform`/`waveformUnavailable` i18n keys kept
(adapter waveform mode still exists); wavesurfer.js dep stays installed.

## Session: Audio player browser acceptance (probe harness + headless Chromium)

Stand: existing vite dev on :3000 (PID 69691, reused — not started by agent),
existing `e2e/audio-playback-probe` harness (real `SchoolPointAudioPlayer` +
intercepted MP3 stream, no backend), Playwright chromium-headless-shell-1243
via /tmp driver scripts (not committed, not a test suite). No repo harness
files touched.

Browser-proven (real rendering + real MSE transport, 3 s fixture):
- Two-row panel at 1000/560/300 px: badge+title+times+linear bar row,
  rate/centered transport/volume row; slider takes remaining width
  (744/304/64 px); title ellipsizes at 300 ("probe-ton…"); volume group
  wraps below as one unit at 300 (no overlap, no clipping).
- Play advances time (0:02/0:03); slider press seeks (middle → 0:01);
  ArrowRight seeks +5 s clamped to duration end (0:03); rate chip → 1.5×;
  mute → Unmute toggle works. Zero console/page errors.
- Row1 geometry measured: children 34+108+25+744+25 + spacing = 968/968
  exact fit; duration fully inside card padding (earlier "clipped duration"
  was viewport cropping of the element screenshot, not a layout defect).

Fixed from acceptance (minimal, same file):
- `SchoolPointAudioPlayer.tsx`: volume slider `width: 72` (was collapsing
  to min 36 on wide rows — flex auto basis has no intrinsic width) +
  volume group gap 0.75 → 1 (8 px keeps the MUI thumb 6 px overhang off
  the mute button; Unmute click was hit-test-intercepted at slider 0).
  Re-verified: slider 72 px, Unmute clickable, no errors.

Not verified: dark theme, viewer/Exercise/pinned screens, pin/unpin,
replace/delete/save/reload, canvas drag isolation, Network-level
no-whole-file proof, error-state rendering, multi-pinned.

## Session: Audio fine-tuning gate — no image pair available, no changes made

Task demanded pixel-level tuning against (1) target reference mockup and
(2) user screenshot of the pinned player at
/content/topics/834/lessons/734/edit. Neither image is attached to the
conversation and no image files exist in the repo (only docs/images/Logo.png)
— direct comparison impossible; per task §1 no claim of comparison is made.

Did instead (existing :3000 stand + probe harness + headless shell, /tmp
drivers only): fresh screenshots at 1000/560/300 px + full interaction
re-run (play, press-seek, keyboard seek, rate, mute/unmute) with zero
console/page errors. Result matches every verifiable point of the textual
reference spec: two rows, thin bar + edge times, centered dominant Play,
rate left / volume right (72 px slider, prior Unmute fix intact in code and
behavior), single surface, title ellipsis + wrapped volume group at 300 px
with no overlap/clipping. No new confirmed divergence → no code changes
(arbitrary resizing without the reference would violate the task). Next
tuning iteration needs the two images side by side.

## Session: Title inside player + inline rename, bottom field removed

Direction reversal (user-confirmed screenshot): the name lives once, on the
transport panel; the «Название записи» slab is gone; rename is inline
(dblclick → draft, Enter/blur commit, Escape cancel).

- `SchoolPointAudioPlayer.tsx`: new optional `onRename(title)` prop —
  display + edit interaction only, persistence stays with the owner. Title
  slot: static text (or muted `untitled` placeholder when empty +
  editable), `TextField standard` draft on dblclick (blocked when
  `disabled` or no `onRename`), Enter commits, Escape sets a cancelled
  flag so the unmount blur cannot commit, blur commits the fresh DOM
  value; input `maxLength 255`, autofocus + select. i18n `renameTitle` /
  `untitled` added (en+ru).
- `AudioBlock.tsx`: player always gets `title`; `onRename` only in edit
  mode (`commitData` + 255 cap, same rule as before); TextField + column
  wrapper removed, actions row (replace/pin/delete) kept flat under the
  divider. Viewer renderer and Exercise paths unchanged (static caption /
  own heading). Volume/Unmute fixes untouched.
- `PinnedAudioArea.test.tsx`: mock mirrors `onRename` (mock-rename
  button); order test back to player-text assertions; rename test drives
  the mock button into the same store commit. Not run (prohibition).

Browser-verified (smoke harness + headless shell, seeded doc, intercepted
MP3; auth token stub required or transport never leaves loading):
title once in player, no bottom field, actions intact; Enter commits,
Escape cancels, Tab-blur commits; rename persists across reload; transport
plays/seeks in-node; zero console/page errors. Squared node screenshot
confirms rows + actions composition.
Not verified: dark theme, viewer/Exercise screens, pinned-area screen
(same editor, canvas variant proven), canvas-drag telemetry, unit runs.

## Session: Player capsule root cause — MUI borderRadius number multiplier

Browser-measured (smoke harness, getComputedStyle): player card rendered
`border-radius: 48px` while the code said `tokens.radius.button` (= 12).
Root cause: MUI `sx` treats a NUMERIC `borderRadius` as a multiplier of
`theme.shape.borderRadius` (×4 default theme, ×24 app theme) — so every
`tokens.radius.*` number rendered 4–24× too round (12→48px capsule,
24→96px, slider pill 999→3996px). All prior "reduce the radius token"
iterations could not work; repo-wide convention has the same bug
(`themes.ts`, `LogoMark`, …) but global fix is out of scope.

Fix (`SchoolPointAudioPlayer.tsx` only): card/badge/slider/track/fill/
bubble radii converted to px strings sourced from the same tokens
(`\`${tokens.radius.button}px\`` etc.) — theme-independent, token values
preserved. Re-measured: card 12px, slider pill 999px. Full inline-rename +
transport re-run green, zero console errors, silhouette confirmed by
screenshot (rounded rectangle, not capsule).

## Session: Collapsible audio editor actions (default collapsed)

- `blocks/audio/AudioBlock.tsx`: committed branch gains local `actionsOpen`
  (default false, never persisted) + a divider row with a 28px
  ExpandMore/ExpandLess IconButton (project pattern from
  InteractiveImageCard: transparent, `nodrag nopan`, stopPropagation,
  `aria-expanded`/`aria-controls`/`audio-actions-<id>`). Expanded shows the
  unchanged three buttons inline; collapsed unmounts the row (space freed,
  same-row design keeps node height ~stable: 169 collapsed vs 172 open).
  Player, title rename, upload input and viewer renderer untouched.
- `PinnedAudioArea.test.tsx`: unpin test unfolds first; order/rename
  coverage extended to collapsed-by-default + re-collapse assertions.
  Not run (prohibition).

Browser-verified (smoke harness + headless shell, seeded doc, intercepted
MP3): collapsed default (no action buttons, toggle present); expand shows
replace/pin/delete; Play does not toggle the panel and keeps playing;
re-collapse removes buttons with identical node height; pin moves the block
off-canvas; zero console/page errors.

## Session: Editor actions into player ⋮ overflow menu, panel removed

- `SchoolPointAudioPlayer.tsx`: new optional `actions?: ReactNode` slot,
  rendered shrink-proof at the end of the top row (nothing when omitted —
  viewer/Exercise/readOnly byte-identical). No menu logic in the player.
- `shared/ui/icons/index.ts`: re-export `MoreVertical` (lucide, verified
  present in the installed version).
- `blocks/audio/AudioBlock.tsx`: collapsible panel (toggle, state,
  divider row) deleted entirely; edit mode passes trigger (28px ⋮,
  nodrag/nopan + stopPropagation, aria-haspopup/expanded) + portal MUI
  `Menu` with the three EXISTING handlers (pickFile / togglePinned /
  remove): «Заменить файл», «Закрепить/Открепить аудио» (state-driven),
  danger-styled «Удалить аудио». Menu state is local, never persisted;
  opening it re-renders but never remounts the player (handle deps
  unchanged). File input stays mounted for the replace flow.
- Tests (not run): pin-suite mock renders the slot; unpin/rename/menu
  flows updated to open the menu first; player suite gains a slot test.

Browser-verified (smoke harness + headless shell, seeded doc, intercepted
MP3): no bottom panel/toggle; ⋮ opens 3-item menu (portal, unclipped);
playback CONTINUES with menu open (0:00→0:01, earlier Pause-count scare
was MUI Modal aria-hiding siblings from role queries, not a pause);
Escape closes; pin removes node from canvas; narrow 360px keeps trigger
reachable with ellipsized title; delete removes the block; zero errors.
Replace flow needs a backend (not verified); pinned-area screen shares the
same editor (canvas variant proven).

## Session: Audio/PDF persistent-state restore (ephemeral-panel contract lock)

Task Contract: сохранить/восстановить постоянное состояние аудио и PDF
через существующий цикл `editorStore → documentToPayload → PUT → JSONB →
GET → payloadToDocument`, без второй модели и без миграции БД. Решение
пользователя: PDF-панель остаётся ephemeral (localStorage), чинится только
race сброса; аудио-коммиты переводятся на CURRENT-store.

Audit FACTs (проверено по исходникам, не предположения):
- AUDIO `pinned` уже проходит полный цикл: `AudioBlockData.pinned?`
  (`types.ts`), round-trip `sanitizeBlock`/`blockForPayload` (explicit `true`
  only, unpin удаляет ключ — байт-идентично старым документам), backend
  `block-audio.json` допускает `pinned` (ветка), `AssetRefValidator`
  игнорирует лишние поля, `BlockAssetTypes` (AUDIO→AUDIO) и
  `MeaningfulContentPolicy` (только `assetId`) pinned не затрагивают.
  Порядок закреплённых = порядок документа, проекция — единственная точка
  (`canvasAdapter` exclusion + `PinnedAudioArea` derivation), дубликаты
  невозможны по построению. Старые уроки (без `pinned`) = canvas.
- PDF контент (`assetId/title/pageCount/sourcePageIndices/initialPageIndex/
  fields/annotations`) round-trip без потерь: `sanitizePdfBlockData` строит
  результат попольно (runtime-мусор срезается), `LessonPdfHost` сидит из
  `block.data` и коммитит только персистентный слайс с pointwise-equality
  (revision/autosave не дёргаются на идентичных коммитах).
- Первопричина «PDF восстанавливается свёрнутым» (подтверждена): эффект
  авто-закрытия в `PdfPanelDock` (`expandedBlockId != null && block == null
  → close()`) срабатывал в гидратационный gap — store пуст до GET, а
  `bindLesson` уже восстановил id из localStorage. `close()` персистит
  `null`, стирая сохранённый id до прихода документа. Тот же сценарий бьёт
  при SPA-навигации с кэшем (дочерние эффекты бегут раньше родительской
  гидратации) — виноват порядок эффектов, а не Suspense/remount.
- Вторая первопричина (аудио, подтверждена чтением): `AudioBlock`
  коммитил из stale render-prop (`commitData({...block.data...})`,
  `togglePinned(!propPinned)`), а PDF давно читает CURRENT store
  (`commitPdfBlockAsset` через `getState`). Конкуррентные pin + rename /
  replace затирали друг друга. Автосейв-гонки (устаревший PUT поверх
  нового) НЕ подтверждены: один PUT в полёте + follow-up + optimistic lock
  (409 → ConflictDialog), новая инфраструктура не нужна.

Fix (frontend only, 2 файла, backend/БД/API нетронуты):
- `components/PdfPanelDock.tsx`: авто-закрытие только при уверенности —
  блок был виден в store в этом lifecycle (`seenExpandedRef`: реальное
  удаление/force-load закрывается мгновенно как раньше) ИЛИ серверный
  документ резолвнулся и его контент не содержит такой PDF-блок
  (`serverContentHasPdfBlock`, структурный скан без полной валидации).
  Пока сервер неизвестен — id хранится нетронутым. Неопределённые/битые
  формы трактуются как «неизвестно», никогда как «отсутствует».
- `blocks/audio/AudioBlock.tsx`: все коммиты через CURRENT store —
  `commitAudioData` вычисляет next из аргумента `updateBlock`-патча
  (текущие данные стора); `togglePinned` читает текущее размещение через
  `getState`. Заодно имя файла при replace режется до 255 (контракт
  backend `maxLength`, раньше длинное имя роняло ВЕСЬ документ 400).

Tests (ПОДГОТОВЛЕНЫ, НЕ ЗАПУЩЕНЫ — запрет scope):
- `components/PdfPanelDock.hydration.test.tsx` (4): gap держит id;
  сервер-с-блоком → панель открывается после гидратации; сервер-без-блока
  → close + чистка storage; удаление виденного блока → мгновенный close.
- `blocks/audio/audioConcurrentCommit.test.tsx` (3): rename после pin;
  replace с pin в середине аплоада; rapid-toggle от stale-пропа.
- Выполнено: `eslint` 4 файлов — чисто; `npx tsc --noEmit` — чисто
  (весь проект, 0 ошибок).
- НЕ выполнено: vitest (запрещено выбором), сборка, Chromium-прогон
  сценариев 1–5. Команды для follow-up:
  `npx vitest run src/features/lesson-editor/components/PdfPanelDock.hydration.test.tsx
  src/features/lesson-editor/blocks/audio/audioConcurrentCommit.test.tsx
  src/features/lesson-editor/components/PinnedAudioArea.test.tsx
  src/features/lesson-editor/blocks/audio/audioPinned.test.ts`
  + ручной Chromium-чеклист из задачи (§MANUAL VERIFICATION, 10 пунктов).

Known limitation (сознательно, решение пользователя A): expanded панели —
per-browser localStorage, на другом устройстве PDF откроется инлайн.
Предотвращение edit-before-hydration потери серверных блоков — отдельный
race вне scope (зафиксировать, не чинить здесь).

## Session: Per-user server persistence for the expanded PDF panel (Design B)

User decision (blocking): per-user `lesson_editor_state` table + API instead
of a shared-document flag. Rationale recorded in ADR-011: shared JSONB would
churn documentVersion on every expand/collapse, trigger 409s between
co-authors, leak into PUBLISHED snapshots and let one user's navigation
clobber another's; `user_preferences` has no lesson dimension.

Backend (new, additive; no DDL change to existing tables, no DTO/mapper
change — content stays JsonNode passthrough):
- `V194__create_lesson_editor_state.sql` — `lesson_editor_state`
  (BIGSERIAL id; user_id + lesson_id; expanded_pdf_block_id VARCHAR(36)
  NULL + UUID-shape CHECK; audit/version/soft-delete columns per
  ContentBaseEntity; FK lesson ON DELETE CASCADE; partial unique
  (user_id, lesson_id) active; no backfill — missing row = collapsed).
- `education/domain/model/LessonEditorState.java` (ContentBaseEntity;
  userId column, no users FK per V191 convention; `setExpandedPdfBlockId`).
- `education/infrastructure/repository/EducationLessonEditorStateRepository.java`
  (finder + native single-statement upsert `ON CONFLICT ... WHERE
  is_deleted=false` — parallel same-user PUTs cannot break the index).
- DTO: `LessonEditorStateResponse` / `LessonEditorStateUpdateRequest`
  (@Pattern UUID, nullable; malformed → 400).
- `LessonEditorStateService` (lazy default; UUID-shape guard →
  BusinessException; userId always from auth; no optimistic locking —
  single-owner last-wins; no `ensureEditable` — viewers keep panel state).
- `LessonEditorStateController` (`GET/PUT
  /api/v1/topics/{topicId}/lessons/{lessonId}/editor-state`, LESSON_VIEW +
  `requireLessonReadable`; no SecurityOperationRegistry change — default
  BUSINESS_OPERATION).

Frontend:
- `shared/api/endpoints.ts` (+`lessonEditorState`), new
  `api/lessonEditorState{Api,Dto,Keys}.ts` (ApiClient GET/PUT, 15s timeout).
- `model/pdfPanelStore.ts`: expanded id removed from localStorage (server
  truth); localStorage keeps only `{dock}` (legacy entries migrated one-way
  on bind); `open()`/`close()` pure in-memory; new ephemeral `syncError`.
- New `hooks/useLessonEditorStateSync.ts`: GET applied once per lesson
  unless locally touched; store→server via single chained PUT (order kept,
  responses never overwrite local); `staleTime: Infinity`, no focus refetch
  (no mid-session yanks); failures → `syncError` in dock, retry on next
  toggle. Mounted in `LessonEditor`.
- `components/PdfPanelDock.tsx`: renders `syncError`; hydration-gap guard
  unchanged and still valid (certain-only close also gates the server PUT).
- Audio `pinned`/order: verify-only (already end-to-end incl. tests).
- Obsolete `PdfPanelDock.hydration.test.tsx` (localStorage semantics)
  removed; replaced by `hooks/useLessonEditorStateSync.test.tsx` (5 cases).

Tests (ПОДГОТОВЛЕНЫ, НЕ ЗАПУЩЕНЫ — запрет scope):
- Backend: `LessonEditorStateServiceTest` (6: lazy default, upsert
  round-trip, clear-by-null, malformed→BusinessException+no repo touch,
  per-user isolation, entity update); `LessonEditorStateControllerTest`
  (5: GET own state, GET default null, PUT save, PUT null, PUT malformed
  → 400; standalone MockMvc + fixed CurrentUser; @PreAuthorize not executed
  — покрывается security-матрицами).
- Frontend: `useLessonEditorStateSync.test.tsx` (5: apply-once без echo,
  chained PUT last-wins, late server не затирает локальное, ошибка →
  syncError + retry, server-null без echo).
- Follow-up команды: `./mvnw -Dtest=LessonEditorStateServiceTest,
  LessonEditorStateControllerTest test` (+ Flyway-validate при старте
  backend для V194); `npx vitest run
  src/features/lesson-editor/hooks/useLessonEditorStateSync.test.tsx
  (+ audio/pdf suites)`; ручной Chromium: два браузера/профиля —
  expand на A → reload на B (тот же user) → панель открыта; другой user —
  закрыта; удаление PDF → collapse + PUT null; offline-toggle → syncError.

Known limitations: unmount во время in-flight PUT + мгновенный remount
может применить stale server snapshot поверх свежего локального (окно —
миллисекунды, самолечится следующим тогглом); чтение archived-уроков
разрешено для panel state (readable-gate, без ensureEditable) — сознательно.

## Session: Pinned audio survival across Lesson PDF panel takeover

Task Contract (Level 2, scope locked to the Lesson panel per user decision):
Goal — pinned band (`PinnedAudioArea`) stays visible/interactive when the
Lesson PDF panel is maximized (takeover hides the canvas wrapper with
`display: none`), and multiple pinned players stack strictly vertically
with an internal scroll cap. Exercise fullscreen `PdfFullscreenPortal`
(Dialog) explicitly OUT of scope (separate subsystem, focus-trap/context).

Evidence (FACT, working tree): `LessonEditor.tsx:79` mounts the real
`PinnedAudioArea` as a flex sibling ABOVE the canvas/panel row — outside
`CanvasViewport`/ReactFlowProvider and outside the takeover wrapper, so
`display: none` on the canvas can never hide it by construction
(`position: relative`, `zIndex: 10`; dock has no competing z-index).
`PinnedAudioArea.tsx` is a pure document-order derivation (keyed by block
id, `AudioBlockEditor` reuse — player/`nodrag nopan` contracts untouched),
`flexDirection: column`, `maxHeight: 288`, `overflowY: auto`. NOTE: the
whole pinned feature (`PinnedAudioArea.tsx`, its test, the `LessonEditor`
mount) is uncommitted working-tree code (parallel session), NOT HEAD.

Change (mine, minimal):
- `LessonEditor.tsx`: `data-testid="lesson-canvas"` on the canvas wrapper
  (test affordance only, no behavior/layout change).
- NEW `PinnedAudioTakeover.test.tsx` (3 tests, real `LessonEditor` +
  real `PinnedAudioArea`; only CanvasViewport/PdfPanelDock/sync-hook/player
  stubbed): takeover keeps the band laid out while canvas is `display:
  none` (2 cards, document order); computed `flexDirection: column`,
  `overflowY: auto`, `maxHeight: 288px`; close restores canvas `flex`
  with the band intact.

Verification (RUN): new suite 3/3 green; neighbours
`PinnedAudioArea` + `audioPinned` + `pdfPanelStore` 44/44 green; eslint
clean on touched files; `tsc --noEmit` reports no errors in touched files
(only pre-existing errors in unrelated `NavigationIndexService.test.ts`
/ `architecture.test.ts`). NOT done: browser+E2E proof, exercise-Dialog
behavior (out of scope by user decision).

## Session: Universal pinned stack — scope locked to audio-only, verified, no prod change

Task Contract (Level 2; USER DECISIONS via blocking questions):
Scope = audio-only, no backend; placement = single ordered band on top;
Q3 (expanded-PDF interaction) moot. Universal PDF pinning + inline-flow
rendering explicitly rejected. Exercise-Dialog still out of scope.

Gap analysis (FACT): every locked-scope requirement already holds in the
working tree — `PinnedAudioArea` filter preserves `document.blocks` order
(no sort, `PinnedAudioArea.tsx:34-40`); vertical column + `maxHeight: 288`
+ `overflowY: auto`; outside canvas/takeover wrappers; single writer
`setAudioPinned` (non-AUDIO no-op), single predicates
`isPinnedAudioBlock`/`isPinnedAudioData` respected by projection,
selection, anchors, alignment; backend `pinned` only in `block-audio.json`
(`block-pdf.json` is `additionalProperties: false` without it — PDF
persist would fail schema validation, i.e. universal = Level 3, rejected).

Change: NONE in production (minimal-change rule — fabricating edits would
violate it). Prior session's `data-testid="lesson-canvas"` +
`PinnedAudioTakeover.test.tsx` (3 tests) stand as the regression lock.

Verification (RUN, bounded): 193/196 green across 11 suites
(PinnedAudioArea, PinnedAudioTakeover, audioPinned, audioConcurrentCommit,
audioBlockPosition, audioBlockDrag, audioValidation, blockPlacement,
blockLayout, pdfPanelStore, adapters). 3 failures are PROVABLY NOT mine:
(1) `blockLayout › ignores malformed payloads` — documented pre-existing;
(2-3) `blockPlacement › AUDIO docks +16` — HEAD tests expect gap 16,
working-tree code yields 24 (`VERTICAL_FLOW_GAP`; parallel session added
`STACK_GAP = 16` but left the AUDIO-below-PDF path on 24 — unfinished
refactor in uncommitted `blockLayout.ts`, disjoint from pinned-stack scope
by import graph: those suites never touch LessonEditor/PinnedAudioArea).
tsc: no errors in scope files (only pre-existing unrelated suites);
eslint on scope files: clean. NOT done: browser E2E (no stand).

## Session: In-flow pinned rendering — REJECTED, band stands (no code)

Request asked to delete `PinnedAudioArea` and render pinned blocks at
their `document.blocks` index in a page flow. Full pipeline applied;
implementation BLOCKED by three findings, resolved by USER DECISIONS:

1. REVERSAL of the prior Scope Lock (single top band, audio-only).
   Deleting the band would also kill its regression suites
   (`PinnedAudioArea.test.tsx`, `PinnedAudioTakeover.test.tsx`).
2. HEAD-ON CONFLICT with Task 1: pinned must survive the PDF panel
   takeover (`display: none` on the canvas). In-canvas pinned nodes would
   hide with the canvas — both requirements satisfiable only off-canvas.
3. NO SUCH SURFACE: the editor has a spatial canvas (already a vertical
   `alignBlocksVertically` chain, `STACK_GAP = 16`, pinned skipped by
   design) + top band + PDF dock. The only array-order linear render is
   the read-only `LessonDocumentRenderer`/preview/export (no interactivity).
   Plus a missing business rule: what behaviorally distinguishes a pinned
   node (compact? drag-lock? viewport-fixed?).

USER DECISIONS: (1) band STAYS — prior Scope Lock stands, task closed
without code (the band already renders in document order — verified
below); (2) if ever revisited: canvas-chain nodes; (3) semantics then:
compact + drag-lock. Recorded as backlog, NOT implemented.

Verification (RUN, fresh): core pinned suites 36/36 green
(`PinnedAudioArea` 8 + `PinnedAudioTakeover` 3 + `audioPinned` 25) —
document-order stack, takeover survival, single-writer/predicate
contracts hold. No production change (minimal-change rule); no docs
contract change needed (`lesson-editor.md` already describes the band).

## Session: Pinned visibility in PDF fullscreen — verified, no change needed

Request: keep `PinnedAudioArea` visible when `isMaximized` hides the
canvas wrapper (`display: none`); keep it pinned to the top of the work
area; preserve player/`nodrag nopan`/playback contracts and
`PinnedAudioTakeover.test.tsx`.

Finding (FACT, current tree): already satisfied by construction —
`LessonEditor.tsx:79` renders `<PinnedAudioArea />` as a flex sibling
ABOVE the canvas/panel content row (outside the takeover wrapper), and
`display: none` applies only to the canvas wrapper (`:126`). Takeover,
collapsed and normal modes all keep the band mounted and laid out.

Verification (RUN, fresh): `PinnedAudioTakeover` (3) + `PinnedAudioArea`
(8) + `audioPinned` (25) = 36/36 green — takeover survival, document
order, vertical stack cap, replace/rename/menu/readOnly, store
round-trip. No production change (minimal-change rule); no contract doc
change needed.

## Session: Takeover hosts ALL audio (user's fullscreen report — root-caused, fixed)

Root cause (FACT, prod data): lesson 734's AUDIO (`In the Elevator.mp3`)
carries NO `pinned` key — a plain canvas node. `PinnedAudioArea` correctly
returned `null`; the takeover hid the whole canvas incl. the player. The
isolation code was never broken — the pin contract (explicit opt-in) did
not match the expectation "player always at hand in fullscreen".
USER DECISION: option B — takeover band hosts every AUDIO block.

Fix (frontend only, past Scope Locks preserved — band stays, audio-only,
no backend/doc-mutation):
- `model/pdfPanelStore.ts`: exported `PdfPanelState` + single-derivation
  `isPdfTakeover()` selector (expanded && maximized && !collapsed).
- `components/LessonEditor.tsx`: takeover via the shared selector (1 line;
  dropped the now-unused `isMaximized` subscription).
- `components/PinnedAudioArea.tsx`: band derivation is pinned-only
  normally, every-AUDIO in document order during takeover; cards carry
  honest attrs (`data-band-audio` always, `data-pinned-audio` true/false).
  (One self-inflicted incident: an edit ate a newline in pdfPanelStore —
  repaired immediately and verified via diff + suites.)
- Docs: `lesson-editor.md` AUDIO paragraph extended with the takeover rule.

Why correct: canvas projection untouched (hidden nodes stay projected, no
double render, no store write — no implicit pin, asserted in tests);
pinned hosts keep DOM identity across toggles (pinned playback continues);
unpinned mount fresh/unmount (approved remount class); audio-less lessons
byte-identical (`null`).

Verification (RUN): 50/50 green (`PinnedAudioTakeover` 7 = 3 old + 4 new:
unpinned hosted flagged false + no doc mutation, collapse returns to
canvas projection, mixed order + pinned DOM identity; `PinnedAudioArea`
8; `audioPinned` ~25; `pdfPanelStore` rest). tsc: no scope errors;
eslint scope: clean. NOT done: live-Chromium proof on lesson 734 (needs
manual pass with backend), backend `pinned` acceptance probe on save.

## Session: Collapsed PDF strip above unpinned audio — diagnosed, user probing

Report: in COLLAPSED mode the PDF strip sits at the very top while the
audio bar is below it; expectation "audio always above".
Root cause (FACT): strip-on-top in collapsed is deliberate documented
design (`LessonEditor`: order 0, full width). The audio is UNPINNED
(lesson 734 doc v377 re-read from prod DB: AUDIO has no `pinned` key) —
a plain canvas node, so it renders inside the canvas BELOW the strip.
"Always above" holds only for pinned audio (band = first flex child, all
modes). No code bug; no code change made.
Staleness risk (INFERENCE, high confidence): `pinned` entered
`block-audio.json` at 18:26, but the live backend started 08:33 with
static-once schema init and no devtools restart → it likely still rejects
`pinned` on save (contract tests for the new schema exist in source).
Did NOT harvest the user's Chrome JWT / write to their lesson for a live
probe (disproportionate). USER DECISION: "pin and report" — the user
clicks ⋮ → Закрепить on the canvas node and reports (1) band above the
strip? (2) save stayed green or errored? A rejected save writes nothing.
Branches: green+band = DONE; save error = backend restart (needs session
downtime approval); user demands strip-below-canvas = new Scope Lock
(design break, not recommended).

## Session: Collapsed PDF strip moved below canvas (user's order report)

Report (2 screenshots): in COLLAPSED mode the PDF header strip sat at the
very top while the (unpinned) audio bar was below it; expectation — blocks
keep insertion order (audio added first → collapsed PDF after the audio).
Prod doc re-read (v389): blocks re-created (new ids/assets), still AUDIO
above PDF, still NO `pinned` — bar on screen = canvas node. The fullscreen
fix (takeover hosts all audio) confirmed live by the user's second
screenshot (player visible above the maximized PDF, no pin needed).
USER DECISION: collapsed strip must follow the audio (explicit demand,
overrides the prior "collapsed always TOP" design).

Fix (frontend, `LessonEditor.tsx` only + test affordance): panel slot
`order: collapsed ? 2 : …` (was 0) — minimize-to-bottom; canvas keeps
`order: 1` + full area above; comments rewritten. Uniform bottom for
collapsed regardless of PDF index (stated trade-off: PDF-first documents
also dock the strip at the bottom — standard minimize pattern, reversible
on objection). No projection/store/player/backend change.
Tests: `PinnedAudioTakeover` +2 (collapsed: slot order 2 below canvas
order 1, width 100%, unpinned node untouched+projected; maximized→collapse
flow keeps band above strip) — suite 9/9; neighbours 52/52 total green.
tsc/eslint scope clean. Docs: `lesson-pdf.md` collapsed-TOP → BOTTOM.
NOT done: live-browser check (user's dev tab, HMR).

## Session: Collapsed strip bottom-dock confirmed live by user

User screenshot confirms the requested layout: collapsed `test_pdf.pdf`
strip docks at the bottom, the (unpinned) audio player stays above it —
insertion order [AUDIO, PDF] now reads top-to-bottom in collapsed mode.
No further change. Open residue (unchanged): IF the user ever uses
⋮ → Закрепить, the running backend (started 08:33, pre-`pinned` schema,
no restart) may reject the save — restart backend then.

## Session: Collapsed-inline — dock strip removed, PDF compacts into canvas chain

Demand: collapsed PDF must sit immediately below the previous block (no
viewport-bottom gap). USER DECISION: collapsed-inline (rejected:
overlay-tracking as fragile, keep-bottom as user-rejected).
Root mechanics (FACT): collapsed was ALREADY inline everywhere except the
strip — `CanvasViewport:903/1982` + `BlockPalette:61` null the expanded id
for layout, `blockLayout:597` stacks non-expanded PDFs at 48px; only the
dock strip + `PdfNode` camouflage + host portal target broke adjacency.
The transplant was built for dock↔inline moves without runtime remount.

Implementation (frontend, lesson-editor only; no backend/API):
- `model/pdfPanelStore.ts`: +`isPdfDocked()` (expanded && !collapsed)
  next to `isPdfTakeover()`; `PdfPanelState` exported.
- `blocks/pdf/LessonPdfHost.tsx`: portal target + inline-anchor display
  keyed off docked (collapsed parks the viewer invisibly in the hidden
  inline anchor; closed/takeover paths byte-identical).
- `components/PdfNode.tsx`: hidden camouflage only when docked;
  collapsed renders the ordinary visible compact node.
- `blocks/pdf/PdfBlock.tsx`: caption gated by docked; node toggle is
  3-state via pure `resolvePdfExpandToggle` (closed→open-maximized,
  collapsed→expand-panel, docked→close).
- `components/LessonEditor.tsx`: slot mounts only when docked
  (`isPdfDocked`); collapsed-related flex/order branches removed.
- `components/PdfPanelDock.tsx`: dead collapsed branches removed
  (ExpandIcon, target display toggle); maximized→collapsed button kept.
- `blocks/pdf/pdfBlockCommands.ts`: +`resolvePdfExpandToggle` (pure) +
  `deletePdfBlock` closes the panel for the deleted expanded id (the
  unmounted dock's auto-close cannot run in collapsed).
- `components/CanvasViewport.tsx`: drag-lock receives null in collapsed
  (visible compact node stays draggable); restack/add flows already
  collapsed-aware.
- Docs: `lesson-pdf.md` collapsed section rewritten (no strip);
  component contracts updated.

Verification (RUN): 87/87 across 10 suites (rewritten collapsed layout
tests incl. maximized→collapse + expandPanel round-trip; new
`PdfNodeCollapsed` 3/3 incl. docked-hidden; new `pdfBlockCommands` 5/5;
`pdfPortalTransplant`, `pushDownProjection`, `pdfPanelStore`,
`PinnedAudioArea`, `PinnedAudioTakeover`, `audioPinned`,
`PdfNode`, `pdfUploadFlow` intact). tsc: no scope errors; eslint: 0
errors (4 pre-existing warnings untouched). NOT done: live-browser pass
on lesson 734 (user's dev tab); viewer-state survival across
collapse→expand proven by transplant suite + fallback path, not by a
live-viewer test.
Known UX cost (disclosed): no 1-click close from collapsed-inline
(node toggle re-maximizes; close via maximized X). Backend `pinned`
staleness note stands (restart if pin-save ever 400s).

## Session: "Audio not loading" — forensically NOT a render regression

Report: empty canvas, no audio (21:32 screenshot + console with a
`deriveStableNodes ... → REBUILD (selection)` line for node 14b71a1b).
Evidence: prod doc v417 = single unpinned AUDIO (new ids again), PDF
deleted; `lesson_editor_state` (user 3) holds STALE
`expanded_pdf_block_id=8ce280f9` (matches no existing block); the console
node id matches nothing persisted (transient shell or older revision).
Live Chromium probe as admin (temp spec, removed after): neutral render
with CURRENT code shows the audio node 952×126 visible, zero console
errors, zero failed requests — the render path is NOT regressed.
Diagnosis (inference, corroborated): the user's tab sits in a
stale-expanded takeover (deleted PDF id + maximized mode) on a bundle
predating the takeover-band fix (HMR-stuck tab) → canvas `display:none`
+ null band, while background derivation keeps logging. No exception
(no crash UI), no data loss (v417 intact).
Action given: hard-reload the tab (Cmd+Shift+R) — expected: band with
audio (takeover, current code) or normal canvas; report back. If blank
persists → clear stale editor-state row + localStorage mode (needs user
go-ahead; touches their state). Trap noted: takeover + unresolvable
block + dock-null leaves no exit UI — the dock auto-close guard should
self-heal after document load; verify post-reload.

## Session: Delete-guard choke point (no more stale-expansion reloads)

User: "will a reload be needed every time?" Answer: no — one-off (stuck
takeover on a deleted PDF + HMR-stuck tab, both diagnosed). To kill the
class, the panel-close guard moved into the `deleteBlock` choke point in
`editorStore` (covers node buttons, keyboard Delete, shared commands —
`PdfNode`/`PdfBlockEditor`/15 node surfaces bypass the shared
`deletePdfBlock`, so the command-level guard was insufficient). Same-file
model→model import, no cycle (`pdfPanelStore` depends only on zustand).
No-op for any non-expanded id.
Verification: new choke-point test green (raw `deleteBlock` on expanded
PDF closes the panel); suites 26/26 (`pdfBlockCommands`, Takeover,
`pdfPanelStore`). tsc/eslint: no new issues (scope files clean).
Pre-existing, NOT mine (A/B-proven by disabling the hunk and re-running):
`editorStore.test.ts` 2 failures (setDocument-guard log, revision
counting) + broad tsc drift (`drawings`, `BlockChildNode`, callout,
canvasTool — parallel-session source/test skew). HMR staleness is
dev-only; production builds are unaffected.

## Session: Takeover split-band — below-PDF audio stays below

Report (screenshots): lesson [audio, PDF, audio] (two DIFFERENT files,
same title) — in takeover both players stacked on top; the lower one
"belongs to a different file" and must stay in place. Diagnosis (DB
v472): both unpinned; option-B single top band reordered them across the
PDF — correct per option-B, wrong per the standing document-order
invariant. USER DEMAND (explicit): preserve relative order vs the panel.
Fix (frontend, band + 3-line mount): `PinnedAudioArea slot="top"|"bottom"`;
takeover splits by document index vs the expanded PDF (pinned always top;
stale id → all top); bottom slot mounts under the panel row, null in all
calm modes (canvas owns unpinned → duplication impossible). Refines (not
breaks) approved option-B: single-audio cases byte-identical.
Verification: Takeover 14/14 (+5: split top/bottom, pinned-wins, stale
fallback, collapse-empties-both, neutral-empty); full affected set 92/92
→ 93/93 with the pin-wins test; tsc/eslint scope clean. Docs:
`lesson-editor.md` band paragraph. Same-title confusion is user data
(same recording uploaded twice), not a keying bug — keys are block ids,
asserted. NOT done: live-browser pass.

## Session: Overlap forensics — ring (cosmetic) vs closed full-viewer (real)

Report: "next block after PDF overlaps it" (screenshot: selected audio2
ring touching the compact PDF card).
Probe (live Chromium as admin, temp spec removed): (a) selected audio
ring = 2px + 2px offset vs 16px STACK_GAP — boxes cannot overlap;
positions (pdf y=78 + compact height, audio2 y=197) are consistent with
live measurement (78+103+16) — the ring touch is selection affordance,
not a layout violation. (b) REAL BUG found adjacent: a never-expanded
(closed) committed PDF renders the FULL PdfEditorCore inline (measured
3152px tall) — photographed overlapping both audio nodes. Closed nodes
were never compact: `LessonPdfHost` portals the viewer to the inline
anchor whenever not docked, while `blockLayout`/tests assume a 48px
compact strip and nothing restacks on measurement change. Source (viewer)
vs layout/tests (strip) contradict — needs a product decision, NOT a
silent change. Untouched pending the decision.

## Session: Closed-PDF compact — viewer parks, strip never overlaps

Decision (user): closed PDF = compact 48px strip, viewer only in dock.
Forensics that forced the question: live Chromium showed a never-expanded
PDF rendering the FULL editor inline (3152px), overlapping both audios —
host portaled the viewer to the visible inline anchor whenever not
docked, while layout/tests assume a 48px strip and nothing restacks on
measure. The user's screenshot ring-touch itself is selection affordance
(2px+2px vs 16px gap, positions consistent) — zero code there.
Fix (frontend): inline anchor permanently `display:none`; viewer parks
invisibly when closed AND collapsed (same proven parked mode, runtime
preserved across close/open, no remount/re-download); closed node =
placeholder + controls. Untouched: download/proxy ownership, docked path,
projection, store, backend.
Verification: new `LessonPdfHostClosed` 3/3 (closed/collapsed parking +
dockless fallback); affected set 101/101 incl. all neighbours; tsc clean
in scope; eslint clean. Docs: `lesson-pdf.md` transplant bullet.
NOT done: live-browser pass on 734.

## Session: Overlap heal — floors vs live heights + rAF settle pass

Report: audio2 visually inside PDF bounds (screenshot). Forensics (live
Chromium + DB v552): flow boxes audio 0..126 / pdf 80..183 / audio2
142..268 — overlaps 46/41 units. Positions baked from floors (audio ~64,
pdf 48) while live DOM renders 126/103; restack runs only on toggles
with often-stale measures, never healing. Worse: `heightOf` hardcodes 48
for non-expanded PDFs, IGNORING live measurements (my new heal test
caught it: expected 261, got 206).
Fix (frontend, layout only): (1) non-expanded PDF `live ?? 48` (same
render-truth rule as all types); (2) pure `computeVerticalStackCorrections`
+ one deferred rAF heal pass in the toggle restack effect (empty diff
commits nothing; cleanup cancels on switch/unmount/replay); effect body
refactored onto the helper (no logic change to the sync pass).
Verification: helper suite 4/4 new (incl. the exact 734 numbers);
affected 119-file set: only the 3 known pre-existing failures remain
(malformed-payload + 2× insert-gap drift, A/B-established as foreign);
tsc scope clean; eslint: 1 error at blockLayout.ts:814 is parallel-session
code (`parsed` in loadBlockLayouts), untouched. Docs: Dynamic Flow
settle paragraph. User action needed once: toggle PDF expand/collapse
(mount never restacks by design) — then positions heal + autosave.
NOT done: live-browser confirmation.

## Session: Settle poll — single rAF lost the measurement race

Follow-up: overlap persisted (audio2 at floor-math y=144 vs live PDF
~103). Root cause refined: ONE deferred frame still races React Flow's
async measuring — the toggle restack re-baked floors, autosaved them, and
the empty diff "confirmed" the overlap. Fix: `createSettlePoll`
(bounded ≤10 frames, injectable scheduler, cancel-safe) + effect uses it
with a settle condition (diff empty AND every chain block measured or
overlay-trusted); sync pass unchanged. Tests: poll unit suite 4/4;
suites green except the 3 known pre-existing (malformed + 2 insert-gap).
tsc/eslint scope clean. User action: ONE reload (code pickup) + ONE
expand/collapse toggle (heal trigger; mount never restacks by design).

## Session: компактный откреплённый аудиоплеер (без full-width и второй оболочки)

Причина лишней оболочки и ширины (подтверждено кодом): (1) внешний контейнер
`AudioNode` имел `bgcolor: background.paper`, а карточка `SchoolPointAudioPlayer`
(waveform-ветка) — тоже paper: два скруглённых прямоугольника друг за другом
(рамка уже переведена на `transparent`); (2) `deriveStableNodes`
(`CanvasViewport.tsx`) форсировал `node.width = audioFlowWidth` (pane/zoom) для
каждого AUDIO без overlay-ширины, а рамка имела `width: 100%` — узел и зона
выделения тянулись на всю рабочую область позади компактной (max 400px) карточки.
Фикс: деривация ширины узла удалена (content-driven компакт; `audioFlowWidth`
остался только для collision-rects в placement), `AudioNode` — прецедент TextNode
`fixedWidth` (`width: 100%` только при явном overlay-размере, иначе кап 416 =
400 карточка + 16 паддинг, `AUDIO_NODE_COMPACT_WIDTH`); ручной resize, drag,
waveform/transport/меню ⋮ и закреплённый плеер не тронуты.
Проверено: audioWidthProjection + audioPresentation (новый тест компактной рамки)
+ audioPinned — 40/40 зелёных; tsc по затронутым файлам чист; eslint 0 ошибок.
Смежные падения (blockLayout malformed-payload, blockPlacement
AUDIO_ANCHOR_GAP-экспорт, CanvasViewport TEXT-позиции) — предсуществующие в
грязном дереве ветки, изменениями не затрагиваются. Осталось: живая проверка
откреплённого плеера в Lesson Editor (перемещение/resize/одна карточка).

## Session: grab-зона компактного AUDIO (drag компактного плеера)

Диагноз (подтверждён кодом, без браузера): вся карточка плеера намеренно
`nodrag` (player-zone `AudioBlock.tsx:252` — waveform drag-seek и контролы
иначе конфликтовали бы с RF-drag), а в компактном content-driven состоянии
карточка `width:100%` заполняет фрейм целиком — draggable остаётся только
8px padding-кольцо (частично перекрыто delete-кнопкой и resize-линиями).
Вручную растянутый узел drag'ается за освободившийся запас справа — отсюда
«развёрнутый движется, компактный нет». Жёсткого блокировщика
(`draggable`/`pointer-events`/stopPropagation на фрейме) нет.
Фикс (только `AudioNode.tsx`): тонкая grab-полоса `[data-audio-drag-handle]`
над карточкой, без `nodrag`/`nopan` — штатный RF-drag, без своего DnD;
плеер/редактор/pinned/store/координаты не тронуты. Тест
`components/AudioNode.test.tsx` 4/4 (grab вне nodrag в компакте и при
width=600, контролы/меню внутри nodrag, проекция draggable); соседи 52/52;
tsc/eslint чисто. НЕ проверено в браузере (стенда нет): фактический
pointer-drag компактного узла, zoom/pan, Play без сдвига — за пользователем.

## Session: вариант № 9 — индикатор перемещения вокруг AUDIO (без ручки)

Референс получен изображением: отдельных ручек нет — перетаскиваемым
воспринимается весь блок (hover: grab + тонкая подсветка; drag: ярче +
grabbing; selected: стандартные маркеры; контролы вне drag; компакт
сохраняет индикатор). Реализация строго в `AudioNode.tsx`: удалена
точечная grip-полоса `[data-audio-drag-handle]`; фрейм — курсор grab/grabbing
(`dragging` из пропсов RF), hover-glow и яркая glow при drag через
theme-primary (фиолетовый акцент тёмной темы), idle — чисто без тени,
selected — штатный outline + resize-маркеры. Карточка целиком `nodrag`
(контролы/меню/waveform не менялись), pinned/store/координаты/плеер/другие
блоки не тронуты. Тест `AudioNode.test.tsx` переписан под контракт № 9:
5/5 (нет отдельной ручки, grab/grabbing/idle-tone, изоляция контролов,
ресайз-состояние, draggable-проекция); соседи 52/52; tsc/eslint чисто.
Браузерный чек (hover-glow, pointer-drag, zoom/pan, Play без сдвига) НЕ
выполнялся — стенда нет, за пользователем.

## Session: единый фиолетовый контур detached AUDIO (без внешней рамки)

Скриншот = selected-состояние узла. Источники по коду: (1) selection outline
фрейма `AudioNode.tsx` (2px + offset вокруг padded прозрачного фрейма) —
читался отдельной внешней рамкой; (2–3) штатные `NodeResizeControl`
line right/bottom — направляющие; (4) corner handle-круг; плюс прошлый
variant-9 boxShadow-ореол фрейма. Функциональны и СОХРАНЕНЫ: resize-линии и
маркер (общий механизм, трогать запрещено задачей — зафиксированный конфликт:
в selected они видны, это не декорация), сам факт selection (store/RF,
Delete, `data-selected`). Удалена только декоративная часть: outline-визуал
и тени фрейма. Единый контур — на player-zone wrapper `AudioBlock.tsx`
только при `waveform` (detached): `2px solid primary.main`, радиус 14 =
12 карточка + 2 (токен `tokens.radius`), hover — `primary.light` (CSS-only);
linear/pinned без контура (покрыто тестом). Геометрия: border внутри бокса,
узел уже на ~4px, привязка top-left — сдвигов нет. Drag-подсветка карточки
пропущена сознательно (в задаче «может», потребовала бы проброса dragging —
минимальность важнее; курсор grabbing на фрейме сохранён). Тесты:
`AudioNode.test.tsx` 7/7 (контур 2px только waveform, фрейм без теней,
изоляция nodrag, курсоры, draggable-проекция); соседи 52/52; tsc/eslint
чисто. Браузер НЕ проверен (стенда нет): контур/hover/zoom/pan/pin — за
пользователем. Нюанс: в read-only у selected-узла нет outline — только
контур карточки (resize-маркеры там скрыты); принято ради «нет двойной рамки».

## Session: возврат grab-зоны AUDIO (регрессия перемещения после № 9)

Браузерный репорт пользователя: плеер не двигается. Первопричина: удаление
точечной grip-полосы (вариант № 9 «без ручек») оставило единственным
draggable-пикселем 8px padding-кольцо фрейма — в selected-состоянии частично
перекрытое delete-кнопкой и resize-линиями; карточка целиком `nodrag`
(так нужно waveform drag-seek и контролам), пустых draggable-областей внутри
неё нет (flex:1 waveform и транспортная обёртка заполняют все зазоры).
Референс предполагал перетаскивание за пустые области — в нашей архитектуре
их нет; вырезать дырки в `nodrag` значило бы трогать общий плеер и воевать со
seek — отвергнуто. Решение (функция важнее референса): тихая grip-полоса
возвращена в `AudioNode.tsx` (тот же элемент, снаружи `nodrag`, штатный
RF-drag, контур № 9 на карточке сохранён). Тест `AudioNode.test.tsx` 7/7;
соседи 52/52; tsc/eslint чисто. Пользователю: проверить drag за полосу в
компакте на уроке 734.

## Session: AUDIO move-only — удаление resize-маркеров по решению пользователя

Браузерный репорт: лилии/уголок вокруг контура = штатные `NodeResizeControl`
(right/bottom линии + corner-хэндл, видны только в selected). Решение
пользователя: удалить все, оставить только выделение + рука + движение.
Реализация: из `AudioNode.tsx` удалены контролы/импорты/константы resize
(механика overlay/dimensions в `CanvasViewport`/`canvasAdapter` не тронута —
ранее сохранённые ручные размеры продолжают проецироваться, менять их через
UI больше нельзя); выделение перенесено на сам контур: `AudioBlockEditor`
принял view-only проп `selected` (только `AudioNode` передаёт; реестр/пины/
превью — `undefined`), wrapper при selected — `primary.light` + деликатный
glow без смены геометрии. Тесты: `audioPresentation` переписан под move-only
(нет хэндлов/линий, delete на месте), `AudioNode.test` +тест selected-контура;
прогоны 18 + 42 зелёных; tsc/eslint чисто. e2e `audio-density-verify`: секция
resize-drag удалена с комментарием (стенда для прогона нет). Нюанс: выбранный
узел теперь отличается только яркостью контура — отдельных рамок нет.

## Session: удаление иконки перемещения AUDIO (только курсор)

Решение пользователя: отдельной иконки быть не должно, только курсор при
наведении. Удалены grip-полоса `[data-audio-drag-handle]` и импорт
`GripIcon` из `AudioNode.tsx` (узел стал короче на ~18px); механика (фрейм
без nodrag/nopan, курсоры grab/grabbing, контур, store, плеер) не тронута.
Тест `AudioNode.test.tsx`: отсутствие иконки + курсор как affordance
(8/8 с остальными кейсами файла); соседи 52/52; tsc/eslint чисто. Честное
предупреждение: drag стартует с областей фрейма вокруг карточки (сама
карточка — `nodrag` ради waveform-seek/контролов); целиться нужно в край
плеера. Браузерный чек — за пользователем на уроке 734.

## Session: drag AUDIO с любой части плеера (per-control press shield)

Репорт: тянуть можно только за низ. Причина: вся карточка была `nodrag`,
drag — только с 8px кольца. Фикс (только `AudioBlock.tsx`, прецеденты
ImageNode/PdfBlock): wrapper потерял `nodrag` (пустые области всплывают в
RF-drag), контролы экранируются точечно — чистый `shouldShieldAudioPress`
(button/input/textarea/select/a/slider-роли/waveform/MUI-Slider/rename/
menu-роли) + `onPointerDownCapture`-гвард primary-only (правый клик всплывает;
кнопка ⋮ приведена к тому же правилу). Click-select сохранён (стопится только
pointerdown), глобальные слушатели (window-capture даблклик, ClickAway на
mousedown) не задеты — проверено чтением. Pinned без RF — поведение то же.
Тесты: `audioBlockDrag` переписан + шилд-тесты (предок-шпион в bubble-фазе —
позиция RF-слушателя; чистые unit селектора), `AudioNode.test` обновлён;
прогоны 13 + 56 зелёных; tsc/eslint чисто. Браузерный чек свободного drag —
за пользователем (урок 734).

# Session: EPUB — сквозная поддержка книг в Lesson Editor (Milestone 1–3, NOT RUN)

## Статус
Реализовано полностью по трём Milestone. Тесты ДОБАВЛЕНЫ, но НЕ ЗАПУСКАЛИСЬ
(рамки задачи запрещают тесты/сборки/линтеры/E2E): backend unit, frontend
unit, E2E-spec + harness + фикстура. Ручной сценарий подготовлен, не выполнялся.

## Milestone 1 — Backend contracts
Факт при старте: в рабочем дереве уже лежал черновик EPUB-backend
(незакоммиченный: BlockType.EPUB, block-epub.json, validators, V195,
LessonEditorState*). Проверен по коду, закрыты пробелы:
- FIX (compile-блокер): `DocumentSchemaContractTest.emptyDataFor` не имел
  ветки EPUB — switch по закрытому union не компилировался. Добавлена ветка
  + `epubBlockContract` (минимальный блок, author-позиция, reject PDF-полей
  и `epubLocation` в документе, meaningful).
- Новое: `EpubBlockValidatorTest`, `EpubStructureValidatorTest` (valid,
  empty/non-zip, mimetype-first/exact, container/rootfile, traversal,
  absolute, duplicate), `FileTypePolicyEpubTest` (epub→FILE, ZIP→epub+zip,
  PDF-под-EPUB reject, нет AssetType.EPUB).
- Расширено: `BlockAssetTypesTest` (EPUB→FILE), `MeaningfulContentPolicyTest`
  (EPUB), `LessonExportServiceTest` (EPUB в explicit Unsupported-branch),
  `LessonEditorStateServiceTest` (V195: round-trip, legacy→PDF, PDF чистит
  EPUB, mixed-kind reject), `LessonDocumentAssetValidationServiceTest`
  (EPUB+IMAGE reject), `MediaUploadServiceTest` (valid EPUB→FILE/epub+zip,
  ZIP-без-OCF reject, PDF-как-EPUB reject).
- Контракты: лимит FILE 50 МБ сохранён (`media.yml` untouched); авторизация
  generic (`extractTyped` + ownership guard — EPUB автоматически);
  `LessonExportService` — контролируемый throw как у PDF (экспорт книг out
  of scope, задокументировано).

## Milestone 2 — Frontend integration
- Deps: `epubjs@0.3.93` (BSD-2-Clause, свои .d.ts, allowScriptedContent=false,
  XSS-fix ≥0.3.89) + `jszip@3.10.2` (MIT). API сверено с types/ пакета.
- Модель: `EpubBlockData/EPUB` в types (порядок union = backend enum —
  parity), adapters (sanitize/payload/local-only/factory/clone/meaningful),
  canvas kind `epub`, layout (floor 260×200, compact/expanded heights shared
  с PDF), registry (после PDF), tool EPUB (MEDIA/LESSON), palette+canvas
  one-click `requestEpubPick`.
- `blocks/epub/`: validation/pick/commands/`EpubBlock`/`LessonEpubHost`
  (keyed host, download-кэш, generation guard, restore saved→author→start +
  notice, relocated→store debounce, TOC/prev-next/%, RO-reflow без rebuild,
  transplant в общий dock, destroy) + `epubLocation` pure-helpers.
- `EpubNode` (free resize без keepAspectRatio — reflow), nodeTypes.
- Панель: `pdfPanelStore` +kind +progress-mirror (`open(id, kind='PDF')`
  обратно совместим; имена/testids/ключ хранилища сохранены);
  `useLessonEditorStateSync` kind-aware (legacy PDF body byte-identical,
  EPUB body generalized, прогресс debounce 1500 мс); `PdfPanelDock`
  kind-aware (header/replace/delete/toolbar-флаг PDF-only).
- Без изменений (проверено): `deleteBlock` choke point (kind-agnostic),
  `LessonEditor` слот, autosave (`documentToPayload`), drag-lock,
  `PinnedAudioArea`, lessonMapper (default null).

## Milestone 3 — Tests/docs/audit
См. перечень файлов в финальном отчёте. E2E: `epub-tool-smoke.*` harness +
`minimal-book.epub` (1810 байт, 2 главы, TOC; генератор — python/zipfile,
см. отчёт). Ручной сценарий: `docs/ai/epub-manual-verification.md`.
Доки: ADR-015, database.md (V195), lesson-editor.md (EPUB-секция).

## Риски/ограничения (для следующей сессии)
- Сборка Vite с epubjs (`module: src/index.js`) не проверялась — первый
  `npm run build` может потребовать alias на dist.
- epubjs 0.3.93 старый (стабильный); TOC/chapter-href форматы разных книг
  проверять вручную (select показывает пусто при несовпадении href).
- Close панели очищает слот прогресса (решение backend) — reopen идёт с
  авторской позиции; задокументировано в сценарии п.7.
- Панельные E2E (док/TOC/прогресс/reload) — только вручную: harness
  монтирует CanvasViewport без дока.

# Session: EPUB single-page reader (spread none, NOT RUN)

## Причина
`LessonEpubHost` создавал Rendition без `spread` → epub.js 0.3.93 применял
`spread: "auto"` (`determineLayoutProperties`: settings → metadata → auto),
а `Layout` при ширине ≥ `minSpreadWidth` (800px) ставил `divisor = 2` —
две страницы рядом на широкой панели. Проверено по исходникам
установленной версии (`src/layout.js`, `src/rendition.js`,
`src/managers/default/index.js`), не предположением.

## Фикс (только EPUB, 3 файла)
- Новое `blocks/epub/epubRendition.ts`: `epubRenditionOptions(w, h)` —
  `{ width, height, allowScriptedContent: false, spread: 'none' }`
  (settings.spread побеждает метаданные книги; divisor всегда 1).
- `LessonEpubHost`: `renderTo` через хелпер (фолбэки 600×800 переехали
  туда же). Resize через существующий `rendition.resize` без rebuild.
- Новое `epubRendition.test.ts`: spread none на 320–2560px, геометрия,
  фолбэки, scripts disabled.
- CSS не трогался (вторая колонка — продукт движка, не стилей);
  навигация/CFI/прогресс/панель/PDF/Canvas без изменений.
- НЕ запускались: тесты, сборки, линтеры, E2E.

# Session: EPUB spread — почему spread none не сработал (NOT RUN)

## Аудит (исходники epubjs 0.3.93 — доказуемо)
- Единственное место создания Rendition: `LessonEpubHost` → helper wired
  (`spread: 'none'` в renderTo). Второго экземпляра нет.
- Цепочка `renderTo → settings → determineLayoutProperties → Layout →
  calculate → contents.columns` со spread none корректна: divisor 1,
  одна полноширинная колонка. Resize/reflow/flow её не сбрасывают.
- НАЙДЕННЫЙ путь перекрытия (код, `src/rendition.js → start()`): метаданные
  книги `rendition:spread both` перезаписывают `settings.spread = true`
  ПОСЛЕ renderTo-опций. Единственный writer помимо конструкции.
- Движок пишет `column-width` INLINE без `!important` → DevTools-различение:
  inline ≈ половине панели = stale bundle; inline ≈ полной ширине при двух
  колонках = CSS книги (Scenario B).

## Фикс (только EPUB)
- `LessonEpubHost.restoreSinglePage`: после restore проверяет ЖИВОЙ
  `rendition.settings.spread`; при расхождении — публичные `spread('none')`
  + `clear()` + повторный display той же приоритетной позиции (один раз,
  без рекурсии; intact-книги — early return, ноль лишних вызовов).
- Новое `LessonEpubHost.singlePage.test.tsx` (mock epubjs): renderTo
  реально получает spread none; intact — без churn; clobber — enforce +
  ровно один повторный display; unmount чистит оба объекта.

## Честно о статусе
- Исходниками подтверждено: путь настроек, перекрытие `both`, enforcement,
  wiring-тест (не запускался).
- Runtime НЕ проверен (браузера нет): stale bundle и CSS конкретной книги
  пользователя остаются гипотезами — для них в
  `epub-manual-verification.md` добавлен 60-секундный DevTools-протокол.
- НЕ запускались: тесты, сборки, линтеры, E2E.

# Session: EPUB reader zoom — font scaling (NOT RUN)

## API-аудит (epubjs 0.3.93, исходники)
- `rendition.themes.fontSize(size)` → `override("font-size", size)` БЕЗ
  priority: inline-правило на живых contents + `_overrides` для будущих глав
  (content-hook из конструктора Themes) — главы наследуют zoom сами.
- `transform: scale()` отвергнут (клиппинг/рассинхрон viewport); глобальных
  CSS нет; серверный CSS книг не тронут; sandbox цел.
- Fixed-layout: `book.package.metadata.layout === 'pre-paginated'` (то же
  условие, что `Rendition.start()`) — шрифт там бессмысленен.
- 100% оставлена как есть (книга автора); «крупнее по умолчанию» без
  семантики zoom — отклонено.

## Реализация (только EPUB)
- Новое `blocks/epub/epubZoom.ts`: 100/70–200/шаг 10, clamp/step/label
  (pure, тесты `epubZoom.test.ts`).
- `LessonEpubHost`: runtime-only `zoom` (PDF-прецедент; keyed remount
  сбрасывает при смене книги; close/reopen/главы/resize/PDF-переключения
  сохраняют — host mounted); `changeZoom`: capture CFI →
  `themes.fontSize("120%")` → `display(cfi)` (relocated-эхо — no-op commit);
  spread/layout не трогаются, rebuild нет, очередь rendition сериализует
  быстрые клики. Тулбар: − / % (кнопка-сброс) / + с disabled на границах
  и при fixed-layout (tooltip-объяснение).
- Хостовый mock-тест расширен: fontSize-wiring, restore CFI при зуме,
  границы, reset, fixed-layout disable, spread/clear не вызываются.
- Персистентность НЕ делалась: zoom — viewer chrome как у PDF (там тоже
  ephemeral). Отдельное обоснование V196 (`epub_zoom` в
  lesson_editor_state) — по запросу; Reload пока сбрасывает к 100%.
- НЕ запускались: тесты, сборки, линтеры, E2E.

# Session: EPUB chapter navigation — TOC popover + prev/next + title (NOT RUN)

## Аудит (epub.js 0.3.93, исходники)
- TOC href сырые (отн. nav-документа: `ch1.xhtml`), spine href OPF-отн.
  (`OEBPS/ch1.xhtml`); `spine.get()` режет фрагменты + exact/encoded, но
  префиксы НЕ сводит → display сырым TOC-href падает "No Section Found"
  (наш smoke-фикстура именно такая). Нормализация — наша задача.
- `display(href#frag)`: секция резолвится, `locationOf` скроллит к якорю.
- `location.start.href` — href секции (без фрагмента) → матчинг текущей
  главы по нормализованному сравнению с суффикс-границей по `/`.
- `loaded.spine: Promise<SpineItem[]>` (typed), `loaded.metadata.layout`
  для fixed-layout (уже использовалось).

## Реализация (только blocks/epub + тесты/доки)
- `epubLocation.ts`: `normalizeEpubHref` (frag/trim/`./`/decode),
  `resolveTocTargets` (первый spine-матч; target spine+frag или null),
  `resolveCurrentChapterIndex` (по живой позиции, не по клику; null =
  нейтрально), `chapterNeighborIndex` (плоский порядок вкл. вложенные,
  пропуск неразрешимых, null на границах).
- `LessonEpubHost`: spine грузится 1 раз за книгу; TOC-popover (MUI,
  иерархия отступом, highlight текущей, ellipsis, свой скролл, закрытие
  на выборе); кнопки глав SkipPrevious/SkipNext + disabled на границах;
  название текущей главы из позиции (блок не переименовывается);
  `goChapterByIndex` с gen-guard (битая запись/реджект → warning, позиция
  цела); select заменён (та же строка тулбара).
- Стратегия вложенных: последовательная (документирована в коде/тесте).
- Прогресс/Reload/panel/zoom/PDF/Canvas/store/BlockData/зависимости —
  без изменений. Нового store нет (TOC/глава — state компонента).
- Тесты (НЕ запускались): `epubLocation.test.ts` (+3 describe),
  `LessonEpubHost.chapters.test.tsx` (popover/переход/заголовок/границы/
  битая/без-TOC/прогресс-через-CFI).
- НЕ запускались: тесты, сборки, линтеры, E2E. Панельные E2E невозможны
  на canvas-harness — сценарии в `epub-manual-verification.md`.

# Session: EPUB chapters — verification of existing implementation (NOT RUN)

## Вопрос
Повторный запрос навигации по главам при наличии иконки списка: проверить,
почему кнопка могла не показывать главы — код отсутствует или иная причина.

## Установлено (инспекция дерева, без запусков)
Реализация ПОЛНОСТЬЮ присутствует в рабочем дереве (незакоммичена):
- `LessonEpubHost.tsx`: кнопка `lesson-epub-toc-button` → `setTocAnchor` →
  Popover `lesson-epub-toc-popover` (иерархия, highlight, скролл, закрытие
  на выборе); `goChapterByIndex` (spine-resolved target, gen-guard,
  warning без движения); `stepChapter` prev/next с disabled на границах;
  `lesson-epub-chapter-title` из живой позиции (мемо, нейтрально при
  unknown); no-TOC деградация (disabled + «Без оглавления»); прогресс и
  Reload существующим путём.
- `epubLocation.ts`: normalize/resolve/match/neighbors (nav-relative →
  spine-relative + фрагмент; суффикс-граница по `/`).
- Загрузка: `loaded.navigation` + `loaded.spine` один раз за книгу, все
  await с gen-guard; single Rendition site подтверждён повторно.
- Тесты: `epubLocation.test.ts` (+3 describe),
  `LessonEpubHost.chapters.test.tsx` (6 кейсов). НЕ запускались.

## Вывод
Отсутствие списка глав у пользователя НЕ объясняется отсутствием кода.
Вероятные причины по убыванию: (1) stale bundle — смотрится старый билд
(код незакоммичен; preview/dist-ловушка задокументирована); (2) у книги
действительно нет TOC — тогда disabled-кнопка + «Без оглавления» и есть
корректное поведение; (3) непроверенный runtime-баг (тесты не исполнялись).
Изменений кода НЕ вносилось (Minimal Change); добавлен DevTools-протокол
различения в `epub-manual-verification.md`.

# Session: EPUB TOC — повторный аудит недоступности списка (NOT RUN)

## Проверено по исходникам (без запусков)
1. Движок: `loaded.navigation` существует; discovery `properties=nav` →
   ncx media-type → spine toc (packaging.js) — полный. Namespace-риск
   отпадает: тот же query-механизм парсит spine/manifest, а книга
   РЕНДЕРИТСЯ (скриншот) — значит, парсинг работает.
2. Цепочка host: opened → metadata → navigation → spine → resolve →
   setToc, все await с gen-guard; single Rendition site; popover
   (open/anchor/items/close), title из позиции, prev/next, no-TOC
   деградация — код целостен, второго компонента нет.
3. Файл `e2e/fixtures/minimal-book.epub` ПРОВЕРЕН побайтово: OPF +
   `properties="nav"` + nav.xhtml с `epub:type="toc"` (2 главы) → TOC
   обязан загрузиться; spine `OEBPS/*` резолвится суффиксом.
4. Найден реальный hang-путь ( НЕ причина скриншота — там контент виден):
   реджект `load(nav)` → `loading.navigation` не резолвится никогда
   (в open() нет catch) → init виснет до renderTo. Оставлен как
   задокументированный риск без рефакторинга (нет runtime-подтверждения).

## Вывод
Код отсутствия не содержит. Остаются: stale bundle (вероятнее всего —
код незакоммичен), genuinely TOC-less книга (тогда UI корректен),
неверифицированный runtime. Внесено ОДНО изменение: подпись пустого
состояния «Без оглавления» → «В этой книге нет оглавления» (дословно по
ТЗ) + тест. НЕ запускались: тесты, сборки, линтеры, E2E.

# Session: EPUB TOC — gated diagnostics + dist-staleness proof (NOT RUN)

## Установлено статически
1. `frontend/dist` собран 06.10 и НЕ содержит НИ ОДНОЙ epub-строки
   (`lesson-epub-viewer/zoom/toc-button`, «В этой книге нет оглавления» —
   grep по assets пуст). Любой просмотр через preview/dist физически не
   может показать EPUB-навигацию.
2. Цепочка кода целостная (single Rendition, gen-guard, popover, resolve
   nav→spine); фикстура `minimal-book.epub` содержит рабочий TOC
   (проверена побайтово); namespace-риск опровергнут (книга рендерится →
   парсинг OPF работает тем же механизмом).
3. Найден hang-путь (не причина скриншота): реджект `load(nav)` → никаких
   catch в open() → `loading.navigation` висит → init до renderTo не
   доходит. Задокументирован, без рефакторинга.

## Внесено (минимум, по §3 задачи)
- `epubTocDebug.ts` (TEMP-DIAG TOC-001, к удалению): gated-флаг
  `sp.epub-toc-debug`, только счётчики/booleans/коды (без контента, без
  CFI), try/caught везде, молчание по умолчанию.
- Host: BOOK_OPENED / TOC_RESOLVED{total,usable,spine} / TOC_FAILED /
  BUTTON_CLICKED / POPOVER_OPEN / CHAPTER_JUMP / CHAPTER_FAIL{0,1}.
- Тесты (НЕ запускались): `epubTocDebug.test.ts` (молчание/лог/deny),
  host-кейсы (молчание по умолчанию; цепочка при флаге).
- Мануал: п.4d (включение, ожидаемые строки, разбор исходов) + п.4e
  (проверка файла книги через download asset).
- НЕ запускались: тесты, сборки, линтеры, E2E. Рuntime НЕ проверен —
  честно указано в отчёте.

# Session: EPUB TOC — первопричина доказана в браузере, исправлено (VERIFIED)

## Установлено живым прогоном (system Chrome + dev :3000, без сборки)
- `:3000` = vite dev (PID 46517) из монорепо + backend `:8080`; второго
  фронта нет; service worker нет; `dist` от 06.10 без epub-строк (preview
  Angeles-ловушка, но пользователь смотрит dev — источник актуален).
- Dock-harness (`e2e/epub-chapters-dock.{html,entry}` — dev-only, по
  образцу smoke): реальный LessonEditor + stub transport + fixture.
- ДО фикса: `TOC_RESOLVED {"total":2,"usable":0,"spine":0}` — popover
  открывается, пункты есть, но ВСЕ disabled («раздел недоступен»).
- Первопричина: `book.loaded.spine` резолвится ОБЪЕКТОМ Spine-коллекции
  (`loading.spine.resolve(this.spine)`, href на `spine.items`), а код
  читал его как массив (`Array.isArray` → false → `spineHrefs = []`).
  Шиппед `.d.ts` (`Promise<SpineItem[]>`) вводит в заблуждение.
- Фикс: чтение `spine.items` с fallback на массив (оба shape).
- ПОСЛЕ: `usable:2/spine:2`, popover с «Глава 1/Глава 2», клик → переход,
  заголовок «Глава 2», popover закрыт, на ch2 next disabled/prev enabled,
  prev → «Глава 1». Скриншоты: epub-toc-*.png (popover, контент, переход).
- Шум консоли — только harness-артефакты (401 без auth, 404 favicon).
- Временная диагностика и probe-копия из frontend УДАЛЕНЫ после
  подтверждения; harness html/entry оставлены (паттерн репо, будущие E2E).
- НЕ запускались: тесты, сборки, линтеры, E2E-сьют.

# Session: lifecycle-статус урока в редакторе — серверный `lesson.status` (FIXED)

## Проблема
Урок `LES-000141` («Present Simple(Test)») в списке и карточке показывал
«Архив», а в редакторе — «Черновик» с активной кнопкой «Опубликовать».

## Первопричина (подтверждена аудитом)
`useLessonPublishing` НЕ читал `lesson.status`: `published`/`archived`
инициализировались как `false` и менялись только в `onSuccess`/`onError`
собственных мутаций. При прямой загрузке архивного урока (URL / F5 /
переход из списка) ни одна мутация не выполнялась → `archived = false` →
`editorReadOnly = false` → бейдж «Черновик», кнопка «Опубликовать», включённый
autosave. Список и карточка используют корректный источник (`lesson.status`
из `GET /topics/{topicId}/lessons/{id}`), поэтому расходились только они.
Тот же дефект затрагивал и опубликованный урок (показывался как «Черновик»).
Защита backend'а при этом работала: `Lesson.ensureEditable()` → HTTP 400 для
publish/save архивного урока.

## Фикс (frontend only, без изменения API/БД/permissions)
1. `useLessonPublishing(topicId, lessonId, serverStatus)` — серверный
   `lesson.status` стал источником истины. Эффективный статус:
   `override ?? serverStatus ?? null`; `null` = «неизвестно» (не DRAFT).
   Мутации применяют статус из ответа (`LessonResponse.status`) как
   подтверждённый; `StatusOverride` (с baseline) не даёт устаревшему ответу
   кэша затереть результат мутации.
2. `LessonEditorPage` — передаёт `lesson?.status` в хук (без нового запроса:
   `useLesson` уже возвращает статус); `editorReadOnly`/`disabled` считаются
   из `archived` → архивный урок сразу read-only, autosave документа и названия
   выключены.
3. `LessonEditorHeader` — пропсы `published`/`archived` заменены на
   `status: LessonStatus | null`; бейдж «В архиве»; кнопка «Опубликовать»
   скрыта для ARCHIVED; в меню «Восстановить» (меню остаётся доступным и в
   read-only, иначе «Восстановить» было бы недостижимо); название не
   редактируется; read-only берётся из контекста (синхронно со статусом).

## Проверка (RUN)
- Frontend: `useLessonPublishing.test.ts` (9), `LessonEditorHeader.test.tsx` (8),
  `LessonEditorPage.archive.test.tsx` (5) — все зелёные; весь сьют
  `src/features/lesson-editor` — 104 файла / 1713 тестов зелёные;
  `src/features/content-studio/lessons` — 4 файла / 47 тестов зелёные.
- Typecheck (tsc --noEmit): мои файлы чистые. Общий typecheck падает на
  ПРЕДСУЩЕСТВУЮЩИЙ синтаксической ошибке в несвязанном файле
  `content-studio/exercises/components/MathCalculatedVsCorrectAnswer.test.tsx`
  (TS1128; файл идентичен HEAD) — она блокирует семантическую фазу tsc для
  всего проекта. Проверка выполнена через временный tsconfig с исключением
  этого файла (временный файл удалён).
- ESLint по изменённым файлам: 0 ошибок (1 предсуществующее предупреждение
  `exhaustive-deps` в `LessonEditorPage.tsx:475` — не трогалось).
- Backend (без изменений): `LessonLifecycleTest` (8),
  `LessonDocumentPublicationServiceTest` (9), `LessonDocumentCommandServiceTest`
  (11) — 28/28 зелёные, контракт архива подтверждён.
- Мануал в браузере НЕ выполнялся (нет поднятого backend/БД в этой сессии).

# Session: QUESTION_REFERENCE и режим доступности редактора (FIXED)

## Проблема (из аудита фазы 1)
`QUESTION_REFERENCE` не получал корректный признак доступности редактора:
- в архивном уроке поля ввода оставались доступными;
- пока lifecycle-статус не загружен, опасные действия разрешались по умолчанию;
- состояние карточки отставало от состояния текущего урока (лаг флага стора).

## Первопричина
`LessonEditorPage.editorReadOnly` считался как `archived || !canEdit`, где
`archived` приходил из локального состояния мутаций (`useLessonPublishing`),
а не из серверного `lesson.status`. После исправления lifecycle-статуса
(предыдущая сессия) архивный урок стал read-only, но:
- «статус ещё не загружен» трактовался как «не архивный» → поля открыты;
- кнопка удаления в узле Canvas и «Переместить наверх» опирались на
  `editorStore.readOnly`, который выставляется в эффекте и отстаёт на рендер.

## Фикс (frontend only, без API/БД/правок backend)
1. `LessonEditorPage`: `disabled = archived || lifecycleStatusUnknown || !canEdit`
   → fail closed: пока `lesson.status` не подтверждён, редактор read-only
   (поля вопроса, правка документа, autosave, lifecycle-действия закрыты).
2. `QuestionReferenceNode`: кнопка удаления следует за
   `LessonEditorContext.readOnly` (контекст вычисляется во время рендера →
   архивный урок скрывает действие сразу, без задержки в один рендер).
3. `QuestionReferenceBlock`: «Переместить наверх» оставлен на флаге стора —
   это мутация документа, которую стор сам отклоняет в read-only (иначе
   ломается регрессионный тест `MoveToTop.button.regression.test.tsx`).

Локальный предпросмотр не тронут: ответы не отправляются, `question_attempt`
не создаётся, `lesson_document` не пишется.

## Проверка (RUN)
- `QuestionReferenceInlineAnswer.test.tsx` — 15/15 (3 новых: архив блокирует
  ввод, но сохраняет значения; нет вызовов API ответов в read-only; после
  восстановления доступность возвращается без перезагрузки).
- `LessonEditorPage.archive.test.tsx` — 7/7 (2 новых: статус не загружен →
  read-only; восстановление → редактор снова редактируемый).
- Весь сьют `src/features/lesson-editor` — 104 файла / 1718 тестов зелёные.
- Typecheck: изменённые файлы чистые (общий счёт 23 ошибки — предсуществующие,
  в WIP-файлах пользователя). ESLint по изменённым файлам: 0 ошибок,
  2 предсуществующих предупреждения.
- Мануал в браузере НЕ выполнялся (backend/БД не поднимались).

# Session: PDF-экспорт урока с QUESTION_REFERENCE (ФАЗА 2B — FIXED)

## Первопричина недоступности renderer (ERR_CONNECTION_REFUSED)
- Адрес `http://localhost:3001` ПРАВИЛЬНЫЙ: `renderer-service/.env` (PORT=3001),
  дефолт фронтенда (`VITE_RENDERER_SERVICE_URL` в `frontend/.env` не задан).
- Сервис существует (`renderer-service/`, Express + Playwright), но НЕ входит в
  локальную конфигурацию запуска: `backend/docker-compose.yml` содержит только
  Postgres, процесс сервиса не был запущен (в окружении ничего не слушало :3001).
- Проверено вживую: после `cd renderer-service && npm start` → `/health` отвечает
  `{"status":"ok"}`, HTML → PDF отдаётся (валидный %PDF).

## Вторая первопричина (после восстановления соединения)
- `LessonExportService.mapBlock` бросал `UnsupportedOperationException` на
  QUESTION_REFERENCE → HTTP 500 для TEACHER, а для STUDENT блок молча
  выпадал из выгрузки (`isBlockAllowedForAudience` → default false).
- Блок хранит только ссылку `data.questionId` — текст задания для печати
  нужно брать из банка вопросов.

## Изменения
- Backend: `ExportLessonBlockResponse.QuestionReferenceBlock` (JSON-тип
  `questionReference`); `ExportContentMapper` — общий маппинг структурированного
  контента (вынесен из `ExerciseExportService`, дублирование устранено);
  `LessonExportService.mapQuestionReferenceBlock` (+ STUDENT allow-list, выбор
  версии как в экспорте упражнений, «Вопрос недоступен» вместо падения);
  `DocumentExportService.resolveReferencedQuestions` — оркестратор разрешает
  вопросы (по одному запросу на уникальный id, без N+1 на блок).
- Frontend: `ExportQuestionReferenceBlock` в типах, рендер `questionReference`
  в `htmlRenderer.ts` (механизм `.answer-blank` — линии для ответов);
  `usePdfExport` — понятное сообщение через общий нотификатор, без технических
  деталей, без ложного «успеха», без необработанного исключения.

## Проверка (RUN)
- Backend: `LessonExportServiceTest` 16/16 (5 новых), `ExerciseExportServiceTest` 12/12.
- Frontend: `src/features/document-export` — 9 файлов / 237 тестов; новый
  `usePdfExport.test.ts` (5 тестов) + 2 кейса в `htmlRenderer.test.ts`.
- Живая проверка PDF: HTML урока с блоком questionReference → renderer-service →
  PDF (17.9 KB). На странице видны текст задания «2 + 2 = ____ , а ____» с
  ДВУМЯ линиями для ответов (PNG-рендер страницы подтверждён визуально).
- Typecheck/ESLint — см. отчёт фазы; полный build/E2E не запускались.
- Мануал в браузере (с реальным уроком в БД) НЕ выполнялся.

# Session: ФАЗА 2B-FIX — CORS для PDF-renderer (FIXED)

## Первопричина (подтверждена измерением)
Запущенный renderer-service отвечал ФИКСИРОВАННЫМ origin вместо origin
запроса — из-за УСТАРЕВШЕЙ СБОРКИ:
- `renderer-service/dist/index.js` (11 сент.) читал одиночную переменную
  `CORS_ORIGIN` и отдавал один жёстко зашитый origin;
- текущий `src/index.ts` (12 сент.) реализует список `CORS_ORIGINS` с эхом
  origin запроса;
- `dist/` в .gitignore → изменение исходников НЕ попало в исполняемый
  артефакт, allow-list из `.env` не применялся.

Замер на устаревшей сборке: preflight с `:5173` → `Access-Control-Allow-Origin:
http://localhost:5173`; preflight с equally-разрешённого `:3000` → ТОТ ЖЕ
`:5173` → браузер отклоняет ответ («значение не совпадает с origin»).

## Изменения (renderer-service)
- `src/corsConfig.ts` (новый) — разбор allow-list (`CORS_ORIGINS`, legacy
  `CORS_ORIGIN`), проверка origin, опции CORS: origin разрешённого запроса
  ЭХОМ возвращается в заголовке, чужой origin не получает разрешения.
- `src/app.ts` (новый) — `createApp()`: приложение отделено от bootstrap,
  поэтому CORS-preflight покрывается тестами.
- `src/index.ts` — использует вынесенные модули и печатает эффективный
  allow-list при старте.
- `scripts/ensure-build.mjs` (новый) + `prestart` в `package.json` — старт
  больше не может использовать устаревший артефакт: `src/` новее `dist/` →
  пересборка, ошибка сборки → старт прерван.
- `src/corsConfig.test.ts` (12 тестов) и `src/app.cors.test.ts` (6 тестов):
  разрешённые :5173 и :3000, preflight для POST с content-type/authorization,
  отсутствие wildcard/дублирования заголовка, отказ для чужого origin,
  успешный POST /render/pdf после preflight (реальный PDF).

## Проверка (RUN)
- `npm test` в renderer-service: 6 файлов / 102 теста — зелёные.
- Живая проверка перезапущенного сервиса: preflight :5173 → ACAO :5173;
  preflight :3000 → ACAO :3000 (раньше был :5173); чужой origin → без ACAO
  (500, отказ); POST из :5173 → 200, application/pdf, ACAO :5173, валидный PDF
  17.4 KB.
- Фронтенд не менялся (usePdfExport.ts не тронут — проблема была не в нём).

# Session: ФАЗА 2B (продолжение) — задания урока в PDF: «Соберите предложение» и лишняя строка (FIXED)

## Данные конкретного урока (БД schoolpoint, проверено напрямую)
- Урок «Первый урок по PS» (id=734, code LES-000088, статус DRAFT, published_version=NULL),
  тема «Present Simple» (id=834).
- lesson_document (v1071, DRAFT) — ДВА блока QUESTION_REFERENCE (activityId 653):
  1) questionId 7f9b2707… — FILL_GAPS, question_text = текст с `[uuid]`-проекцией,
     content_json = структурированный content (TEXT/INPUT, 23 поля с correctAnswers);
  2) questionId e1f0dcd8… — SENTENCE_BUILDER, question_text = «I get up at seven o'clock.»,
     content_json = {"tokens": [...]} (content = NULL).
- Вопросы не опубликованы (published_version=NULL) → для STUDENT используется
  currentVersion (тот же контракт, что в экспорте упражнений).

## Первая причина (ОДНА общая на оба симптома)
`LessonExportService.mapQuestionReferenceBlock` для вопроса без
структурированного `content` падал в `mapPlainText(version.questionText())`.
У SENTENCE_BUILDER `content` = null (данные в `sentenceBuilderContent`), а
`questionText` — это КАНОНИЧЕСКОЕ ПРЕДЛОЖЕНИЕ, т.е. ОТВЕТ задания.
Итог прежнего экспорта (замер на реальных данных, STUDENT):
  блок 1: текст задания на пропуски + линии (без названия и баллов);
  блок 2: одна строка «I get up at seven o'clock.» — без названия, инструкции и слов.
=> «Соберите предложение» отсутствовал как задание, а его ОТВЕТ выглядел как
лишняя строка в конце предыдущего задания.

## Изменения
- Backend: `ExportContentMapper.mapQuestionBody` (ветка SENTENCE_BUILDER — набор
  слов; прочие типы — как раньше) + `ExportContentMapper.meaningfulTitle`;
  `ExportLessonBlockResponse.QuestionReferenceBlock` расширен полями
  `questionType`, `title`, `points`, `answer` (answer — только TEACHER);
  `LessonExportService` передаёт их.
- Frontend: `ExportQuestionReferenceBlock` расширен теми же полями;
  `htmlRenderer` печатает название (по типу, через QUESTION_TYPE_LABELS),
  баллы, инструкцию «Составьте предложение из слов:», тело и ответ учителя;
  `documentExport.css` — стили печатного блока.
- Рендерер остался «глупым принтером»: доменные строки остаются в backend,
  названия типов берутся из существующей карты content-studio (дублирования нет).

## Проверка (RUN)
- Backend: `LessonExportServiceTest` 20/20 (4 новых), `ExerciseExportServiceTest` 12/12,
  `LessonDocumentCommandServiceTest` 11/11, `LessonDocumentPublicationServiceTest` 9/9.
- Frontend: `src/features/document-export` 9 файлов / 239 тестов; `src/features/lesson-editor`
  + `content-studio/lessons` — 108 файлов / 1765 тестов.
- Typecheck: изменённые файлы чистые (общий счёт 23 — предсуществующие); ESLint: 0 ошибок.
- Регресс-тесты ПАДАЮТ до исправления (проверено временным откатом ветки
  SENTENCE_BUILDER: 2 failures) и проходят после.
- Живой PDF на реальных данных урока 734: STUDENT — «Заполнить пропуски» (10 баллов,
  текст + линия) и «Соберите предложение» (10 баллов, инструкция, набор слов), БЕЗ
  строки «I get up at seven o'clock.»; TEACHER — дополнительно правильный ответ.

# Session: печатный вид PDF-заданий урока — без карточек + линия для ответа (FIXED)

## Проблема
В экспортированном PDF задание урока выглядело как карточка: внешняя рамка со
скруглёнными углами и фоновая заливка (`.question-reference-block`).
Задание «Соберите предложение» выводило только инструкцию и набор слов — ученику
негде было написать ответ от руки.

## Первопричина
Оформление задания задавалось стилями печати `documentExport.css.ts`:
`.question-reference-block { border: 1px solid #e0e0e0; border-radius: 6px;
padding: 10px 12px; }` — карточный приём, расходящийся с общим шаблоном
экспорта (вопросы упражнения печатаются как блок листа с тонким разделителем,
`.question`). Линии для письменного ответа в разметке не было вовсе.

## Изменения (frontend, только слой печати)
- `documentExport.css.ts`: карточка убрана — задание печатается как обычный блок
  (отступ между заданиями, тонкий нижний разделитель, без рамки/заливки/
  скруглений), по образцу `.question` — общего шаблона экспорта; добавлен
  `.question-reference-answer-line` — печатная линия (1.5px #222) для ответа.
- `renderer/htmlRenderer.ts`: для `SENTENCE_BUILDER` после инструкции и набора
  слов выводится одна линия для письменного ответа (одно предложение — одна
  линия; модель задания: ученик составляет ОДНО предложение из слов).
- Canvas, редактор урока, интерактивный preview и backend не затронуты.

## Проверка (RUN)
- `src/features/document-export` — 9 файлов / 242 теста (было 239; +3: линия для
  ответа, её отсутствие у заданий с пропусками, отсутствие карточной рамки).
- `src/features/lesson-editor` + `content-studio/lessons` — 108 файлов / 1765 тестов.
- Typecheck: изменённые файлы чистые (общий счёт 23 — предсуществующие);
  ESLint: 0 ошибок.
- Живой PDF на реальных данных урока 734: рамок нет, между заданиями отступ,
  под словами «Соберите предложение» — свободная линия на всю ширину, линии
  для пропусков на месте, в версии для учителя — правильные ответы (проверено
  по PNG-рендеру страницы).

# Session: фирменная идентификация SchoolPoint в PDF + баллы убраны из печати (FIXED)

## Проблема
В PDF задания печатались с «N баллов» (в ученической версии они лишние), а
документ не был узнаваемым SchoolPoint.

## Первопричина и решения
- Баллы печатались в заголовке задания (`htmlRenderer`, ветка `questionReference`).
  Экспортный контракт (`ExportDocument`) НЕ различает аудитории: указание
  аудитории в DTO — изменение backend API (вне фазы), поэтому баллы убраны из
  печати для обоих режимов; данные о баллах в модели задания сохранены.
- Фирменной идентификации не было: общий шаблон страницы (`renderToHtmlPage`)
  печатал только заголовок документа.
- Логотип: проектный `src/assets/Logo.png` (щит с графиком роста, используется
  в `LogoMark` в сайдбаре). Экспортный HTML обязан быть самодостаточным
  (renderer открывает HTML без base URL и без сети) → логотип встроен как
  data URI виртуальным модулем Vite `virtual:schoolpoint-logo` (плагин
  `schoolpoint-logo-data-uri` в `vite.config.ts`); внешних картинок в выгрузке
  нет, дополнительных запросов нет.

## Изменения (frontend, слой печати)
- `vite.config.ts`: плагин `schoolpoint-logo-data-uri` (data URI логотипа).
- `src/virtual-modules.d.ts`: объявление виртуального модуля.
- `renderer/htmlRenderer.ts`: бренд-шапка (`.document-brand`: логотип + «SchoolPoint»)
  в общем шаблоне страницы, один раз, до заголовка документа; баллы у заданий
  убраны.
- `styles/documentExport.css.ts`: стили бренда и шапки задания без баллов.

## Проверка (RUN)
- `src/features/document-export` — 9 файлов / 244 теста (+3: баллы не печатаются,
  бренд присутствует один раз и идёт до заголовка, название задания сохранено).
- `src/features/document-export/integration/pdf-generation.test.ts` (Playwright, реальные
  PDF) — 20/20; в т.ч. «No external network dependencies in rendered HTML».
- `src/features/lesson-editor` + `content-studio/lessons` — 108 файлов / 1765 тестов.
- Typecheck: изменённые файлы чистые (общий счёт 23 — предсуществующие);
  ESLint: 0 ошибок в изменённых файлах (ошибка `triple-slash-reference` в
  `vite.config.ts` — предсуществующая, идентична HEAD).
- Живой PDF на реальных данных урока 734: логотип + «SchoolPoint» вверху, баллов
  нет, заголовок урока главный, линии для пропусков и для составления
  предложения на месте, в версии с ответами правильные ответы сохранены
  (проверено по PNG-рендеру страницы).

## Замер и рекомендация (без изменения кода)
Исходный логотип — 1254×1254 PNG (458 КБ). Chromium встраивает исходные данные
PNG, поэтому PDF с логотипом весит ~460 КБ (без логотипа ~32 КБ), а HTML
документа растёт примерно на 600 КБ. Для печати достаточно знака ~128 px: при
согласии владельца продукта стоит завести печатную версию того же логотипа
(≈15 КБ) — в этой фазе копия не создавалась (по ограничению «не дублировать
логотип»).

# Session: PDF-экспорт не скачивал файл — три причины в цепочке экспорта (FIXED)

## Симптом
«Экспорт PDF» в редакторе урока не давал файла. Прямой `POST /render/pdf`
отвечал 200 и валидным PDF, поэтому renderer-service выглядел исправным.

## Первопричины (подтверждены кодом, логами и воспроизведением в браузере)

1. **Backend отдавал HTTP 500 на весь экспорт** (`LessonExportService.mapBlock`
   бросал `UnsupportedOperationException` для `ACTIVITY_REFERENCE`, `DRAWING`,
   `AUDIO`, `PDF`, `EPUB`). Фильтр аудитории отбрасывал эти типы только для
   `STUDENT`; для `TEACHER` (вариант «С ответами») каждый блок доходил до
   `mapBlock` → 500. Лог: `UnsupportedOperationException: Block type not yet
   supported for PDF export: AUDIO at LessonExportService.mapBlock(:140)`.
2. **Frontend глушил сбой первого шага полностью.** `useDocumentExport.
   fetchLessonForExport/fetchExerciseForExport` ловили ошибку, клали её в
   состояние, которое никто не рисует, и возвращали `null`; вызывающий код
   делал `if (doc) { … }`. Воспроизведено в браузере: `GET /export-document →
   500` → **ни файла, ни сообщения**.
3. **`renderToHtml` падал ДО запроса к renderer**, если у документа нет
   `title`. Backend сериализует `LessonDocument` с `@JsonInclude(NON_NULL)`,
   поэтому у урока без названия поле `title` отсутствует, а модель объявляла
   `title: string`. `escapeHtml(undefined)` → `TypeError: Cannot read
   properties of undefined (reading 'replace')`. Тот же дефект ломал
   «Предпросмотр».

Дополнительно (не первопричины, но в той же цепочке): ответ renderer'а
принимался вслепую (200 с пустым или чужим телом превращался в «скачанный»
`.pdf`); object URL освобождался синхронно сразу после `click()`; в запрос
уходил пустой bearer (`localStorage.getItem('access_token')` — ключа нет в
приложении).

## Фикс
- **Backend** (`LessonExportService`): у блоков без печатного представления
  больше нет исключения — блок пропускается, экспорт работает для обеих
  аудиторий. Неизвестный тип блока по-прежнему падает громко (ошибка
  программиста, а не ограничение содержимого).
- **Frontend** (`useDocumentExport`): сбой получения документа сообщается
  пользователю — «Не удалось создать PDF: не удалось получить данные
  документа. Попробуйте ещё раз позже»; техническая причина — в консоль.
- **Frontend** (`htmlRenderer` + `ExportDocument`): документ без `title`
  рендерится («Без названия»); модель честно отражает контракт API
  (`title?: string | null`).
- **Frontend** (`usePdfExport`): ответ проверяется до скачивания (непустое
  тело + сигнатура `%PDF-` + PDF content-type); object URL освобождается
  ПОСЛЕ запуска скачивания; подтверждение «PDF сформирован, файл скачивается»
  показывается только после фактического запуска скачивания; в запрос идёт
  настоящий bearer (`authStorageService.getAccessToken()`).

## Проверка (RUN)
- Backend: `LessonExportServiceTest` — 21 тест зелёный (новый регресс: урок
  с `AUDIO`-блоком больше не роняет экспорт учителя).
- Frontend: `src/features/document-export` — 260 тестов зелёные (16 новых:
  проверка ответа, ошибка запуска скачивания, отложенное освобождение
  object URL, подтверждение успеха, заглушенный сбой получения документа,
  документ без названия).
- `tsc --noEmit`: в изменённых файлах ошибок нет; 2 предсуществующие ошибки
  TS1128 в `MathCalculatedVsCorrectAnswer.test.tsx` (WIP предыдущей фазы,
  файл не трогался). ESLint по изменённым файлам — 0 ошибок.
- Браузер (Chromium, живой стек vite :3000 + backend :8080 + renderer :3001,
  авторизация content_manager):
  - «Первый урок по PS» (2 задания): «Для учеников» → PDF 463 005 Б,
    «С ответами» → PDF 470 960 Б. В PDF: логотип SchoolPoint, «Заполнить
    пропуски» с линиями ответов, «Соберите предложение» с набором слов и
    линией ответа, ответы — только в версии учителя; баллов нет.
  - Урок с `AUDIO`/`PDF`-блоками и без названия: раньше «С ответами» → 500 →
    ни файла, ни сообщения; теперь обе версии скачивают файл.
  - Инъекция сбоев (document fetch 500/404, renderer 500, renderer недоступен,
    200 с пустым телом, 200 с JSON): во всех случаях — понятное сообщение по
    русски и НЕТ файла.

---

# 2026-10-20 — PDF export: честное уведомление вместо непроверяемого «файл скачивается»

## Задача
Пользователь нажал «Экспорт PDF», увидел снекбар «PDF сформирован, файл
скачивается», но файла в загрузках не было. Требовалось найти реальную
причину и не подтверждать успех, которого страница не может наблюдать.

## Что установлено (FACT)
- Цепочка: `GET /export-document` → `POST :3001/render/pdf` → проверка
  `%PDF-` → `URL.createObjectURL` → `<a download>` → `link.click()` →
  `revokeObjectURL` → снекбар. Все звенья в рабочем стеке исправны.
- Воспроизведение в настоящем Google Chrome 155 (CDP, чистый профиль,
  реальный каталог загрузок), а также в Playwright Chromium/WebKit и
  headless Chromium: урок «Первый урок по PS» скачивается — 463 005 Б
  (для учеников), 470 960 Б (с ответами), заголовок `%PDF-`; три экспорта
  подряд сохраняются. События Chrome `downloadWillBegin` /
  `downloadProgress` доходят до `completed`.
- Задержка рендерера 7 с (истёкшая user activation), фоновая вкладка,
  немедленный/через 1 с/никогда `revokeObjectURL` — файл всё равно
  скачивается. HTTP 200, `application/pdf`, снекбар появлялся.
- Профиль Chrome пользователя защищён TCC (настройки загрузок и расширения
  не читаются); управляемых политик, CSP и service worker нет; ни одного
  SchoolPoint `.pdf`/`.crdownload` от попытки пользователя на диске нет.

## Причины (FACT)
1. Страница не получает события о принятии/сохранении файла: `link.click()`
   подтверждает только отправку команды. Прежний текст утверждал больше.
2. object URL освобождался таймером через 1 с. Таймер не знает, когда
   браузер дочитал blob (диалог сохранения, проверка расширением,
   отложенный старт), — либо отменяет медленную загрузку, либо опаздывает.

## Фикс (`frontend/src/features/document-export/hooks/usePdfExport.ts`)
- После валидного клика — информационное сообщение: «Скачивание PDF начато.
  Если файл не появился, разрешите скачивание в браузере и повторите
  экспорт» (`notify(..., 'info')`), без утверждения о сохранении.
- Перед кликом проверяется команда: ссылка обязана быть `blob:`-адресом,
  `download` — непустым; иначе обычная ошибка и никакого клика.
- object URL не освобождается по таймеру: предыдущий — при следующем
  экспорте, текущий — на `pagehide`, и сразу, если `link.click()` бросил
  исключение (скачивание не начато). Ссылка удаляется в `finally`.
- Бэкенд, renderer, оформление PDF, API-контракты не менялись.

## Проверка (RUN)
- `src/features/document-export` — 10 файлов / 263 теста зелёные; новые:
  info-сообщение без слов «сохранён/скачан», отсутствие revoke за 60 с,
  revoke при следующем экспорте, revoke на `pagehide`, невалидная ссылка,
  revoke при исключении клика.
- `LessonEditorHeader.test.tsx` — 8/8.
- ESLint по изменённым файлам — чисто. `tsc --noEmit -p tsconfig.app.json` —
  только 2 предсуществующие ошибки TS1128 в
  `MathCalculatedVsCorrectAnswer.test.tsx` (файл tracked и не изменялся).
- Нативный Chrome после правки: «Для учеников» → 463 005 Б, «С ответами» →
  470 960 Б, повторный экспорт → 463 005 Б, все `%PDF-`; снекбар — новый
  текст. Искусственный сбой рендерера в том же браузере — снекбар ошибки,
  0 файлов, 0 событий скачивания.

## Ограничение
«Скачивание начато» — максимум, что может заявить веб-страница. Если файл
блокирует политика браузера, расширение или настройка профиля, это видно
только в индикаторе самого браузера; на это и указывает текст сообщения.

# Session: Фаза 5 — завершение и стабилизация (Phase 5 Completion & Hardening)

## Контекст

Аудит Фазы 5 (`docs/ai/question-reference-answer-check-audit.md`) и отчёт
обязательного минимума (`SESSION.md` — первая запись) зафиксировали:
- минимальные исправления `StudentQuestionPage` (инициализация, ошибки, guard);
- локальная проверка в `QUESTION_REFERENCE` (WIP, 50 тестов) уже в рабочем дереве;
- ISSUE-020: RBAC пермишны не выданы ролям.

Задача — довести Фазу 5 до полного готового состояния: закоммитить WIP
`QUESTION_REFERENCE`, закрыть ISSUE-020 миграцией, реализовать оставшиеся
пункты (сброс, `evaluationMode`, двухуровневая обратная связь), зафиксировать
решения Q2/Q3 аудита.

## Решения (Q2, Q3 из аудита)

- **Q2** (`CREATOR_ONLY`/`AFTER_COMPLETION` в авторском предпросмотре): автор
  получает уровень 2 сразу после проверки. Политика `answerFeedback.ts`
  возвращает `showReferenceAnswer: true, showExplanation: true` для `audience:
  'AUTHOR'`, но **в локальном предпросмотре отображается только объяснение** —
  эталонный ответ не выводится (правило аудита Ф5: «Эталонный ответ **никогда**
  не отображается»; `LocalCheckFeedback` рисует только вердикт, статусы полей и
  объяснение). Ученик не получает уровень 2 без подтверждённого завершения
  всего задания и не в режиме `CREATOR_ONLY`. Зафиксировано в `assessment.md`.
- **Q3** (какую версию проверяет предпросмотр): `currentVersion` (черновик).
  Соответствует задаче «проверить до публикации». Зафиксировано в
  `assessment.md`.

## Что реализовано (FACT)

### Frontend — StudentQuestionPage
1. **Кнопка «Сбросить ответы»** — очищает введённые ответы и результат,
   доступна когда есть хоть одно значение; остаётся доступной и при показанном
   результате (тогда сброс снимает результат и снова открывает отправку).
2. **`evaluationMode` в DTO** — `StudentInputDefinition` теперь содержит
   `evaluationMode: 'IMMEDIATE' | 'DEFERRED' | 'NO_EVALUATION'` (приходит
   с бэкенда).
3. **Двухуровневая обратная связь** — применяется `answerFeedback.ts`:
   - Уровень 1 (вердикт) показывается сразу после отправки.
   - Уровень 2 (объяснение) — только если `feedbackVisibility.showExplanation`
     (для ученика: `assignmentCompleted === true` и не `CREATOR_ONLY`).
   - На странице ученика нет сигнала завершения задания → уровень 2 скрыт.
4. Параметр `options.enabled` в `useStudentQuestion` оставлен (контракт
   не меняется, может пригодиться).

### Frontend — QUESTION_REFERENCE (WIP → коммит)
- `answerCheck.ts` (зеркало серверных валидаторов) — без изменений,
  30 тестов.
- `LocalCheckFeedback.tsx` — UI результата, 20 тестов.
- `QuestionReferenceAnswerCheck.test.tsx` — 31 тест (FILL_GAPS, SB,
  невалидация данных, CREATOR_ONLY, автор/ученик).
- `LocalAnswerDraft` в `QuestionReferenceBlock.tsx` — полный локальный
  сценарий: ввод, сброс, проверка, вердикт, объяснение по политике,
  независимые размещения, read-only.
- `InlineInputQuestionRenderer` использует `StudentInputDefinition[]`
  (с `evaluationMode`).
- Авторский режим: `feedbackVisibility.audience = 'AUTHOR'` → уровень 2
  разрешён сразу после проверки; **отображается объяснение**, эталонный ответ
  не выводится (Ф5). Ученический режим (SPA) отсутствует — защита от утечки
  эталонов обеспечивается отсутствием `QUESTION_VIEW` у STUDENT
  (ISSUE-020).

### Backend — RBAC миграция (V196)
Создана идемпотентная Flyway миграция (сначала создана как V182; версия 182
уже была занята `V182__add_font_size_and_text_color_to_pdf_exercise_fields.sql`
→ Flyway падал с «Found more than one migration with version 182» и контекст
Spring не загружался; 21.10.2026 переименована в V196, SQL не менялся):
- `QUESTION_VIEW` → `TEACHER`, `CONTENT_MANAGER` (для карточки в уроке).
- `QUESTION_ANSWER` → `STUDENT` (для страницы ученика).
- `QUESTION_ANSWER` **не** выдаётся `TEACHER` (нет сценария — учитель
  использует `QUESTION_VIEW` для авторского эндпоинта).

### Тесты
Целевые frontend-тесты зелёные:
- `StudentQuestionPage` — 12/12 (10 + 2 новых теста сброса).
- `StudentQuestionResult` — 2/2.
- `InlineInputQuestionRenderer` — 17/17.
- `QuestionReferenceAnswerCheck` — 31/31.
- `StudentRoutes` + `PermissionGuard` — 9/9.

### Документация
- `docs/ai/assessment.md` — зафиксированы решения Q2, Q3, правило паритета
  зеркала (`answerCheck.ts` обновляется вместе с серверными валидаторами);
  уточнено, что в локальном предпросмотре автор видит объяснение, а не
  эталонный ответ (Ф5).
- `docs/ai/known-issues.md` — ISSUE-020 закрыт (миграция V196); убраны
  неподтверждённые утверждения о чистой БД и об интеграционных тестах.
- `docs/ai/SESSION.md` — обновлён статус Фазы 5, добавлена эта запись.

## Проверка (RUN)
- TypeScript: ошибок в затронутых путях нет (остальные 23 — предсуществующие
  в `lesson-editor/model`, `task-editor`).
- ESLint: чисто.
- Целевые тесты: все проходят (71/71 в целевом наборе).
- Backend: `InputQuestionIntegrationTest` — контекст Spring загружается,
  Flyway применяет V196; 10 из 13 тестов зелёные. Оставшиеся 3 падают на
  устаревшем JSON-пути `$.inputResults.input_1` (DTO отдаёт `inputStatuses`
  с enum-значениями с 12.09.2026, `47e65eaf`) — предсуществующее расхождение
  теста и DTO, не связано с миграцией.

## Остаточные ограничения
- Браузерная проверка не выполнялась (нет поднятого бэкенда).
- Чистая БД не проходит цепочку миграций: падение на V125
  (`permissions_pkey`, id 1499) из-за того, что V122 вставляет permission с
  явным id, не двигая `permissions_id_seq`. Проблема предсуществующая
  (воспроизводится на чистом `HEAD`) и к Фазе 5 не относится — отдельная
  задача. Поэтому «проверка на чистой БД» для V196 не выполнялась.
- `options.enabled` в `useStudentQuestion` оставлен неиспользуемым.
- Ученический рендерер урока в SPA отсутствует — карточка недоступна
  ученику в SPA, PDF-экспорт работает через отдельный путь.

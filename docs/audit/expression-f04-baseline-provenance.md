# Происхождение baseline F-04 и изменённых исходных файлов

## 1. Идентификация репозитория и Git HEAD

| Параметр | Факт |
|---|---|
| Repo root | `/Users/ildarurazbahtin/РАБОЧАЯ/Project/JAVA/SchoolPoint-Monorepo` |
| Git HEAD | `43db32d256c3f61e9667992dbc1aa860f6772612` |
| Ветки | `main` (текущая), `feature/lesson-audio`, `feature/lesson-system-readiness`, `dsh-a1e76a14-d4c2`, remote-ветки |
| Stash | `stash@{0}`, `stash@{1}` |
| Текущий `git status` | Рабочее дерево нечистое; `docs/specifications/` не отслеживается; 55 отслеживаемых файлов в исходных каталогах изменены |

HEAD сам по себе не доказывает состояние рабочего дерева: спецификация `docs/specifications/expression-v1.md` не отслеживается Git.

## 2. Проверенные источники исторических сведений

| Источник | Проверено | Ограничение |
|---|---|---|
| `git branch -a`, `git tag`, `git stash list`, `git reflog --all`, `git log --all` | Зафиксированы доступные refs, stash и рефлог. Stash датируются 2026-11-07; checkpoint-коммиты — 2026-11-09 и 2026-11-21 08:45 | Ни один из этих артефактов не содержит `docs/specifications/expression-v1.md` и не фиксирует baseline F-04 |
| `git log --all --follow -- docs/specifications/expression-v1.md`; `git ls-files --error-unmatch ...` | Истории файла нет; файл не отслеживается | Нельзя восстановить состояние после F-03 из Git |
| Перебор всех blob-объектов Git (`15115` blob) по уникальному заголовку спецификации | Совпадений не найдено | История spec во встроенных Git-объектах отсутствует |
| SHA-256/hash поиск по репозиторию, `.git`, `/tmp`, history-файлам | Значения `0decd8f14cb744...`, `74cb0e41d04e8dd...` и имена `/tmp/expression-v1.baseline-before-f04*` не найдены | Нет манифеста или журнала, связывающего baseline с F-03/F-04 |
| `/tmp/expression-v1-494.md` | Существует; 494 строки; SHA-256 `04eebc36187b59ae77bfdfcaee7bf67155a806993ddc819a5492d33d448a03` | Это более ранняя версия на 494 строки; не совпадает ни с одним из двух baseline |
| `docs/audit/expression-v1-version-reconciliation.md` | Зафиксировал 494 строки и тот же SHA-256 `04eebc...` для spec на момент 2026-11-21 11:18 | Подтверждает только состояние 494 строк, не состояние после F-03 и не 516/539-строковые baseline |
| `/Users/ildarurazbahtin/.zsh_history` | Есть только команды `sha256sum docs/specifications/expression-v1.md` и `cp ... /tmp/expression-v1-494.md` от 2026-11-21 16:09 | Команды создания `/tmp/expression-v1.baseline-before-f04*` и `/tmp/expression-v1.baseline-before-f04-scenarios*` отсутствуют |
| `.bash_history`, `.aider.*`, `.claude/history.jsonl`, `.continue`, `.koda`, `.copilot`, `.codex` | Поиск по names/hashes не дал совпадений | Нет независимого журнала команд или манифеста |
| `diff.patch`, `cordis.patch.yml` | Файлы существуют; `diff.patch` от 2026-11-19 и относится к `StudentSnapshotQuestionCard.tsx`; `cordis.patch.yml` от 2026-11-15 | Не содержат spec и не подтверждают baseline |
| `docs/audit/expression-v1-specification-review.md` | Зафиксировал F-04 как RESOLVED; mtime 2026-11-21 17:15 | сам review не хранит hash baseline и не доказывает их происхождение |
| `docs/audit/02-1-as-is-inventory.md` | В 09:48 зафиксировано «modified — 49 файлов» и несколько примеров изменённых исходных файлов | Не полный список 55 файлов и не снимок содержимого; недостаточно для доказательства независимость всех 55 файлов от F-04 |

## 3. Происхождение Baseline 1

| Проверка | Результат |
|---|---|
| Путь | `/tmp/expression-v1.baseline-before-f04.md` существует и читается |
| Строки | 516 — совпадает с заявленным |
| SHA-256 | `0decd8f14cb744635dc8a772bd20a1f7220940a213af0f9f92942bb60c8ffa54` — совпадает с заявленным |
| Metadata | birth/mtime/ctime = 2026-11-21 16:44:53 |
| Diff до текущего документа | `git diff --no-index` получен; 8 ханков, только §§2.2, 3.1/R6, 4.2, 5.3, 7.3, 8.3, 9, 11.2 |
| Происхождение «после F-03» | **Не подтверждено независимым артефактом** |

Сравнение с `/tmp/expression-v1-494.md` показывает различие: 61 добавленная строка, 39 удалённых строк, но ни один доступный артефакт не описывает эти изменения как принятые F-01–F-03. Поэтому 516-строковый файл можно идентифицировать по содержимому, но нельзя доказать, что он является именно версией после F-03.

## 4. Происхождение Baseline 2

| Проверка | Результат |
|---|---|
| Путь | `/tmp/expression-v1.baseline-before-f04-scenarios.md` существует и читается |
| Строки | 539 — совпадает с заявленным |
| SHA-256 | `74cb0e41d04e8dd834d3f7049790b66d5d39e7729d4a0408bcb5c9e46fa14797` — совпадает с заявленным |
| Metadata | birth/mtime/ctime = 2026-11-21 17:03:18 |
| Diff до текущего документа | `git diff --no-index` получен; 2 ханка, только §7.3 и §9 |
| Происхождение «промежуточное состояние перед последней правкой F-04» | **Не подтверждено независимым артефактом** |

Фактический diff подтверждает, что файл отличается от текущего только в §§7.3 и 9, но это внутренняя согласованность содержимого, а не доказательство исторического происхождения.

## 5. Исследование 55 изменённых исходных файлов

- `git diff --name-only -- backend frontend src pdf-detector-service renderer-service` возвращает ровно 55 файлов.
- Диапазон mtime этих файлов: `2026-11-11 16:29:01` — `2026-11-20 15:17:18`, то есть все mtime раньше birth Baseline 1 (`2026-11-21 16:44:53`).
- По ограничениям проверки mtime не является достаточным доказательством происхождения.
- `git status`, reflog, stash и checkpoint-коммиты не содержат timestamped snapshot рабочего дерева на момент начала F-04.
- Stash `stash@{0}` и `stash@{1}` не только не содержат spec, но и не пересекаются со списком этих 55 файлов.
- Более ранний отчёт `docs/audit/02-1-as-is-inventory.md` фиксировал 49 modified-файлов и только несколько имен; полного совпадения со списком 55 не установлено.
- Патчи `diff.patch`/`cordis.patch.yml` не описывают эти 55 файлов как единый набор.

### Список 55 файлов

| Файл | mtime |
|---|---|
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/service/InputQuestionAnswerService.java` | 2026-11-20 13:00:55 |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/service/QuestionAuthorizationService.java` | 2026-11-19 14:57:25 |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/service/QuestionCommandService.java` | 2026-11-14 19:00:50 |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/service/QuestionVersionService.java` | 2026-11-12 23:09:19 |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/QuestionContentValidator.java` | 2026-11-13 09:25:26 |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/controller/QuestionAnswerController.java` | 2026-11-12 23:06:34 |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/AssessmentQuestionRepository.java` | 2026-11-12 17:53:18 |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionEntity.java` | 2026-11-15 21:45:45 |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionOptionEntity.java` | 2026-11-12 21:28:59 |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionType.java` | 2026-11-12 23:05:09 |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionVersionEntity.java` | 2026-11-20 12:56:01 |
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionVersionRepository.java` | 2026-11-15 21:19:05 |
| `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ActivityCommandService.java` | 2026-11-20 12:57:49 |
| `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ActivityQueryService.java` | 2026-11-16 13:06:51 |
| `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ExerciseSnapshotFactory.java` | 2026-11-16 12:27:24 |
| `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ProgramDraftFactory.java` | 2026-11-20 14:07:01 |
| `backend/src/main/java/ru/ildar/schoolpoint/education/domain/model/ExerciseReference.java` | 2026-11-18 16:48:37 |
| `backend/src/main/java/ru/ildar/schoolpoint/education/infrastructure/repository/EducationActivityRepository.java` | 2026-11-19 14:57:35 |
| `backend/src/main/java/ru/ildar/schoolpoint/question/dto/CreateQuestionRequest.java` | 2026-11-12 23:13:06 |
| `backend/src/main/java/ru/ildar/schoolpoint/question/dto/UpdateQuestionRequest.java` | 2026-11-12 23:13:22 |
| `backend/src/main/java/ru/ildar/schoolpoint/question/entity/StudentQuestionAttemptEntity.java` | 2026-11-20 12:36:06 |
| `backend/src/main/java/ru/ildar/schoolpoint/question/enums/QuestionType.java` | 2026-11-12 23:13:47 |
| `backend/src/main/java/ru/ildar/schoolpoint/question/repository/StudentQuestionAttemptRepository.java` | 2026-11-19 12:46:32 |
| `backend/src/main/java/ru/ildar/schoolpoint/question/service/AdminQuestionService.java` | 2026-11-12 23:06:46 |
| `backend/src/main/java/ru/ildar/schoolpoint/question/service/QuestionAttemptRecorder.java` | 2026-11-18 14:49:13 |
| `backend/src/test/java/ru/ildar/schoolpoint/education/application/service/ActivityCommandServiceExerciseLinkageTest.java` | 2026-11-20 13:16:18 |
| `backend/src/test/java/ru/ildar/schoolpoint/education/application/service/ActivityQueryServiceSnapshotImmutabilityTest.java` | 2026-11-20 15:17:18 |
| `backend/src/test/java/ru/ildar/schoolpoint/education/application/service/ExerciseSnapshotFactoryTest.java` | 2026-11-20 13:40:58 |
| `backend/src/test/java/ru/ildar/schoolpoint/education/integration/ActivityExerciseLinkageIntegrationTest.java` | 2026-11-20 13:19:34 |
| `backend/src/test/java/ru/ildar/schoolpoint/education/integration/ProgramDraftIntegrationTest.java` | 2026-11-20 14:59:35 |
| `frontend/src/features/content-studio/exercises/components/MathExampleExplanations.tsx` | 2026-11-11 17:29:00 |
| `frontend/src/features/content-studio/exercises/components/QuestionComposer.tsx` | 2026-11-11 16:29:01 |
| `frontend/src/features/content-studio/exercises/components/explanationSections.test.ts` | 2026-11-11 16:29:01 |
| `frontend/src/features/content-studio/exercises/components/explanationSections.ts` | 2026-11-11 16:32:53 |
| `frontend/src/features/content-studio/exercises/components/questionPayload.ts` | 2026-11-13 09:30:22 |
| `frontend/src/features/lesson-editor/blocks/math/MathAutocomplete.tsx` | 2026-11-11 16:29:01 |
| `frontend/src/features/lesson-editor/blocks/math/MathBlock.tsx` | 2026-11-11 16:29:01 |
| `frontend/src/features/lesson-editor/blocks/math/MathCommandHelp.tsx` | 2026-11-11 16:29:01 |
| `frontend/src/features/lesson-editor/blocks/math/MathConstructorToolbar.tsx` | 2026-11-11 16:29:01 |
| `frontend/src/features/lesson-editor/blocks/math/mathCommands.test.ts` | 2026-11-11 16:29:01 |
| `frontend/src/features/lesson-editor/blocks/math/mathCommands.ts` | 2026-11-11 16:29:01 |
| `frontend/src/features/lesson-editor/blocks/math/renderLatex.ts` | 2026-11-11 16:29:01 |
| `frontend/src/features/lesson-editor/model/math/rationalLatex.ts` | 2026-11-11 16:29:01 |
| `frontend/src/features/lesson-editor/model/mathExpression.ts` | 2026-11-11 16:29:01 |
| `frontend/src/features/question-editor/ui/QuestionComposer.tsx` | 2026-11-11 16:29:01 |
| `frontend/src/features/reference/subjects/components/SubjectDialog.tsx` | 2026-11-11 16:29:01 |
| `frontend/src/features/student/components/StudentSnapshotQuestionCard.tsx` | 2026-11-19 20:39:35 |
| `frontend/src/features/task-editor/__tests__/ExplanationVisualEditor.mount.test.tsx` | 2026-11-11 17:29:03 |
| `frontend/src/features/task-editor/components/ExplanationVisualEditor.tsx` | 2026-11-11 18:36:12 |
| `frontend/src/features/task-editor/components/TaskMathNode.tsx` | 2026-11-11 16:29:01 |
| `frontend/src/features/workspaces/StudentRoutes.tsx` | 2026-11-16 16:51:47 |
| `frontend/src/shared/api/endpoints.ts` | 2026-11-19 14:46:17 |
| `frontend/src/shared/i18n/translations/en/index.ts` | 2026-11-11 16:29:01 |
| `frontend/src/shared/i18n/translations/ru/index.ts` | 2026-11-11 16:29:01 |
| `pdf-detector-service/pyproject.toml` | 2026-11-15 18:50:11 |

## 6. Таблица доказательств

| № | Утверждение | Артефакт | Ограничение доказательства |
|---|---|---|---|
| 1 | Текущий spec имеет 543 строки и SHA-256 `efbb2618...` | `sha256sum`, `wc -l` | Идентификация текущего файла подтверждена |
| 2 | HEAD = `43db32d2...` | `git rev-parse HEAD` | Не доказывает состояние untracked spec |
| 3 | Spec отсутствует в Git-истории | `git log`, `git ls-files`, перебор 15115 blob | Подтверждено |
| 4 | Baseline 1 имеет 516 строк и ожидаемый hash | `wc -l`, `sha256sum` | Подтверждено только содержимое файла |
| 5 | Baseline 2 имеет 539 строк и ожидаемый hash | `wc -l`, `sha256sum` | Подтверждено только содержимое файла |
| 6 | Существовала версия spec на 494 строки | `/tmp/expression-v1-494.md`, version reconciliation | Не совпадает с baseline 1/2 |
| 7 | Нет journal/манифеста с baseline names/hashes | поиск по репозиторию, `.git`, `/tmp`, history-файлам | Негативный результат для доступных источников |
| 8 | 55 исходных файлов изменены | `git diff --name-only` | Подтверждено |
| 9 | mtime 55 файлов раньше F-04 | `stat` | Не достаточно для доказательства происхождения |
| 10 | F-04 помечен RESOLVED в review | `docs/audit/expression-v1-specification-review.md` | Не подтверждает baseline |

## 7. Итоговые вердикты

| Вопрос | Вердикт | Обоснование |
|---|---|---|
| Происхождение Baseline 1 как версии после F-03 | **Не подтверждено** | Хэш/строки совпадают, но нет независимого манифеста, журнала, Git-объекта или записи, связывающего файл с принятыми F-01–F-03 |
| Происхождение Baseline 2 как промежуточного состояния перед последней правкой F-04 | **Не подтверждено** | Хэш/строки совпадают и diff содержит только §§7.3/9, но нет независимого исторического артефакта |
| Независимость 55 изменённых исходных файлов от работы над F-04 | **Не подтверждена** | Есть только mtime и частичные более ранние отчёты; нет полного timestamped снимка рабочего дерева на момент F-04 |

Настоящий отчёт не закрывает F-04 и не изменяет статусы замечаний. Он фиксирует отсутствие доказательной базы там, где доступны только косвенные признаки.

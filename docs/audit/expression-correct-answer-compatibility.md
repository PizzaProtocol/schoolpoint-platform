# Историческая совместимость `correctAnswer` для EXPRESSION v1

## 1. Объект и границы исследования

Цель — собрать доказательства из истории репозитория о форматах `correctAnswer`, которые использовались или могли сохраняться для вопросов `EXPRESSION`, и сравнить их с закрытым whitelist текущей канонической спецификации:

- `docs/specifications/expression-v1.md`, 547 строк, SHA-256 `e0cd8b7f6aab61efda641a16c251376feacb55b7a75b62c5fc5eae15b283b28c`;
- whitelist канонической формы — §4.1: целые и несокращённые правильные дроби `n/d`;
- whitelist Legacy-форм — §4.3: `15/10`, `20/2`, `5/1`, `0/5`, `1.5`, `-0.5`.

Исследование выполнено только чтением файлов и Git-истории. Код, миграции, тесты, DTO, API, БД и спецификация не изменялись. Тесты и сборки не запускались.

## 2. Проверенные источники и периоды

### 2.1. Git-история

| Период / источник | Проверенные артефакты |
|---|---|
| `9365ca64`, 2026-07-21 — начальный коммит | `V7__create_assessment.sql`, `V11__create_legacy_questions.sql`, `CreateQuestionRequest.java`, `AdminQuestionService.java`, перечисления `QuestionType` |
| `3b03a48f`, 2026-08-28 | `V146__add_question_content_and_attempts.sql`, модель `InputDefinition.correctAnswers` |
| `cbee2913`, 2026-09-01 | введение `EXPRESSION`; `QuestionContentValidator`, `AdminQuestionService`, `Question.ts` с `ExpressionAnswerSchema`, `QuestionComposer.tsx` |
| `fa44af68`, 2026-10-01 | `mathAnswerView.ts`: вычисляемый `correctAnswer` через `getMathFinalPayload` |
| `a231c600`, 2026-10-08 | контентный путь `EXPRESSION`, placeholder-ответы, `Action «Использовать как ответ»` |
| `62a1ecf3`, 2026-11-06 | изменение payload-пути: `EXPRESSION` исключён из structured-content path |
| `7e5b644d`, 2026-11-21 | checkpoint-коммит отдельного agent ref; содержит текущую структуру composer и source-файлов; не является предком HEAD |
| `43db32d2`, 2026-11-17 | текущий HEAD `main`; использован для проверки того, что вошло в основную линию |
| текущее рабочее дерево | исходники, миграции и спецификация в фактическом состоянии проверки; многие файлы изменены или untracked |

Проверено 261 коммит во всех refs. Даты истории: 2026-07-21 — 2026-11-21. Основная линия `main` заканчивается `43db32d2`; checkpoint `7e5b644d` находится вне линии HEAD.

### 2.2. Файлы и разделы

- `backend/src/main/resources/db/migration/V7__create_assessment.sql`.
- `backend/src/main/resources/db/migration/V11__create_legacy_questions.sql`.
- `backend/src/main/resources/db/migration/V146__add_question_content_and_attempts.sql`.
- `backend/src/main/resources/db/migration/V219__create_task_table_and_migrate_data.sql`.
- `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/QuestionContentValidator.java`.
- `backend/src/main/java/ru/ildar/schoolpoint/question/service/AdminQuestionService.java`.
- `backend/src/main/java/ru/ildar/schoolpoint/question/entity/QuestionEntity.java`.
- `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/QuestionOptionEntity.java`.
- `backend/src/main/java/ru/ildar/schoolpoint/education/domain/model/ExerciseSnapshotV1.java`, `ExerciseSnapshotV2.java`.
- `backend/src/main/java/ru/ildar/schoolpoint/education/application/service/ExerciseSnapshotFactory.java`.
- `frontend/src/features/content-studio/exercises/components/questionPayload.ts`.
- `frontend/src/features/content-studio/exercises/components/QuestionComposer.tsx` и его исторические версии.
- `frontend/src/features/question-editor/composer/...` — текущий composer после checkpoint.
- `frontend/src/features/lesson-editor/model/math/mathAnswerView.ts` и тесты.
- `frontend/src/features/content-studio/questions/types/Question.ts`.
- `docs/audit/03-expression-audit-verification.md`.
- `docs/audit/expression-v1-specification-review.md`.

## 3. Подтверждённые исторические механизмы и форматы

### 3.1. Произвольная непустая строка — подтверждённый исторический контракт

Самый ранний слой хранения не накладывал форматных ограничений:

- `9365ca64:backend/src/main/resources/db/migration/V7__create_assessment.sql:48-56` — `question_option.text TEXT NOT NULL`; формат не задан.
- `9365ca64:backend/src/main/resources/db/migration/V11__create_legacy_questions.sql:25` — `correct_answer VARCHAR(255) NOT NULL`; формат не задан.
- `9365ca64:backend/src/main/java/ru/ildar/schoolpoint/question/dto/CreateQuestionRequest.java` — `correctAnswer` объявлен как `String` с `@Size(max=500)`, без форматной аннотации.
- `9365ca64:backend/src/main/java/ru/ildar/schoolpoint/question/service/AdminQuestionService.java` — для текстовых типов проверяется только `correctAnswer == null || isBlank()`.
- `cbee2913` добавил `EXPRESSION` в оба перечисления `QuestionType` и добавил для него ветку валидации: запрет `options`, требование непустого `correctAnswer`, но **никакой проверки формата**.
- Текущий `QuestionContentValidator.java:184-202` сохраняет те же ограничения и дополнительно запрещает `content`/`sentenceBuilderContent`; строки `:271-273` сохраняют `correctAnswer` как текст правильной опции.
- Текущий `AdminQuestionService.java:149-158,220` тоже требует только непустую строку и сохраняет её как есть.

Вывод: исторически подтверждён **класс форматов «любая непустая строка до ограничения длины DTO/БД»**. Это доказательство контракта и кода, а не доказательство того, что конкретные строки `\frac{1}{2}`, `x^2`, `1/0`, `12/2024`, `Москва` действительно сохранялись в production-БД.

### 3.2. Вычисляемые рациональные строки — подтверждённый authoring-путь

С `fa44af68` (2026-10-01) введён `getMathFinalPayload`:

```text
formatRational(final.rational) из последнего точного шага,
иначе fallback analysis.display
```

Исторические тесты в `fa44af68` и `7e5b644d:frontend/src/features/lesson-editor/model/math/mathAnswerView.test.ts` фиксируют значения:

- `10`, `5/6`, `1/2`, `2/3`, `21/2`, `5`, `14`, `20`;
- `analysis.display = '20/2'`, но payload `10`;
- для `1.5 =` verification показывает display `15/10`, payload `3/2`.

Текущий `mathAnswerView.ts:74-84` сохраняет то же правило. Это подтверждает исторический формат эталонной строки как:

- целое число;
- дробь `n/d` из точного рационального значения, обычно сокращённая;
- потенциально несокращённая строка из `analysis.display` при fallback.

Большинство зафиксированных примеров (`10`, `5/6`, `1/2`, `2/3`, `21/2`, `5`, `14`, `20`) попадают в канонический whitelist §4.1. `15/10` и `20/2` явно перечислены в Legacy-whitelist §4.3.

### 3.3. Ручной ввод — подтверждённый исторический источник `correctAnswer`

`QuestionComposer.tsx` содержал TextField с прямым изменением состояния:

- `cbee2913:...QuestionComposer.tsx:611` — `onChange={(e) => onCorrectAnswerChange(e.target.value)}`;
- `a231c600:...QuestionComposer.tsx:1279`;
- `62a1ecf3` — то же;
- `7e5b644d:frontend/src/features/question-editor/composer/components/panels/AnswerPanel.tsx:193`.

Кнопка «Использовать как ответ» добавляет второй, независимый путь записи. Повторное вычисление не перезаписывает уже установленное значение. Таким образом, ручной ввод исторически мог сохранить любую строку, прошедшую backend-проверку непустоты.

### 3.4. Структурированные ответы EXPRESSION в контенте — исторический механизм, не формат `correctAnswer`

В `cbee2913`:

- `EXPRESSION` входил в `PLACEHOLDER_ANSWER_TYPES`;
- ответы хранились в `content.inputs[].correctAnswers: string[]`;
- `ExpressionAnswerSchema.correctLatex` был объявлен в `Question.ts`, но нигде не использовался;
- `ComposedQuestionContent.answerSchema` не подключался к API, composer state или payload.

В `a231c600`:

- `questionPayload.ts:83-86` — direct types только `NUMBER`, `SHORT_TEXT`;
- `CONTENT_PAYLOAD_TYPES` включал `EXPRESSION`;
- `serializeStructuredDocument` передавал `correctAnswersByPlaceholder` в `content`;
- `directAnswerFields` для `EXPRESSION` не добавлял скалярный `correctAnswer`.

В `62a1ecf3` `EXPRESSION` удалён из `CONTENT_PAYLOAD_TYPES`, чтобы отправить скалярный `correctAnswer`, но `DIRECT_ANSWER_TYPES` всё ещё содержал только `NUMBER`, `SHORT_TEXT`. В `7e5b644d` direct types уже включает `EXPRESSION`.

Вывод: в истории был период, когда ответы EXPRESSION хранились в structured content, а не в скалярном `correctAnswer`. Это подтверждённый исторический механизм, но он не образует формат `correctAnswer` и не описывается текущим whitelist.

### 3.5. Хранение и Snapshot не изменяют формат

- `V219__create_task_table_and_migrate_data.sql` переносит `question_option` от `question_version` к `task`, сохраняя `id`, `task_id`, order и текст; миграция не проверяет и не нормализует формат текста.
- `ExerciseSnapshotV1.OptionSnapshot:92-97` и `ExerciseSnapshotV2.OptionSnapshot:136-141` хранят `String text`.
- `ExerciseSnapshotFactory.java:229-236,346-353` копирует `option.getText()` без преобразования.
- Legacy `QuestionEntity.java:54-55` хранит `correct_answer` как `String`.

Вывод: слой хранения и Snapshot исторически не накладывали дополнительного формата и не дают оснований сузить whitelist.

### 3.6. `ExpressionAnswerSchema.correctLatex` не является историческим форматом

`cbee2913` ввёл тип с полем `correctLatex`, но `docs/audit/03-expression-audit-verification.md` §2.1–2.4 подтвердил:

- единственное объявление;
- отсутствие usage в production, tests и API;
- Этот тип не подключён к цепочке данных.

Следовательно, LaTeX-схема не может считаться подтверждённым историческим форматом `correctAnswer`.

## 4. Сопоставление с текущим whitelist

| Исторический формат / механизм | Подтверждение | Статус в §4.1/§4.3 |
|---|---|---|
| Любая непустая строка | валидация только на nonblank во всех проверенных слоях; TextField ручного ввода | Вне whitelist; шире текущего whitelist |
| Целое число (`10`, `14`, `20`, `5`) | `getMathFinalPayload` tests | Канонический §4.1 |
| Сокращённая дробь `n/d` (`5/6`, `1/2`, `2/3`, `21/2`, `6/35`, `-1/6`) | `getMathFinalPayload`/composer tests | Канонический §4.1, если `gcd=1` |
| Несокращённая display-строка `15/10`, `20/2` | verification §5 and tests | Разрешена только как Legacy §4.3 |
| Произвольные decimals (`0.5`, `1.25`, …) | §2.1/verification как ручной ввод; конкретные значения для EXPRESSION не найдены | Whitelist включает `1.5`, `-0.5`; остальные decimals не разрешены |
| LaTeX `\frac{1}{2}`, `$1/2$` | объявлен `correctLatex`, но не использовался; F-09 приводит как пример | Не whitelist; фактическое использование не подтверждено |
| `x^2`, `1/0`, `12/2024`, `Москва` | F-09 и §2.1 описывают как возможный ручной ввод; конкретные сохранённые значения не найдены | Не whitelist |
| Структурированный путь `content.inputs[].correctAnswers` | исторический путь EXPRESSION в коммитах cbee/a231 | Не формат `correctAnswer`; текущая спецификация исключает content |

## 5. Форматы, отсутствующие в whitelist

По истории репозитория подтверждено, что whitelist уже уже, чем исторически допустимый контракт:

1. **Произвольная непустая строка** — прямо подтверждена проверкой backend и TextField ручного ввода. Текущий whitelist разрешает только закрытые канонические и Legacy-формы.
2. **Строки `\frac{1}{2}`, `x^2`, `1/0`, `12/2024`, `Москва`** — отсутствуют в whitelist. Источник F-09 и текущая §2.1 показывают, что такие значения могли быть введены вручную и сохранены как непустые строки, но история репозитория не содержит конкретной записи БД или fixture с этими значениями именно для `EXPRESSION`.
3. **Любая другая несокращённая дробь или десятичная форма**, не перечисленная в §4.3, — исторически сохраняемая строка, но не whitelist. Конкретные production-значения не подтверждены.
4. **Структурированный контентный путь** — исторически использовался для ответов EXPRESSION, но не является текущим форматом `correctAnswer`; он не должен расширять whitelist без отдельного PO-решения.

## 6. Ограничения исследования

- Нет доступа к production-БД, дампам, бэкапам или логам сохранённых `correctAnswer`; поэтому невозможно доказать, какие конкретные значения реально хранились для вопросов `EXPRESSION`.
- Нет миграций, которые создавали бы конкретные значения `correctAnswer` для `EXPRESSION`; в миграциях задана только схема.
- Нет seed-файлов SQL с `EXPRESSION` и непустым `correctAnswer`.
- История содержит checkpoint-коммиты (`7e5b644d`, `a231c600` и др.) с неполной или нелинейной историей происхождения; `7e5b644d` не является предком HEAD.
- Текущее рабочее дерево содержит множество uncommitted изменений и отличается от HEAD, поэтому оно не может служить доказательством исторического состояния без оговорок.
- Тесты подтверждают примеры payload, но не факт сохранения этих значений в БД именно для типа `EXPRESSION` во все периоды.
- F-09 перечисляет проблемные примеры, но это аудиторский список, а не найденные в репозитории сохранённые значения.

## 7. Вопросы, которые нельзя разрешить по истории репозитория

1. Какие именно строки `correctAnswer` реально хранились в production для вопросов `EXPRESSION` до введения текущего whitelist?
2. Встречались ли в этих данных `\frac{1}{2}`, `x^2`, `1/0`, `12/2024`, `Москва` или произвольный текст?
3. Какой объём historical данных был создан в период content-based `EXPRESSION` и migrated в скалярный `correctAnswer`?
4. Все ли historical неканонические строки были нормализованы или мигрированы при переходе к direct-answer path?
5. Требуют ли найденные классы форматов расширения whitelist, либо PO подтверждает их как `INVALID_CONTRACT`?

## 8. Итоговый вывод

**Полнота текущего whitelist историческими данными репозитория не подтверждена; доказательств недостаточно.**

История надёжно подтверждает, что backend и authoring длительное время допускали произвольную непустую строку `correctAnswer`, а текущий whitelist уже этого исторически допустимого пространства. Конкретные спорные строки из F-09 не найдены как фактически сохранённые значения в истории репозитория, поэтому нельзя ни доказать необходимость их включения в whitelist, ни доказать, что они никогда не встречались. Требуется внешний источник данных или решение PO; настоящий отчёт не предлагает исправлений.

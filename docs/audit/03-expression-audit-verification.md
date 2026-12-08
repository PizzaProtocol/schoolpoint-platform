# Дополнительная проверка результатов аудита EXPRESSION (Stage 0)

**Проект:** SchoolPoint-Monorepo  
**HEAD:** `43db32d2` (`chore: create .ai/instructions structure for AI agent documentation`)  
**Тип работы:** Verification / Technical Investigation  
**Ограничение:** production-код, тесты, DTO и API не изменялись. Для получения фактических результатов использован временный диагностический тест-файл, удалённый после запуска; в работе остался только настоящий отчёт.

---

## 1. Состояние Git и worktree

| Проверка | Факт |
|---|---|
| HEAD | `43db32d2` — тот же, что и в первом аудите |
| Worktree | 149 записей `git status --short` (modified/untracked/deleted) на момент проверки; точный снимок содержимого всего worktree на момент первого аудита отсутствует |
| Изменения во время проверки | Временный файл `frontend/src/test/__precision_probe.test.ts` создан и удалён; `git status --short \| grep __precision` → пусто |
| Mtime ключевых файлов | Все файлы Math Engine, совместимого слоя, Authoring и Backend-потоков имеют mtime **до** 2026-11-21 (дата первого аудита и настоящей проверки). Примеры: `math-engine/parser.ts`, `evaluator.ts`, `rational.ts`, `latexParser.ts`, `math/evaluator.ts` — 2026-09-29 15:25; `questionPayload.ts` — 2026-11-13 09:30; `SnapshotQuestionAttemptService.java` — 2026-11-20 13:03. Mtime — дополнительное, но недостаточное доказательство: он не заменяет сравнение содержимого файлов |
| Посторонние изменения | `docs/audit/02-1-as-is-architecture.md` имеет mtime 2026-11-21 10:08 (изменён внешним процессом в ходе сессии), но не содержит упоминаний EXPRESSION и не влияет на выводы |

**Вывод:** HEAD совпадает с первым аудитом (`43db32d2`), а рабочее дерево содержит 149 записей modified/untracked/deleted. Идентичность содержимого всего рабочего дерева с состоянием первого аудита **не подтверждена**: надёжного снимка или хэшей всех исследованных файлов на момент первого аудита нет. Результаты дополнительной проверки относятся к фактически исследованному состоянию файлов; исходники в ходе проверки не изменялись.

---

## 2. Проверка `ExpressionAnswerSchema`

### 2.1 Все объявления и использования

Полный поиск (исключая `node_modules`, `dist`, `target`, `.git`):

| Обозначение | Расположение | Статус |
|---|---|---|
| `ExpressionAnswerSchema` | `frontend/src/features/content-studio/questions/types/Question.ts:82-85` | единственное объявление |
| `correctLatex` | там же, строка 84 | единственное поле типа |
| `AnswerSchema = … \| ExpressionAnswerSchema \| …` | там же, строка 97 | только в схеме объединения |
| `ComposedQuestionContent.answerSchema` | там же, строки 99-102 | только объявление интерфейса |

Использований в production-коде, тестах и документации **не найдено**:
- `grep -rn "ExpressionAnswerSchema\|correctLatex\|AnswerSchema\|ComposedQuestionContent"` по репозиторию → только перечисленные строки в `Question.ts` (плюс бинарный кэш `.aider.tags.cache.v4/cache.db`, не являющийся исходником);
- `grep -rn -i "answerSchema\|correctLatex\|ComposedQuestionContent\|ExpressionAnswerSchema" --include="*.md"` → пусто;
- `git grep "answerSchema"` в 40 последних коммитах всех refs → только `Question.ts`, никогда не встречалось в других файлах;
- `frontend/src/features/question-editor/Final_Report.md:20-22` упоминает «Answer Schemas» как возможность модели данных, но не подтверждает использование.

### 2.2 История и назначение

- Тип введён коммитом `cbee2913` (`fix(education): harden exercise activity lifecycle`, 2026-09-01) вместе с блок-моделью вопроса: `ContentBlock`, `AnswerPlaceholderContentBlock`, `NumberAnswerSchema`, `ExpressionAnswerSchema`, `FillInBlanksAnswerSchema`, `ChoiceAnswerSchema`, `ComposedQuestionContent`.
- В том же коммите в `QuestionType` добавлены `EXPRESSION` и `FILL_IN_BLANKS`, а `activityId` заменён на `exerciseId`.
- В введённом виде `ComposedQuestionContent` не подключён ни к одному API, ни к composer state, ни к payload-сборщику. За все последующие коммиты подключения не появилось.
- ADR `backend/docs/architecture/ADR-012-exercise-question-ownership.md` того же коммита не упоминает `ExpressionAnswerSchema`, `answerSchema` или `correctLatex`.

### 2.3 Другие контракты EXPRESSION

Альтернативных контрактов answer-схемы не обнаружено:
- Backend: все упоминания `EXPRESSION` — это `QuestionType` и ветки `correctAnswer`/`options` (`QuestionContentValidator.java:184-202, 271-273`, `QuestionVersionEntity.java:517, 576-596`, `SnapshotQuestionAttemptService.java:106-112`, `StudentExerciseSnapshotService.java:321-334, 451-463`). Отдельного DTO/схемы для математического ответа нет.
- Frontend: `frontend/src/features/lesson-editor/model/mathExpression.ts` — контракт `MathExpressionResult` для преобразования текста в LaTeX в редакторе урока (используется в `EditableRichBlock.tsx:24`); это **не** контракт ответа EXPRESSION.
- Фактический контракт ответа — скалярная строка `correctAnswer` (`Question.ts:212-227`, `questionPayload.ts:140-144`, `CreateQuestionRequest.java:51`).

### 2.4 Роль типа

**Подтверждено:** `ExpressionAnswerSchema` — неиспользуемый остаток незавершённой модели `ComposedQuestionContent`, введённой коммитом `cbee2913`. Он не мёртв в смысле «удалён» (тип компилируется и экспортируется), но не участвует ни в одной цепочке данных. Это **часть незавершённой реализации**, а не рабочий контракт.

**Влияние на текущий Authoring:** отсутствие/неиспользование типа не влияет на сохранение `correctAnswer`. Путь сохранения использует `DIRECT_ANSWER_TYPES` и строку `correctAnswer` (`questionPayload.ts:83-86, 140-144`), Backend сохраняет её как `QuestionOptionEntity.text` (`QuestionContentValidator.java:271-273`). Риск лишь в том, что существует два «контрактов» (неиспользуемый `correctLatex` и рабочий `correctAnswer`) создаёт ложное впечатление о наличии LaTeX-формата эталона.

---

## 3. Проверка числовой точности по всей цепочке

### 3.1 Методика

Использован временный тест `frontend/src/test/__precision_probe.test.ts` (удалён после прогона), который последовательно вызывал реальные функции:

```
parseLatex(input) → evaluate(ast) → legacyToCore(ast)
analyzeLatex(input + ' =') → getMathFinalPayload(analysis)
parseExpression(input) и evaluateExpression(input)  // core-эталон
toSafeNumbers({n,d})
```

Команда: `npx vitest run src/test/__precision_probe.test.ts --reporter=verbose` → `1 passed`, вывод ниже.

### 3.2 Фактические результаты

| Вход | `parseLatex` (Legacy AST) | `legacyToCore` | `evaluate` / `analyzeLatex` | `getMathFinalPayload` | Core `evaluateExpression` |
|---|---|---|---|---|---|
| `9007199254740993` (= 2^53+1) | `{num: 9007199254740992}` — уже округлено | `{number: 9007199254740992n}` | `ok:false, reason:'non-finite'`; `status:'invalid'` | `null` | `{n: 9007199254740993n, d: 1n}` — точно |
| `123456789012345678901234567890` | `{num: 1.2345678901234568e+29}` | `{number: 123456789012345677877719597056n}` | `non-finite`; `status:'invalid'` | `null` | `{n: 123456789012345678901234567890n, d: 1n}` — точно |
| `0.123456789012345678` | `{binary:'/', left:{num:123456789012345680}, right:{num:1000000000000000000}}` | дробь `123456789012345680n / 1000000000000000000n` (числитель отличается от исходного на 2) | `non-finite`; `status:'invalid'` | `null` | `123456789012345678n / 1000000000000000000n` — точно |
| `1.5` | `{binary:'/', left:{num:15}, right:{num:10}}` | `15n / 10n` | `ok`, `{n:15,d:10}`, `display:'15/10'` | **`'3/2'`** | `15n/10n`, шаг REDUCE → `3n/2n` — совпадает |
| Legacy AST `{kind:'num', value:0.5}` (вручную) | — | `{number: 0n}` (`Math.trunc`) | — | — | core-парсер такую дробную `num` не создаёт |

Дополнительно: `toSafeNumbers({n:123456789012345678901234567890n,d:1n})` → `null`; `formatRational({n:9007199254740992,d:1})` → `'9007199254740992'`.

### 3.3 Поэтапный разбор

1. **LaTeX → Legacy AST (`latexParser.parseNumber`)**  
   `frontend/src/features/lesson-editor/model/math/latexParser.ts:189-207`. Целые читаются как `Number(intPart)`; десятичные как `(Number(intPart) * 10^k + Number(fracPart)) / 10^k`. Здесь происходит **реальное округление** (примеры 2^53+1 → 2^53, 18-значная дробь → `…680` вместо `…678`).

2. **Legacy AST → Core AST (`legacyToCore`)**  
   `frontend/src/features/lesson-editor/model/math-engine/latexAdapter.ts:27-31`: `BigInt(Math.trunc(node.value))`. Для parser-сгенерированных AST значения уже целые, поэтому потерь нет; для дробного `num` со значением 0.5 → `0n` (продемонстрировано). Вызов `evaluateLegacyAst` с таким AST в production не встречается (только экспорт в `math/index.ts:24`), поэтому этот риск остаётся теоретическим для текущего UI.

3. **Core Engine → Legacy (`math/evaluator.ts`)**  
   `calculate`: `evaluateNode(legacyToCore(node))` → `toSafeNumbers` (`rational.ts:123-128`). Проверка `Number.isSafeInteger` **отсекает** все результаты за пределами safe-integer: `evaluate` возвращает `{ok:false, reason:'non-finite'}` (`evaluator.ts:42-55`). Следовательно, искажённое `num` не превращается в искажённый сохранённый ответ — он вообще не даёт ответа.

4. **`analyzeLatex` → `getMathFinalPayload`**  
   `mathEngine.ts:71-102` и `mathAnswerView.ts:79-84`. При `non-finite` статус `invalid`, payload `null` — кнопка «Использовать как ответ» не появляется. При успехе payload берётся из **последнего шага** (`formatRational(final.rational)`), а не из `analysis.value` (float). Поэтому float `value` (`safe.n / safe.d`) в `correctAnswer` не попадает.

5. **Подтверждённые тесты**  
   - `rational.test.ts:84-87` — большие bigint точны в core.
   - `engine.test.ts:107-110` — `123456789012345678901234567890 + 1` точен в core.
   - `mathAnswerView.test.ts:30-45, 57-68` — payload `10` для `20/2+20/2` и `1/2` для `2/3×3/4`.

### 3.4 Итог по сценариям

| Сценарий | Потеря в parser | Сохранение исходного значения | Влияние на `correctAnswer` | Обходной путь |
|---|---|---|---|---|
| Целые > 2^53 | Да (Number) | Нет в legacy; да в core | Нет: ответ не предлагается (`null`) | Core `evaluateExpression` даёт точный bigint, но не подключён к authoring |
| Длинные десятичные | Да (Number) | Нет в legacy; да в core | Нет: ответ не предлагается | тот же обходной путь |
| Дробный `num` в Legacy AST | Да (`Math.trunc`) | Нет | Нет в текущем UI (`evaluateLegacyAst` не используется) | Core AST не имеет дробных `num` |
| Значения вне safe-integer при обратном преобразовании | — | Core точен | `toSafeNumbers → null` → `invalid`, payload `null` | `formatRationalDisplay`/`rationalToLatex` core работают с bigint |
| `getMathFinalPayload` | Нет потери точности | Значение **меняется семантически**: `1.5 → 3/2`, `20/2 + 20/2 → 10` (по тесту `mathAnswerView.test.ts:30-45`) | `correctAnswer` сохраняет приведённый результат | Ручной ввод в `AnswerPanel` сохраняет строку как есть |

**Корректировка первого аудита:** утверждение «потенциальная потеря числовой точности» подтверждено **на уровне parser/legacy AST**, но требует уточнения: в текущем production-пути эта потеря **не доходит до сохранённого `correctAnswer`**, потому что safe-integer guard отвергает такие результаты. Реальный риск для контракта — не округление, а **неопределённость Normalize/Reduce**: `getMathFinalPayload` выдаёт сокращённый результат, тогда как `analysis.display` содержит несокращённый (`15/10` vs `3/2`).

---

## 4. Конкретные примеры потери точности

1. `parseLatex('9007199254740993')` → `num: 9007199254740992`; core `parseExpression` → `9007199254740993n`. Расхождение на 1 уже в Legacy AST.
2. `parseLatex('123456789012345678901234567890')` → `num: 1.2345678901234568e+29`, после `legacyToCore` → `123456789012345677877719597056n`, т.е. начиная с 18-й цифры значение отличается от исходного. Core сохраняет `123456789012345678901234567890n`.
3. `parseLatex('0.123456789012345678')` → `123456789012345680 / 1000000000000000000`; core → `123456789012345678 / 1000000000000000000`. Числитель отличается на 2.
4. `legacyToCore({kind:'num',value:0.5})` → `{kind:'number',value:0n}`.

Все четыре результата получены локально запуском реальных функций (см. §3.1), а не выведены из комментариев.

---

## 5. Проверка формирования `correctAnswer`

| Этап | Факт |
|---|---|
| Источник payload | `getMathFinalPayload`: `formatRational(final.rational)` из последнего структурированного шага; fallback `analysis.display` (`mathAnswerView.ts:79-84`) |
| Пример `1.5 =` | `analysis.display = '15/10'`; `getMathFinalPayload = '3/2'` (пробный запуск) |
| Пример `10/2 + 10/2 =` | `getMathFinalPayload = '10'`, шаги содержат `\frac{10+10}{2}`, `\frac{20}{2}` (`mathAnswerView.test.ts:30-45`) |
| Запись в composer | `useQuestionComposerState.ts:715-724` — `correctAnswer: value` для типов прямого ответа |
| Payload | `questionPayload.ts:140-144` — `correctAnswer.trim()` |
| Backend | `QuestionContentValidator.java:184-202` (непустота, запрет других каналов), `:271-273` (option), `CreateQuestionRequest.java:51` (`≤500`) |
| Восстановление | `contentBlocks.ts:153-159` — `options.find(o=>o.correct).text` |

**Вывод:** сохранённый `correctAnswer` — это уже **приведённое/сокращённое** значение, а не исходная формула и не `display`. Строка не имеет версии/канонического синтаксиса; `ExpressionAnswerSchema.correctLatex` в этом пути не участвует.

---

## 6. Причины ошибок Backend-тестов

### 6.1 `SimpleValueQuestionAnswerServiceTest`

**Команда:** `./mvnw -q -o -Dtest=SimpleValueQuestionAnswerServiceTest,QuestionAnswerControllerTest test`  
**Отчёт:** `backend/target/surefire-reports/ru.ildar.schoolpoint.assessment.application.service.SimpleValueQuestionAnswerServiceTest.txt` — `Tests run: 25, Errors: 25`.

Причина: `org.mockito.exceptions.misusing.UnfinishedStubbingException`, точка — `SimpleValueQuestionAnswerServiceTest.setUp`, строка **87**:

```java
when(question.getExercise()).thenReturn(mockExercise());
```

`mockExercise()` (строки 97-101) сам выполняет `when(exercise.getId()).thenReturn(EXERCISE_ID)` **внутри незавершённого `when(...).thenReturn(...)`**. Mockito прямо указывает hint №3: «you are stubbing the behaviour of another mock inside before 'thenReturn' instruction is completed». `getExercise()` не `final` (`assessment/domain/QuestionEntity.java:376`), поэтому причина — именно вложенный stubbing, а не final-метод и не production-код.

### 6.2 `QuestionAnswerControllerTest`

**Отчёт:** `backend/target/surefire-reports/ru.ildar.schoolpoint.assessment.controller.QuestionAnswerControllerTest.txt` — `Tests run: 9, Errors: 9`.

Корневая причина из лога:

```
Caused by: UnsatisfiedDependencyException: Error creating bean with name 'auditContextFilter' …
No qualifying bean of type 'ru.ildar.schoolpoint.audit.service.AuditAttemptContext' available
```

- Тест помечен `@WebMvcTest(QuestionAnswerController.class)` (`QuestionAnswerControllerTest.java:41`) и объявляет моки только для 5 сервисов/репозиториев (строки 50-63).
- `AuditContextFilter` — `@Component` (`AuditContextFilter.java:32-56`) с конструктором, требующим `AuditAttemptContext`; в срезе `@WebMvcTest` фильтр подхватывается, а его зависимость не замокена.
- Это **проблема конфигурации теста**, не production-кода: в `@WebMvcTest` других контроллеров та же ошибка (`IdentityControllerLoginJsonTest.java:36`, `AuditQueryControllerTest.java:20`; их surefire-отчёты содержат тот же `NoSuchBeanDefinitionException`). Рабочий тест `AdminMediaAssetDeletionControllerTest` использует `@SpringBootTest` + `@MockBean AuditAttemptContext/AuditContextFilter` и проходит (`Tests run: 6, Errors: 0`).

### 6.3 Характер и история

| Вопрос | Ответ |
|---|---|
| Это ошибки production-кода? | Нет. Обе — ошибки тестового кода/конфигурации |
| Это состояние worktree? | Нет: оба тест-файла побайтово совпадают с baseline-коммитом `7e5b644d` (`git diff --no-index` → пусто); оба в работе `??` (untracked), в HEAD отсутствуют |
| Существовали ли ошибки до текущих изменений? | Для этих двух тестовых файлов — да: в `7e5b644d` (commit 2026-11-21 08:45, «baseline checkpoint», не предок HEAD) та же строка 87 и тот же `@WebMvcTest`. Аналогичные `@WebMvcTest`-падения есть в отслеживаемых HEAD-тестах. Это доказательство для двух файлов, не для всего worktree |
| Можно ли запустить без изменения кода? | Запустить — да (выполнено). Сделать проходящими без правки тестов/тестовой конфигурации — **нельзя**: для первого нужен вызов `mockExercise()` до `when(...)`; для второго — мок `AuditAttemptContext` или исключение фильтра из среза. Оба изменения находятся вне scope |

**Дополнительно:** исходная команда в первом отчёте включала оба теста; из-за `UnfinishedStubbingException` в `setUp` все 25 тестов сервиса падают ещё до вызова production-методов, поэтому результаты этих тестов **не могут служить доказательством** корректности или некорректности проверки ответов.

---

## 7. Сопоставление с первым аудитом

| Вывод первого аудита | Результат проверки |
|---|---|
| `ExpressionAnswerSchema` не используется | **Подтверждено** (единственное объявление, Usage = 0; введён в `cbee2913` и не подключён) |
| Существуют потери точности в Authoring | **Подтверждено частично / уточнено**: потеря реальна на `latexParser → Legacy AST`, но safe-integer guard предотвращает попадание искажённых значений в `correctAnswer` |
| `correctAnswer` формируется через `getMathFinalPayload` | **Подтверждено**; дополнительно выявлено сокращение значения (`1.5 → 3/2`) |
| Backend не проверяет EXPRESSION в Legacy/Snapshot | **Подтверждено** для исследованных файлов: код не менялся в ходе проверки; mtime до даты аудита. Идентичность всего worktree с первым аудитом не подтверждена |
| Ошибки Backend-тестов имеют место | **Подтверждено, причины установлены**: вложенный Mockito-stubbing и отсутствующий бин `AuditAttemptContext` в `@WebMvcTest` |
| Актуальность отчёта | **Подтверждена в границах исследованных файлов**: HEAD совпадает; исходники в ходе проверки не менялись. Полная идентичность worktree не подтверждена |

---

## 8. Итоговая таблица

| Проверяемый вывод | Результат | Доказательства | Влияние на дальнейшую разработку |
|---|---|---|---|
| `ExpressionAnswerSchema` не используется | **Подтверждён** | `Question.ts:82-85, 97-102`; `grep` по репозиторию и 40 коммитам; History: `cbee2913` | Нельзя опираться на `correctLatex` как на контракт; spec v1 должна явно выбрать формат `correctAnswer` |
| Потеря точности в Authoring | **Подтверждена на этапе parser/AST; опровергнута как причина неверного `correctAnswer`** | Пробные запуски §3.2; `latexParser.ts:189-207`; `latexAdapter.ts:27-31`; `rational.ts:123-128`; `math/evaluator.ts:42-55` | Core math-engine нельзя напрямую переиспользовать в authoring; при spec v1 нужно решить, где находится точный парсер |
| Формирование `correctAnswer` | **Подтверждено + уточнение о сокращении** | `mathAnswerView.ts:79-84`; probe `1.5 → 3/2`; `mathAnswerView.test.ts:30-45` | Требуется определить, сохраняется ли authored form или приведённое значение; сейчас это не различается |
| Ошибки Backend-тестов | **Установлена причина** | Surefire-отчёты; `SimpleValueQuestionAnswerServiceTest.java:87, 97-101`; `QuestionAnswerControllerTest.java:41-63`; `AuditContextFilter.java:32-56`; `7e5b644d` | Тесты не являются доказательством работы/Bad проверки; перед NEXT-этапом нужно отдельное исправление test infra (вне scope) |
| Актуальность первого аудита | **Подтверждена частично** | HEAD `43db32d2`; mtime и прямое чтение исследованных файлов; `git status` | Первый отчёт можно использовать как основу для spec v1 в границах подтверждённых файлов и с учётом уточнений §3 и §5; полная идентичность worktree не подтверждена |

---

## 9. Оставшиеся неопределённости

1. **Почему `ComposedQuestionContent` не был подключён** — по коду нельзя установить, была ли это осознанная отмена модели или незавершённая работа; в истории нет коммита, удаляющего использования (их никогда не было).
2. **Реальное использование `evaluateLegacyAst` вне репозитория** — внутри репозитория вызовов нет; если внешние потребители передают дробные `num`, усечение `Math.trunc` проявится, но это нельзя проверить по коду.
3. **Требуется ли spec v1 сохранять несокращённый результат** (`15/10`) или сокращённый (`3/2`) — текущий код делает и то, и другое в разных полях (`display` vs payload); продуктивное решение вне scope.
4. **Были ли бы проходящими эти Backend-тесты на каком-либо другом коммите** — история содержит только один checkpoint, содержащий уже сломанные версии; более ранней ревизии этих файлов нет.
5. **Поведение production-БД и объём V1 snapshot** — по репозиторию не определяется; требует доступа к среде.
6. **Полная идентичность содержимого рабочего дерева с состоянием первого аудита** — нет надёжного снимка или хэшей всех файлов на момент первого аудита; HEAD совпадает (`43db32d2`), но mtime и `git status` не доказывают побайтовое совпадение всего worktree.

---

**Статус:** проверка завершена. Production-код, тесты, DTO и API не изменялись. Настоящий отчёт дополняет первый аудит и не даёт разрешения на переход к разработке Backend Validator.

# Аудит контракта публичных ошибок EXPRESSION v1

**Обозначения.** Пути без префикса — основной checkout `/Users/ildarurazbahtin/РАБОЧАЯ/Project/JAVA/SchoolPoint-Monorepo`. Префикс `[WT]` ниже обозначает второй, некоммиченный checkout `.agents/worktrees/expression-equivalence-implementation/` (branch `expression-equivalence-implementation`). Оба checkout'а основаны на одном коммите `43db32d2`; различаются незакоммиченными файлами.

---

## 1. Краткий вывод

1. `ExpressionStudentErrorCode` содержит **11** значений (`ExpressionStudentErrorCode.java:17-72`). Все они перечислены в тесте `backend/src/test/java/.../ExpressionValidationContractTest.java:155-170`, но тест проверяет только наличие констант, а не условия их выдачи.
2. **Важное ограничение источника:** в основном checkout'е класса `ExpressionValidatorImpl` нет — есть только интерфейс `ExpressionValidator` (`ExpressionValidator.java:41-51`). Полная реализация с формированием кодов находится только в `[WT]backend/.../ExpressionValidatorImpl.java:43-155`, также некоммиченная. Поэтому ниже различаются:
   - коды, выдаваемые в полном варианте реализации `[WT]`;
   - коды, выдаваемые в основном checkout'е (только `EMPTY_ANSWER` и `EXPRESSION_TOO_LONG` через `InputContractValidator.java:209-236`);
   - коды, которые нигде в production-коде не создаются.
3. В `[WT]`-реализации **9 из 11** кодов имеют точки создания в production-коде. `MISSING_OPERAND` и `COMPUTATION_LIMIT_EXCEEDED` нигде не создаются — только объявлены в enum (и упомянуты в тесте наличия констант).
4. Соответствие со спецификацией установлено для **9 значений enum**: **3 значения** сопоставлены через групповое значение `INVALID_EXPRESSION`, **6 значений** — с конкретными `reasonCode`. При этом среди этих девяти значений `MISSING_OPERAND` только объявлен в enum и не создаётся в production-коде; `EVALUATION_ERROR` и `COMPUTATION_LIMIT_EXCEEDED` остаются без однозначного соответствия.
5. Публичного контракта в коде нет: `InputAnswerResult` не содержит `publicErrorCode` (`InputAnswerResult.java:20-29`), `InputEvaluationStatus` не содержит `INVALID_SYNTAX`/`NON_EVALUABLE` (`InputEvaluationStatus.java:13-17`). Это зафиксировано как ещё не реализованное решение PO в `docs/audit/expression-backend-integration-contract.md:71,76,331-334`.
6. Главное неустановленное — **представление значения** `publicErrorCode`: конкретный код или категория. Документ прямо помечает это как `[УТОЧНИТЬ]` (`expression-backend-integration-contract.md:220,334`). На основании только доступности enum в Backend делать вывод о допустимости его публикации нельзя: Javadoc самого результата называет `studentErrorCode` диагностикой для логирования, «не для прямого показа пользователю» (`ExpressionValidationResult.java:29-32`).

---

## 2. Инвентаризация `ExpressionStudentErrorCode`

Все строки enum: `ExpressionStudentErrorCode.java:21,26,31,36,41,46,51,56,61,66,71`.

| Значение | Где создаётся (production) | Условие | Статус результата | Фактический результат реализации |
|---|---|---|---|---|
| `EMPTY_ANSWER` | `InputContractValidator.java:219-223` (основной + `[WT]`); `[WT]math/Parser.java:57-60` | `studentAnswer.isBlank()`; в парсере — пустой список токенов / первый токен EOF | `INVALID_SYNTAX` | **Да, в обоих checkout'ах** |
| `UNSUPPORTED_OPERATION` | `[WT]math/Lexer.java:117-124` (буква или `^` → `isUnsupportedOperationCharacter`, `:167-169`); `[WT]math/Evaluator.java:82-85,166-168,323-325` (`EvaluationErrorCode.UNSUPPORTED_OPERATION`, `EvaluationErrorCode.java:22`) → `ExpressionValidatorImpl.java:131-136` | Неподдерживаемый символ в ответе; неподдерживаемый оператор в AST | `NON_EVALUABLE`: `ExpressionValidatorImpl.java:81-84` (лексер) и `:87-89,131-136` (evaluator) | **Да, только в `[WT]`**. В основном checkout'е — только объявление; в тесте `:98-102` используется в искусственном `invalidSyntax(...)` |
| `INVALID_FRACTION` | `[WT]math/Lexer.java:150-160` | `Rational.parse(text)` бросил `NumberFormatException` для числового токена; условия — напр. ведущий ноль (`Rational.java:105-109`), отсутствие дробной части после точки (`:111-113`), пустой знаменатель в дробной форме (`:134-136`) | `INVALID_SYNTAX` (`ExpressionValidatorImpl.java:85-86`) | **Да, только в `[WT]`** |
| `UNEXPECTED_TOKEN` | `[WT]math/Lexer.java:117-124` (не буква и не `^`); `[WT]math/Parser.java:65-70` (не съеденные токены), `:126-131` (нет `originalSymbol` оператора), `:211` (нет подходящего токена) | Недопустимый символ/токен или неверная последовательность | `INVALID_SYNTAX` (`:85-86`) | **Да, только в `[WT]`** |
| `MISSING_PARENTHESIS` | `[WT]math/Parser.java:189-191` | После разбора внутреннего выражения текущий токен не `RPAREN` | `INVALID_SYNTAX` (`:85-86`) | **Да, только в `[WT]`** |
| `MISSING_OPERAND` | Не создаётся ни в основном, ни в `[WT]` production-коде | — | — | **Только объявлен** (`ExpressionStudentErrorCode.java:46`; тест-проверка наличия — `ExpressionValidationContractTest.java:164`) |
| `DIVISION_BY_ZERO` | `[WT]math/Evaluator.java:158-163`, `:276-281`, `:315-320` → `ExpressionValidatorImpl.java:131-136` | Знаменатель/правый операнд равен нулю при вычислении, включая regroup S1 | `NON_EVALUABLE` (`:87-89`) | **Да, только в `[WT]`** |
| `EXPRESSION_TOO_LONG` | `InputContractValidator.java:227-232` (основной + `[WT]`); `[WT]math/Lexer.java:57-64` | Длина после `trim` > 1000 (`InputContractValidator.java:57`) | `INVALID_SYNTAX` | **Да, в обоих checkout'ах**. В основном `Lexer.java:57-58` выбрасывает `LexerException` **без** типизированного кода — до появления `studentErrorCode` доходит только проверка контракта |
| `AST_DEPTH_EXCEEDED` | `[WT]math/Parser.java:73-80,94-102,144-152,156-164,173-181,193-201` | Глубина AST `>= MAX_AST_DEPTH (64)` (`Parser.java:36`) | `INVALID_SYNTAX` (`:85-86`) | **Да, только в `[WT]`**. В основном checkout'е `Parser.java:65-166` выбрасывает исключения без кода |
| `COMPUTATION_LIMIT_EXCEEDED` | Не создаётся нигде | — | — | **Только объявлен** (`ExpressionStudentErrorCode.java:66`; тест — `:168`). См. также `expression-backend-integration-contract.md:222` |
| `EVALUATION_ERROR` | `[WT]math/Evaluator.java:47-52` (null-узел), `:122-126` (цепочка с <2 операндов), через `EvaluationErrorCode.EVALUATION_ERROR` (`EvaluationErrorCode.java:27`) → `ExpressionValidatorImpl.java:131-136` | Внутренняя ошибка вычисления, не классифицированная как деление на ноль/неподдерживаемая операция | `NON_EVALUABLE` (`:87-89`) | **Да, только в `[WT]`** |

Инвариант поля: `ExpressionValidationResult.java:56-92` — `studentErrorCode` обязателен и не null **только** для `INVALID_SYNTAX`/`NON_EVALUABLE` (`:81-90`), запрещён для `VERIFIED`/`NOT_VERIFIED` (`:61-70`) и `INVALID_CONTRACT` (`:71-80`). Фабрики: `:122-135`. Enum Javadoc ограничивает его применение теми же двумя статусами (`ExpressionStudentErrorCode.java:6-8`).

---

## 3. Таблица соответствий: Backend code → спецификация

`reasonCode` в спецификации — это коды Core `MathErrorCode` (`frontend/src/features/lesson-editor/model/math-engine/types.ts:83-90`), а не имена backend-enum.

| Backend code | Условие (кратко) | ExpressionValidationStatus | reasonCode спецификации | Категория | Источник подтверждения |
|---|---|---|---|---|---|
| `EMPTY_ANSWER` | blank / пустой ответ | `INVALID_SYNTAX` | `INVALID_EXPRESSION` **как группа**; отдельного reason `EMPTY_ANSWER` в таблице нет | `INVALID_SYNTAX` | §8.2 строка 342; §8.3 п.2 (`:361`); §9 строка 389. Backend: `InputContractValidator.java:219-223` |
| `EXPRESSION_TOO_LONG` | >1000 после `trim` | `INVALID_SYNTAX` | `INVALID_EXPRESSION` **как группа** | `INVALID_SYNTAX` | §8.2 строки 342, 353, 356; §8.3 п.3 (`:362`); §9 строка 393. Backend: `InputContractValidator.java:227-232` |
| `AST_DEPTH_EXCEEDED` | глубина AST ≥ 64 | `INVALID_SYNTAX` | `INVALID_EXPRESSION` **как группа** | `INVALID_SYNTAX` | §8.2 строки 342, 356; §8.3 п.3 (`:362`); §9 строка 393. Backend: `[WT]math/Parser.java:73-80` и др. |
| `INVALID_FRACTION` | `NumberFormatException` при разборе числового токена | `INVALID_SYNTAX` | `INVALID_FRACTION` (совпадение имени) | `INVALID_SYNTAX` | §8.2 строка 343; §7.3 строка 314; §9 строка 392. Backend: `[WT]math/Lexer.java:150-160` |
| `UNEXPECTED_TOKEN` | недопустимый символ/токен | `INVALID_SYNTAX` | `UNEXPECTED_TOKEN` | `INVALID_SYNTAX` | §8.2 строка 343; §9 строка 391. Backend: `[WT]math/Lexer.java:117-124`, `[WT]math/Parser.java:65-70,211` |
| `MISSING_PARENTHESIS` | нет `)` | `INVALID_SYNTAX` | `MISSING_PARENTHESIS` | `INVALID_SYNTAX` | §8.2 строка 343; §9 строка 391. Backend: `[WT]math/Parser.java:189-191` |
| `MISSING_OPERAND` | **не создаётся** | — | `MISSING_OPERAND` | `INVALID_SYNTAX` | §8.2 строка 343; §9 строка 391. Соответствие категории описано, но код в implementation не выдаётся |
| `UNSUPPORTED_OPERATION` | буква/`^` в лексере либо неподдерживаемый оператор AST | `NON_EVALUABLE` | `UNSUPPORTED_OPERATION` | `NON_EVALUABLE` | §8.2 строка 344; §7.3 строка 316; §9 строка 395; §11.5 `:490`. Backend: `[WT]ExpressionValidatorImpl.java:81-84,131-136` |
| `DIVISION_BY_ZERO` | `d = 0` при вычислении | `NON_EVALUABLE` | `DIVISION_BY_ZERO` | `NON_EVALUABLE` | §8.2 строка 345; §7.3 строка 315; §9 строка 394. Backend: `[WT]ExpressionValidatorImpl.java:131-136`, `[WT]math/Evaluator.java:158-163` |
| `EVALUATION_ERROR` | внутренняя ошибка evaluator | `NON_EVALUABLE` | **НЕ УСТАНОВЛЕНО**: в §8.2 такого кода нет. Ближайшие открытые формулировки — §9 строка 399 и §8.3 `:372` | По implementation `NON_EVALUABLE`; в спецификации прямо не зафиксировано | Backend: `[WT]ExpressionValidatorImpl.java:87-89,135`; `[WT]math/Evaluator.java:47-52,122-126` |
| `COMPUTATION_LIMIT_EXCEEDED` | **не создаётся** | — | **НЕ УСТАНОВЛЕНО**: параметры лимитов и категория результата открыты | **НЕ УСТАНОВЛЕНО** | §8.3 `:372`; §11.6 E `:502`; `expression-backend-integration-contract.md:222,389` |

### Замечания к сверке

- Спецификация различает **категорию** и **reasonCode**: «verdict … + reasonCode (из таблицы §8.2)» (§8.1 `:334`). Поэтому соответствие по категории не означает, что имя backend-кода совпадает с reasonCode: для `EMPTY_ANSWER`, `EXPRESSION_TOO_LONG`, `AST_DEPTH_EXCEEDED` spec использует одно групповое имя `INVALID_EXPRESSION`.
- `[WT]`–лексер не содержит отдельной проверки на `//`: символ `/` токенизируется как `DIVIDE` (`[WT]math/Lexer.java:97-100`), а `Rational.parse` вызывается только для цифрового токена (`:132-160`). Статически `1//2` даёт пару `DIVIDE DIVIDE` и дальше `UNEXPECTED_TOKEN` в `[WT]math/Parser.java:211`, тогда как spec §7.3 `:314` и §9 `:392` ожидают `INVALID_FRACTION`. Категория (`INVALID_SYNTAX`) при этом совпадает, но конкретный reasonCode — нет. Это влияния только на вопрос детализации публичного кода.
- Есть документальное напряжение в классификации неподдерживаемых конструкций: `[WT]ExpressionValidatorImpl.java:33-35` и §8.2/§9 относят их к `NON_EVALUABLE`, тогда как `ExpressionValidator.java:15-19` говорит об ошибках разбора вообще как об `INVALID_SYNTAX`, а §4.2 `:187` формулирует общее правило «ответ вне L_v1 → INVALID_SYNTAX». Более конкретные строки §8.2 `:344`, §7.3 `:316` и §9 `:395` дают `NON_EVALUABLE` для `^`/переменных; выявленное расхождение относится к формулировкам, а не к проверенному коду.

---

## 4. API-аудит

### Фактическое состояние DTO

- `InputAnswerResult.java:20-29` — 8 полей, `publicErrorCode` отсутствует. Создаётся в `InputQuestionAnswerService.java:227-236`, `SimpleValueQuestionAnswerService.java:237` и в двух ветках маскирования `AnswerFeedbackModePolicy.java:58-67,75-84`.
- `InputEvaluationStatus.java:13-17` — только `CORRECT`, `INCORRECT`, `HIDDEN`, `NOT_EVALUATED`; значений `INVALID_SYNTAX`/`NON_EVALUABLE` нет. Маскирование всех статусов (кроме `NOT_EVALUATED`) в `HIDDEN`: `AnswerFeedbackModePolicy.java:117-128`.
- Поиск по всему репозиторию: `publicErrorCode` встречается **только в документах** (`expression-backend-integration-contract.md:18,71,199,208-252,318-334` и `expression-open-questions-analysis.md:13-14,71-74`).
- Аналитический документ фиксирует это как целевое, но не реализованное состояние: `:71, :76, :204, :331-332`.

### Существующая практика публичных кодов

- `ErrorResponse.java:5-16` — поле `code` типа `String`; `GlobalExceptionHandler.java:54-71` передаёт клиенту `ex.getCode()` как строку.
- `ApprovalErrorCodes.java:7-42` — отдельный каталог строковых констант с префиксом модуля (`APPROVAL_ILLEGAL_TRANSITION` и др., `:13-39`).
- `ErrorCodeHttpStatusResolver.java:14-49` — явный реестр строковых кодов и HTTP-статусов; для EXPRESSION-ошибок эталона зарегистрированы `MISSING_CORRECT_ANSWER`, `INVALID_CANONICAL_FORMAT`, `CORRECT_ANSWER_TOO_LONG`, `MISSING_STUDENT_ANSWER` (`:44-48`).
- В EXPRESSION-исключениях внутренний enum превращается в строку через `.name()`: `ExpressionContractException.java:58`, `ExpressionRequestException.java:54`.
- Математические ошибки ученика по контракту — **не HTTP-ошибки**: они возвращаются в `InputAnswerResult` с HTTP 200 (`expression-backend-integration-contract.md:316-319`), то есть идут по иному каналу, чем `ErrorResponse`.
- Javadoc `ExpressionValidationResult.java:29-32` прямо называет `studentErrorCode` и `diagnosticInfo` диагностикой для логирования/отладки, «не для прямого показа пользователю». Это не запрещает решение PO публиковать код отдельным полем, но означает, что факт наличия enum **не является** основанием считать его публичным контрактом.

### Выводы по проверке API-контракта

1. Общепринятой практики передавать **внутренний Java-enum напрямую** в успешном DTO не обнаружено: публичные коды в найденных аналогах — строки из явного каталога/реестра.
2. Единого обязательного соглашения, запрещающего конкретные коды в публичном ответе, в исходниках нет; но и соглашения, разрешающего использовать `ExpressionStudentErrorCode` как публичный контракт, нет.
3. `ExpressionStudentErrorCode` **нельзя использовать как публичный контракт без дополнительного преобразования на основании одних лишь исходников**: нужно явно зафиксировать тип поля, множество допустимых значений и правила маскирования. Документ оставляет это неопределённым (`:220, :334`).
4. Оба варианта A и B требуют одних и тех же инфраструктурных изменений: добавление поля в `InputAnswerResult`, добавление двух значений в `InputEvaluationStatus`, передача кода в `AnswerFeedbackModePolicy` и его обнуление при скрытом вердикте (`:245-252`).

---

## 5. Сравнение вариантов A и B

Критерии применены одинаково к обоим вариантам. Оба варианта предположены в `expression-backend-integration-contract.md:220`; продуктовое решение не принимается.

| Критерий | Вариант A — конкретный код (`INVALID_FRACTION`, `DIVISION_BY_ZERO`, …) | Вариант B — только категория (`INVALID_SYNTAX` / `NON_EVALUABLE`) |
|---|---|---|
| **Стабильность API** | Ниже: публичное множество фактически равно внутреннему enum (11 значений, из которых одно не используется и одно не описано в spec). Переименование/удаление константы или изменение условий выдачи меняет observable API. Выбор имён internal enum и Core reasonCode не совпадает (`EMPTY_ANSWER` vs `INVALID_EXPRESSION`, `AST_DEPTH_EXCEEDED` vs `INVALID_EXPRESSION`). | Выше: два значения совпадают с категориями §8.1 и с уже утверждёнными PO значениями `InputEvaluationStatus` (`expression-backend-integration-contract.md:332`). Добавление новых внутренних кодов не меняет публичный контракт. |
| **Детализация обратной связи ученику** | Выше: различает 9 фактических диагностических причин; 8 из них прослеживаются до §8.2/§7.3/§9. | Ниже: различает только «форма записи» против «математическая неопределённость» (§8.1 `:330-331`). При этом spec §8.1 `:334` описывает verdict **+ reasonCode**, так что одна только категория не покрывает всю логическую модель spec. |
| **Зависимость frontend от Backend enum** | Высокая: клиенту нужна таблица всех значений и их трактовка; при прямом использовании Java-enum он связывается с внутренними именами и порядком изменений Backend. В репозитории Core использует собственные строки `MathErrorCode` (`types.ts:83-90`), отличные от backend-enum. | Низкая: два значения уже определены PO для `inputStatuses["answer"]` (`:214-215`); клиент может использовать их без знания parser/evaluator кодов. |
| **Возможность менять внутреннюю реализацию без изменения API** | Ограничена: любая смена набора кодов/условий их выдачи — обсуждение контракта. Дополнительный риск: расхождение `1//2` (backend `UNEXPECTED_TOKEN` vs spec `INVALID_FRACTION`, см. §3) и неописанный в spec `EVALUATION_ERROR`. | Высокая: любые внутренние коды и их условия остаются деталью реализации, пока сохранятся две категории. |
| **Совместимость с текущим `InputEvaluationStatus`** | Требует тех же двух новых значений в enum (`:332`); `publicErrorCode` будет нести информацию, частично дублирующую `inputStatuses["answer"]`, но более детальную. Маскирование — отдельная работа (`:245-252`). | Прямо согласуется с будущими значениями `INVALID_SYNTAX`/`NON_EVALUABLE` (`:214-215,332`), но создаёт **полное дублирование** с `inputStatuses["answer"]`: два разных поля несут одно и то же значение. Требует уточнения, чем тогда отличается назначение `publicErrorCode`. |
| **Дополнительные риски** | Публикация `UNSUPPORTED_OPERATION`/`DIVISION_BY_ZERO` как reasonCode spec подтверждена (§8.2 `:344-345`), но публикация `EVALUATION_ERROR`, `COMPUTATION_LIMIT_EXCEEDED` и внутренних имён типа `EMPTY_ANSWER` — не подтверждена. Javadoc называет поле диагностическим (`ExpressionValidationResult.java:29-32`). | Теряется различие между reason-кодами, которые spec относит к одной категории (`UNEXPECTED_TOKEN`, `MISSING_OPERAND`, `MISSING_PARENTHESIS`, `INVALID_FRACTION`, `INVALID_EXPRESSION` — §8.2 `:342-343`). Способ отображения причины ученику в spec помечен `[ОТКРЫТО]` (§11.5 `:492`). |

---

## 6. Открытые вопросы

Только то, что нельзя разрешить по доступным исходникам и спецификации:

1. **Представление `publicErrorCode`** — конкретный backend-код, категория или Core reasonCode; тип поля (String vs enum) и множество значений. Прямо `[УТОЧНИТЬ]`: `expression-backend-integration-contract.md:220,334`. Спецификация описывает логический результат, но «конкретный вид ответа API … не меняются в v1» (§8.1 `:334`).
2. **Нужен ли ученику детализированный reasonCode вообще** — §11.5 `:492`: «Способ отображения причины ученику — отдельный продуктовый вопрос `[ОТКРЫТО]`». Это продуктовое решение, аудит его не предрешает.
3. **Категория и reasonCode при превышении resource limits** (`COMPUTATION_LIMIT_EXCEEDED`) — §8.3 `:372`, §11.6 E `:502`, `expression-backend-integration-contract.md:389`. В enum значение есть, в implementation и в спецификации правил нет.
4. **Значение `EVALUATION_ERROR` в публичном контракте** — в §8.2 отсутствует; единственные смежные формулировки открыты: §9 `:399` («NON_EVALUABLE или отдельный лимит [ОТКРЫТО]») и §8.3 `:372`. Текущие точки выдачи — внутренние состояния evaluator (`[WT]math/Evaluator.java:47-52,122-126`), а не описанный в spec класс ошибок.
5. **Какой checkout считать источником фактической реализации** — `ExpressionValidatorImpl` есть только в `[WT]`; в основном checkout'е 9 из 11 кодов не выдаются вообще. Это состояние рабочего дерева, которое невозможно разрешить по самим исходникам.
6. **Требуется ли выравнивать конкретные reasonCode backend с Core** — например, `1//2` по spec даёт `INVALID_FRACTION` (§7.3 `:314`, §9 `:392`), а статический разбор `[WT]`-кода даёт `UNEXPECTED_TOKEN` (`[WT]math/Lexer.java:97-100`, `[WT]math/Parser.java:211`). Категория совпадает; вопрос о обязательности совпадения детали формулировки в доступных документах не решён.

---

## 7. Рекомендация (техническая, без продуктового выбора)

1. **Не сериализовать `ExpressionStudentErrorCode` напрямую как тип публичного поля.** Ввести явную границу преобразования и зафиксировать её отдельно от Java-enum. Technical основания: Javadoc называет поле диагностическим (`ExpressionValidationResult.java:29-32`), аналоги публикуют строковые коды из явного реестра (`ErrorResponse.java:5-16`, `ApprovalErrorCodes.java:7-42`, `ErrorCodeHttpStatusResolver.java:14-49`), spec использует иную терминологию reasonCode (§8.2 `:340-345`).
2. **Определить representation после ответа PO на вопросы §6.1–6.2**, но заложить контракт так, чтобы выбор не требовал переписывания parser/evaluator. То есть-mapping должно быть однонаправленным «внутренний код → публичное значение» и находиться на границе DTO.
3. **Независимо от выбора, предусмотреть:**
   - маскирование `publicErrorCode` в `AnswerFeedbackModePolicy` вместе с вердиктом (см. `:245-252`) — сейчас политика собирает `InputAnswerResult` в двух местах (`:58-67,75-84`) и не знает о новом поле;
   - nullable значение для `VERIFIED`/`NOT_VERIFIED` (`ExpressionValidationResult.java:61-70`, `expression-backend-integration-contract.md:212-215`);
   - не раскрывать `diagnosticInfo` (`ExpressionValidationResult.java:29-32`).
4. **Перед реализацией публичного значения детализированного типа** уточнить статус `COMPUTATION_LIMIT_EXCEEDED` и `EVALUATION_ERROR` (§6.3–6.4), иначе в API появится код без специфицированного смысла.
5. **Не принимать решение о варианте A или B в рамках аудита** — это продуктовое решение; технические ограничения и риски обоих вариантов приведены в §5.

---

## 8. Перечень изученных файлов

**Backend (основной checkout):**
- `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/ExpressionStudentErrorCode.java`
- `.../ExpressionValidationResult.java`
- `.../ExpressionValidationStatus.java`
- `.../ExpressionValidator.java`
- `.../InputContractValidator.java`
- `.../ExpressionContractErrorCode.java`
- `.../math/Lexer.java`, `.../math/Parser.java`
- `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/dto/InputAnswerResult.java`
- `backend/src/main/java/ru/ildar/schoolpoint/assessment/domain/InputEvaluationStatus.java`
- `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/service/AnswerFeedbackModePolicy.java`
- `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/service/InputQuestionAnswerService.java`, `SimpleValueQuestionAnswerService.java`
- `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/exception/ExpressionContractException.java`, `ExpressionRequestException.java`
- `backend/src/main/java/ru/ildar/schoolpoint/common/exception/ErrorResponse.java`, `GlobalExceptionHandler.java`, `ErrorCodeHttpStatusResolver.java`, `ErrorRegistry.java`
- `backend/src/main/java/ru/ildar/schoolpoint/common/api/ApiErrorResponse.java`
- `backend/src/main/java/ru/ildar/schoolpoint/approval/exception/ApprovalErrorCodes.java`
- `backend/src/test/java/ru/ildar/schoolpoint/assessment/application/validation/expression/ExpressionValidationContractTest.java`

**Backend (`[WT]` checkout):**
- `[WT]backend/.../ExpressionValidatorImpl.java`
- `[WT]backend/.../ExpressionStudentErrorCode.java`, `ExpressionValidationResult.java`, `InputContractValidator.java`, `ExpressionValidator.java`
- `[WT]backend/.../math/Lexer.java`, `Parser.java`, `Evaluator.java`, `Rational.java`, `EvaluationErrorCode.java`, `EvaluationException.java`
- `[WT]backend/.../InputEvaluationStatus.java`, `InputAnswerResult.java`

**Документы и Core-источник:**
- `docs/specifications/expression-v1.md` (§3.1, §4.2, §7.3, §8.1–8.3, §9, §11.5, §11.6 E)
- `docs/audit/expression-backend-integration-contract.md` (§2.7–2.10, §5.1–5.2, §6.4, §9, §10.1, §12)
- `docs/audit/expression-open-questions-analysis.md`
- `frontend/src/features/lesson-editor/model/math-engine/types.ts`, `parser.ts` — только для уточнения терминологии `MathErrorCode`, на которую ссылается §8.2

### Подтверждение отсутствия изменений

- `git status --porcelain=v1` основного checkout'а до и после аудита — **идентичен** (180 строк; все изменения и untracked-файлы существовали до начала работы, в том числе некоммиченный каталог `expression/validation/expression/`).
- `[WT]` checkout: до и после — одинаковы 2 записи (`M InputQuestionAnswerService.java`, `?? .../validation/expression/`).
- Файлы не редактировались, DTO/enum/спецификация/документы не изменялись, новые коды не вводились, тесты, сборка и компиляция **не запускались**.

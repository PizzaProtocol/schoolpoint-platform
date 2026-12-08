# Stage 7 — Part 4: Verification Algorithm

| Атрибут | Значение |
|---|---|
| Документ | `docs/audit/step-by-step-verification-algorithm.md` |
| Тип | Технический дизайн алгоритма пошаговой проверки |
| Статус | Проект Part 4, передан на ревью |
| Прогресс Stage 7 на входе | 3/10 (30 %) |
| Принятые артефакты | Part 1 (ACCEPTED), Part 2 (ACCEPTED), Part 3 — `docs/audit/target-architecture-mathematical-solution-verification.md` (передан на ревью) |
| Граница | Только алгоритм `Step-by-step Verification Engine`; детали Part 5–8 не проектируются |

**Легенда маркировки:**

- `[STAGE 6.4]` — закрытое продуктовое решение, приоритет над техническими предложениями.
- `[PART 1–3]` — факт или инвариант принятых артефактов Stage 7.
- `[TECH PROPOSAL]` — техническое предложение алгоритма Part 4.
- `[OPEN TECH QUESTION]` — вопрос для Part 5–8.
- `[OPEN PO QUESTION]` — вопрос, требующий решения Product Owner.

---

## 1. Цель и границы Part 4

- `[TECH PROPOSAL]` Цель Part 4 — задать детерминированный алгоритм оркестрации пошаговой проверки математического решения ученика: от подтверждённого входного контракта до передачи фактов проверки в однонаправленный Composer-слой.
- `[PART 1–3]` Алгоритм реализуется в компоненте `Step-by-step Verification Engine`, описанном в §5.5 принятого Part 3; ответственности `InputContractValidator`, `ResourceGuard`, Java Math Core, `Rule Matcher` / `Rule Registry`, `ExpressionValidatorImpl` и Composer-слоя не изменяются.
- `[TECH PROPOSAL]`Алгоритм описывает порядок обработки шагов, проверки переходов, терминального состояния, первой ошибки, вердикта и не-студенческих исходов.

**Scope In (Part 4):**

- `[TECH PROPOSAL]` Этапы проверки и их входы/выходы.
- `[TECH PROPOSAL]` Алгоритм отдельного шага и алгоритм проверки перехода.
- `[TECH PROPOSAL]` Обработка первого шага без закрытия OQ-16.
- `[TECH PROPOSAL]` Обработка `NO-OP`, `FORM_CHANGE`, Termination Rule, первой ошибки и вердиктов.
- `[TECH PROPOSAL]` Таблица из 14 граничных сценариев и псевдокод.

**Scope Out (только точки стыковки):**

- `[TECH PROPOSAL]` Структура, хранение и версионирование `Rule Registry`, каталог правил → **Part 5**.
- `[TECH PROPOSAL]` Точные REST/JSON DTO и API-контракты → **Part 6**.
- `[TECH PROPOSAL]` Схема БД, JPA-сущности, миграции, `Snapshot V1/V2`, источник и хранение SPE → **Part 7**.
- `[TECH PROPOSAL]` Числовые значения лимитов, тарифы `ResourceGuard`, sync/async модель, retry/fallback → **Part 8**.

---

## 2. Источники истины и нормативные ограничения

- `[STAGE 6.4]` Приоритет 1: решения 2.1–2.7 (вердикты, Termination Rule, `NO-OP` / `FORM_CHANGE`, не-студенческие ошибки, лимиты, OQ-16, состав результата).
- `[PART 1–3]` Приоритет 2–4: факты реализации, паритет и принятая архитектура.
- `[PART 1–3]` Спецификации: `Math Core Extension v1` закрыта; `Math System v1` рабочая; `EXPRESSION v1` — черновик и не является утверждённым стандартом.
- `[PART 1–3]` Точная арифметика Java Math Core на `BigInteger`; `float` / `double` запрещены.
- `[PART 1–3]` `%` — процентная операция: `p % q = p * q / 100`, `value% = value / 100`; не остаток от деления.
- `[PART 1–3]` Внутренние несокращённые рациональные представления допустимы; каноническая форма требуется на границе контракта.
- `[PART 1–3]` Успешное вычисление выражения не равно корректности перехода: проверка перехода не сводится к сравнению числовых значений.
- `[PART 1–3]` Однонаправленный поток: `Step-by-step Verification Engine` → `Explanation Composer` → `Verification Result Composer` → `SnapshotQuestionAttemptService`; обратных запросов нет.
- `[PART 1–3]` `ExpressionValidatorImpl` проверяет ответ относительно эталона в существующем SNAPSHOT flow и не является универсальным валидатором каждого шага.
- `[PART 1–3]` Источник, жизненный цикл и способ предоставления SPE не фиксируются в Part 3; вопрос отнесён к Part 7.
- `[PART 1–3]` Выбор sync/async модели выполнения не фиксируется в Part 3; вопрос отнесён к Part 8.
- `[TECH REQUIREMENT]` Ошибки входного контракта (`EMPTY_SEQUENCE`, `INCOMPLETE_SOLUTION`, `INVALID_CONTRACT`) — транспортные/контрактные ошибки, отдельные от результата проверки; не входят в перечень исходов проверки ( / дефект задания / инфраструктурный сбой).
- `[OPEN PO QUESTION]` Классификация превышения лимитов `maxSteps` и `maxTotalInputLength` (в том числе код `SEQUENCE_TOO_LONG`) остаётся открытой: они не автоматически относятся ни к `Contract/Transport Error`, ни к `COMPUTATION_BUDGET_EXHAUSTED`, ни к `Task Defect / Infrastructure Outcome` без решения PO (§17).

---

## 3. Терминология алгоритма

- `[TECH PROPOSAL]` **Состояние (state)** — математическое выражение, полученное после шага; внутреннее представление может быть несокращённым, на границе контракта применяется каноническая форма рационального значения.
- `[TECH PROPOSAL]` **Шаг (step)** — одна запись последовательности решения ученика; обрабатывается конвейером §5.
- `[TECH PROPOSAL]` **Представление выражения (expression / AST)** — исходная запись выражения и разобранная структура, получаемая Java Math Core (`Lexer`, `Parser`); используется для синтаксического и структурного анализа перехода, распознавания преобразования и категорий.
- `[TECH PROPOSAL]` **Вычисленное значение (canonical value)** — точное рациональное значение (`BigInteger` / `Rational`), используемое для проверки математической эквивалентности; не подменяет представление выражения.
- `[TECH PROPOSAL]` **Переход (transition)** — соотношение между представлением выражения и вычисленным значением предыдущего шага (или исходного выражения задачи для первого шага) и соответствующими данными текущего шага.
- `[TECH PROPOSAL]` **Эквивалентность значений** — совпадение математических значений, устанавливаемое Java Math Core; является необходимым, но не достаточным условием корректности перехода (требуется также допустимость преобразования, §6).
- `[STAGE 6.4]` **`NO-OP`** — точное повторение предыдущего выражения; допустимо, не ошибка, не блокирует проверку. `[OPEN PO QUESTION]` Критерий точного повторения при нормализации записи уточняется в §8 и §17.
- `[STAGE 6.4]` **`FORM_CHANGE`** — отдельная категория преобразования; не объединяется с `NO-OP`.
- `[TECH PROPOSAL]` **Терминальное состояние** — правильное конечное состояние решения, определяемое через абстрактное эталонное семантическое выражение (SPE), без привязки к конкретному хранилищу.
- `[TECH PROPOSAL]` **Первая ошибка** — наиболее ранняя позиция в обработанной последовательности, на которой один из этапов шага дал отрицательный результат; включает позицию шага и техническую категорию этапа.
- `[STAGE 6.4]` **Task Defect / Infrastructure Outcome** — `REFERENCE_MISMATCH`, `INVALID_PROBLEM_EXPRESSION`, `COMPUTATION_BUDGET_EXHAUSTED`; не является ошибкой ученика, не приводят к штрафу, возвращают `Verdict = N/A` с флагами `infrastructureFailure` / `problemDefect`. `correct=false` **не используется** для представления этих исходов (OQ-17).
- `[TECH PROPOSAL]` **Contract/Transport Error** — ошибки входного контракта (`EMPTY_SEQUENCE`, `INCOMPLETE_SOLUTION`, `INVALID_CONTRACT`); транспортные/контрактные ошибки, отдельные от результата проверки; вердикт не выставляется, HTTP 400/500/409.
- `[OPEN PO QUESTION]` Включение превышения `maxSteps` / `maxTotalInputLength` (и кода `SEQUENCE_TOO_LONG`) в `Contract/Transport Error` требует решения PO; пока статус открыт (§17).
- `[TECH PROPOSAL]` **Факты проверки** — набор данных, передаваемый в `Explanation Composer` и `Verification Result Composer` без обратных запросов.

---

## 4. Общая последовательность проверки

| Этап | Вход | Выход | Ответственность | Маркер |
|---|---|---|---|---|
| A. Подтверждение входного контракта | Последовательность шагов и контекст попытки | Подтверждённый контракт или не-студенческий исход ошибки контракта | `InputContractValidator` | `[PART 1–3]` |
| B. Проверка независимых ограничений последовательности | `maxSteps`, `maxTotalInputLength` (конфигурируемые) | Разрешение продолжить или открытый исход превышения лимита | `Step-by-step Verification Engine`; `ResourceGuard` — отдельный серверный контроль вычислительных затрат | `[STAGE 6.4]` + `[TECH PROPOSAL]` + `[OPEN PO QUESTION]` |
| C. Получение абстрактного SPE | Идентификатор задачи/эталона в нейтральном виде | Абстрактное эталонное выражение для сравнения | Источник и способ предоставления — Part 7 | `[PART 1–3]` + `[OPEN TECH QUESTION]` |
| D. Обработка шагов по порядку | Подтверждённая последовательность, SPE | Результаты шагов, первая ошибка, признак терминального состояния | `Step-by-step Verification Engine` с Java Math Core и `Rule Matcher` | `[TECH PROPOSAL]` |
| E. Определение вердикта | Результаты D, не-студенческие флаги | Итоговый вердикт, детализация оценки | `Verification Result Composer` собирает итог; движок передаёт факты | `[STAGE 6.4]` + `[PART 1–3]` |
| F. Однонаправленный вывод | Факты проверки и вердикт | Объяснение → логический результат → сервис попытки | `Explanation Composer` → `Verification Result Composer` → `SnapshotQuestionAttemptService` (student-исходы); технические исходы и дефекты задания — отдельный канал без Composer | `[PART 1–3]` + `[TECH REQUIREMENT]` |

- `[TECH PROPOSAL]` Этап C не привязывает SPE к `Snapshot V1/V2`: алгоритм работает с абстракцией, конкретный источник определяется в Part 7.
- `[STAGE 6.4]` `maxSteps` и `maxTotalInputLength` — два независимых конфигурируемых лимита; они не являются единым вычислительным бюджетом `ResourceGuard`, у которого свой серверный контроль затрат.
- `[TECH PROPOSAL]` `[OPEN PO QUESTION]` Этап B не фиксирует числовых значений лимитов; классификация превышения `maxSteps` / `maxTotalInputLength` (в том числе коды ошибок, HTTP-статусы, принадлежность к классу `Contract/Transport Error` или иному) остаётся полностью открытым вопросом PO (§17), в псевдокоде НЕ показана даже как временное предложение.
- `[TECH PROPOSAL]` При terminating на первом шаге этап D завершается немедленно (§10).

---

## 5. Алгоритм обработки отдельного шага

- `[TECH PROPOSAL]` Для каждого шага выполняются четыре последовательных подэтапа; результат шага фиксируется только после прохождения всех применимых подэтапов.

| Подэтап | Содержание | Используемый компонент | Негативный исход |
|---|---|---|---|
| 5.1 Синтаксическая допустимость | Разбор выражения шага, проверка grammar-level корректности | Java Math Core: `Lexer`, `Parser` | Техническая категория первой ошибки: синтаксическая |
| 5.2 Вычислимость | Вычисление значения выражения в точной рациональной арифметике | Java Math Core: `Evaluator`, `Rational` (`BigInteger`), `ResourceGuard` | Техническая категория первой ошибки: невычислимое выражение; при исчерпании бюджета — `COMPUTATION_BUDGET_EXHAUSTED`: `verdict=N/A`, `infrastructureFailure=true`, остановка без Composer, без баллов/XP/прогресса, `correct=false` не используется |
| 5.3 Корректность перехода | Сопоставление перехода по обоим условиям §6: эквивалентность значений и допустимость преобразования; на входе — выражения / AST и вычисленные значения | Java Math Core для значений, `Rule Matcher` + `Rule Registry` для структуры и правил | Техническая категория первой ошибки: недопустимый переход (эквивалентность и/или правило) |
| 5.4 Достижение конечного состояния | Сравнение вычисленного значения с абстрактным SPE; порядок относительно 5.3 и поведение при недопустимом переходе — `[OPEN PO QUESTION]` (§9) | Java Math Core | При совпадении — рабочее техническое предложение Termination Rule (§9–§10) |

- `[PART 1–3]` Подэтап 5.1 и 5.2 опираются на Java Math Core; `ExpressionValidatorImpl` в конвейер шага не входит.
- `[PART 1–3]` Подэтап 5.3 отделён от вычисления: успешное вычисление не подтверждает допустимость перехода.
- `[TECH PROPOSAL]` Выход шага — запись с позицией, исходным выражением и его разобранной структурой, вычисленным рациональным значением, категорией результата и признаком терминальности; подробный формат — Part 6.
- `[TECH PROPOSAL]` `[OPEN PO QUESTION]` Порядок проверки терминальности относительно проверки перехода не зафиксирован продуктом: §9 содержит рабочее предложение для обсуждения.
- `[TECH PROPOSAL]` При отрицательном результате 5.1 или 5.2 подэтапы 5.3–5.4 для этого шага не выполняются; первая ошибка фиксируется (§11).

---

## 6. Алгоритм проверки перехода между шагами

- `[TECH PROPOSAL]` Сравниваемые данные: предыдущее и текущее выражения и их разобранные структуры (AST), предыдущее и текущее вычисленные рациональные значения, абстрактный контекст задачи и набор правил из `Rule Registry`.
- `[PART 1–3]` Java Math Core вычисляет канонические значения и устанавливает математическую эквивалентность; внутренние несокращённые формы допустимы и не трактуются как расхождение.
- `[PART 1–3]` `Rule Matcher` определяет, является ли преобразование допустимым преобразованием, и его категорию, включая отдельную категорию `FORM_CHANGE`; детали каталога правил — Part 5.
- `[TECH PROPOSAL]` Результат перехода фиксируется как комбинация двух независимых исходов:
  1. математическая эквивалентность состояний (да/нет);
  2. допустимость преобразования по правилам (да/нет) и категория преобразования.
- `[TECH PROPOSAL]` Переход признаётся корректным **только при одновременном выполнении обоих условий 1 и 2**; если хотя бы одно из условий не выполнено, переход не считается корректным.
- `[PART 1–3]` `Rule Matcher` получает данные о выражениях и структуре перехода, а не только вычисленные значения: по одному значению `5` нельзя различить `2 + 3` и `10 / 2` и восстановить применённое преобразование.
- `[TECH PROPOSAL]` Для первого шага предыдущим представлением и значением считаются исходное выражение задачи, его AST и вычисленное значение; формальные детали — §7.
- `[TECH PROPOSAL]` Проверка перехода не использует `ExpressionValidatorImpl`.

---

## 7. Обработка первого шага с сохранением OQ-16

- `[STAGE 6.4]` Допустимы оба варианта первого шага: повторная запись исходного выражения задачи и непосредственное первое преобразование.
- `[STAGE 6.4]` Наблюдаемый критерий выбора не определён; вводить эвристики, флаги или авто-распознавание запрещено.
- `[TECH PROPOSAL]` Алгоритм не классифицирует, какой из двух вариантов выбран учеником, и не сохраняет признак варианта: первый шаг проходит через тот же универсальный конвейер §5 с базовым состоянием «исходное выражение задачи».
- `[TECH PROPOSAL]` Если первый шаг точно повторяет исходное выражение, он обрабатывается по правилу `NO-OP` (§8) и проверка продолжается; если он выполняет преобразование, применяется обычная проверка перехода §6.
- `[OPEN PO QUESTION]` OQ-16 остаётся открытым: наблюдаемый критерий выбора первого варианта не определён и не должен закрываться техническим решением.
- `[OPEN PO QUESTION]` Требуется ли продуктом отдельная детализация оценки для первого шага и как она должна отображаться — закрытых решений нет.

---

## 8. Обработка NO-OP и FORM_CHANGE

- `[STAGE 6.4]` `NO-OP` — точное повторение предыдущего выражения; не ошибка и не блокирует проверку.
- `[STAGE 6.4]` `FORM_CHANGE` — отдельная категория преобразования; объединение с `NO-OP` запрещено.
- `[STAGE 6.4]` Норма говорит о точном повторении предыдущего выражения; Part 4 не должен молча подменять её совпадением структуры AST.
- `[TECH PROPOSAL]` Рабочее предложение: сравнивать исходную запись выражения; совпадение нормализованной структуры AST рассматривается как отдельный вариант, а не как автоматическое подтверждение точного повторения.
- `[OPEN TECH QUESTION]` / `[OPEN PO QUESTION]` Критерий точного повторения при нормализации пробелов, скобок и формы записи не определён (§17).
- `[TECH PROPOSAL]` Текстовое сравнение для `NO-OP` **не является утверждённым правилом**; критерий остаётся открытым PO-вопросом (§17).
- `[TECH PROPOSAL]` `FORM_CHANGE` фиксируется `Rule Matcher` как самостоятельная категория преобразования при изменении формы выражения; категория не выводится автоматически из факта числового равенства.
- `[TECH PROPOSAL]` Математическое представление используется для вычисления и сравнения значений; Rule Matcher — для решения о допустимости и категории преобразования.
- `[TECH PROPOSAL]` После `NO-OP` обработка продолжается со следующего шага; `NO-OP` не создаёт первую ошибку и не меняет вердикт сам по себе.
- `[TECH PROPOSAL]` `NO-OP` и `FORM_CHANGE` передаются в факты проверки как разные категории без слитного признака.

---

## 9. Критерий достижения правильного конечного состояния

- `[STAGE 6.4]` Проверка прекращается при достижении правильного конечного состояния.
- `[TECH PROPOSAL]` Критерий: состояние текущего шага математически эквивалентно абстрактному SPE, вычисленному через Java Math Core в канонической форме на границе контракта.
- `[PART 1–3]` SPE используется абстрактно: источник, жизненный цикл, способ предоставления и расширение `Snapshot V1/V2` не фиксируются в Part 3 и относятся к Part 7.
- `[TECH PROPOSAL]` Критерий не опирается на текстовое совпадение выражений: форма выражения может отличаться при сохранении математического значения.
- `[TECH PROPOSAL]` `[OPEN PO QUESTION]` Рабочее техническое предложение, а не утверждённая продуктовая семантика: терминальное состояние проверяется после проверки перехода и только при отсутствии первой ошибки; совпадение значения со SPE на шаге с недопустимым переходом или после зафиксированной ошибки не считается терминальным.
- `[OPEN PO QUESTION]` Порядок проверки терминального состояния относительно проверки перехода и поведение при таком совпадении требуют решения PO (§17).
- `[TECH PROPOSAL]` Зависимость порядка проверки согласованности SPE и разбора исходного выражения требует уточнения при необходимости; алгоритм не фиксирует их последовательность безальтернативно.

---

## 10. Termination Rule

- `[STAGE 6.4]` Проверка немедленно прекращается при достижении правильного конечного состояния, включая достижение на 1-м шаге.
- `[STAGE 6.4]` Все последующие шаги игнорируются и не влияют на результат.
- `[TECH PROPOSAL]` `[OPEN PO QUESTION]` В рабочем предложении проверка терминальности выполняется сразу после подэтапа 5.3/5.4 текущего шага; при положительном решении цикл обработки прекращается без разбора и вычисления оставшихся шагов. Само прекращение проверки при достижении правильного конечного состояния задано Stage 6.4 и не зависит от уточнения порядка.
- `[STAGE 6.4]` Замкнутое поведение Termination Rule: немедленная остановка при достижении терминального состояния и игнорирование последующих шагов.
- `[OPEN PO QUESTION]` Порядок проверки терминальности относительно проверки перехода остаётся открытым PO-вопросом (§9, §17).
- `[TECH PROPOSAL]` Игнорируемые шаги не порождают ошибок, не включаются в детализацию оценки и не влияют на вердикт.
- `[TECH PROPOSAL]` `[OPEN PO QUESTION]` Последовательность в результате проверки содержит обработанный префикс; представление игнорируемого суффикса требует подтверждения PO.

---

## 11. Определение первой ошибки

- `[STAGE 6.4]` Результат включает позицию и категорию первой ошибки.
- `[TECH PROPOSAL]` Позиция — индекс шага, на котором зафиксирован отрицательный результат одного из подэтапов §5.
- `[TECH PROPOSAL]` Категории носят технический, привязанный к этапу характер и не вводят новых продуктовых вердиктов:
- `[TECH REQUIREMENT]` При техническом исходе (`COMPUTATION_BUDGET_EXHAUSTED`) и дефектах задания (`REFERENCE_MISMATCH`, `INVALID_PROBLEM_EXPRESSION`): `verdict=N/A`, `infrastructureFailure`/`problemDefect` флаги, код ошибки ученика и stepIndex не формируются, `correct=false` **не используется** как представление технического сбоя (OQ-17). Эти исходы не проходят через `Explanation Composer` / `Verification Result Composer` и направляются в сервис попыток через отдельный согласованный канал/результат (Part 6, Part 7) **в обход обоих Composer-компонентов**.
  - синтаксическая ошибка выражения шага (подэтап 5.1);
  - невычислимое выражение (подэтап 5.2);
  - недопустимый переход (подэтап 5.3).
- `[PART 1–3]` `[OPEN PO QUESTION]` Ошибки входного контракта и не-студенческие исходы не являются категориями ошибки ученика и отображаются отдельными признаками.
- `[TECH PROPOSAL]` После фиксации первой ошибки оценка корректности последующих шагов не продолжается; дальнейшие шаги не влияют на вердикт и детализацию.
- `[OPEN PO QUESTION]` Требуется ли продолжать разбор последующих шагов только для диагностики объяснения — не определено.
- `[OPEN PO QUESTION]` Итоговая таксономия категорий первой ошибки и её отображение требуют подтверждения PO; в Part 4 категории фиксируются на уровне этапов алгоритма.

---

## 12. Определение итогового вердикта

- `[STAGE 6.4]` Студенческие вердикты: `VERIFIED`, `PARTIAL_CORRECT`, `NOT_VERIFIED`.
- `[TECH PROPOSAL]` `[OPEN PO QUESTION]` Рабочая техническая интерпретация сопоставления, требующая подтверждения PO, включая разграничение `PARTIAL_CORRECT` и `NOT_VERIFIED`:
  - `VERIFIED` — достигнуто правильное конечное состояние и нет зафиксированной первой ошибки;
  - `PARTIAL_CORRECT` — есть хотя бы один успешно проверенный шаг до первой ошибки и терминальное состояние не достигнуто;
  - `NOT_VERIFIED` — первая ошибка зафиксирована на первом шаге либо нет ни одного успешно проверенного шага и терминальное состояние не достигнуто.
- `[TECH REQUIREMENT]` `REFERENCE_MISMATCH`, `INVALID_PROBLEM_EXPRESSION`, `COMPUTATION_BUDGET_EXHAUSTED` — не-студенческие исходы (Task Defect / Infrastructure Outcome); они не являются студенческими вердиктами и не возвращают `Verdict = N/A` в значении студенческого вердикта. `N/A` может использоваться только как внутренний маркер отсутствия вердикта.
- `[STAGE 6.4]` Termination Rule имеет приоритет над оценкой последующих шагов: шаги после терминального состояния не участвуют в определении вердикта.
- `[OPEN PO QUESTION]` Правила ниже не являются закрытыми продуктовыми решениями: комбинации исходов шагов и критерий разграничения студенческих вердиктов требуют подтверждения PO (§12, §17).
- `[TECH REQUIREMENT]` Ошибки входного контракта (`EMPTY_SEQUENCE`, `INCOMPLETE_SOLUTION`, `SEQUENCE_TOO_LONG`, `INVALID_CONTRACT`) — транспортные/контрактные ошибки, отдельные от результата проверки; они не получают `Verdict = N/A` и не входят в Composer pipeline.
- `[PART 1–3]` Student Verification Result передаются однонаправленно: движок → `Explanation Composer` → `Verification Result Composer` → `SnapshotQuestionAttemptService`.

---

## 13. Обработка не-студенческих исходов (Task Defect / Infrastructure Outcome)

| Исход | Условие возникновения по алгоритму | Вердикт | Штраф | Действие | Маркер |
|---|---|---|---|---|---|
| `REFERENCE_MISMATCH` | Абстрактный SPE противоречит исходному выражению задачи или не может быть получен как согласованный эталон | `N/A` | Не применяется | Исправление задания | `[STAGE 6.4]` + `[TECH PROPOSAL]` |
| `INVALID_PROBLEM_EXPRESSION` | Исходное выражение задачи не проходит синтаксическую проверку или невычислимо | `N/A` | Не применяется | Исправление задания | `[STAGE 6.4]` + `[TECH PROPOSAL]` |
| `COMPUTATION_BUDGET_EXHAUSTED` | Исчерпан отдельный серверный вычислительный бюджет `ResourceGuard`; превышение независимых лимитов `maxSteps` / `maxTotalInputLength` к нему не приравнивается без решения PO | `N/A` по 2.4; для лимитов — классификация открыта (PO) | Не применяется | Допускается повторная проверка | `[STAGE 6.4]` + `[TECH PROPOSAL]` + `[OPEN PO QUESTION]` |

- `[STAGE 6.4]` Ни один из перечисленных исходов не трактуется как ошибка ученика.
- `[TECH PROPOSAL]` Признаки дефекта задания (`problemDefect`) и инфраструктурного сбоя (`infrastructureFailure`) передаются в факты проверки для включения в результат по 2.7.
- `[TECH REQUIREMENT]` Не-студенческие исходы (Task Defect / Infrastructure Outcome) не проходят через `Explanation Composer` и `Verification Result Composer`; они направляются в сервис попыток через отдельный канал в обход обоих Composer-компонентов.
- `[STAGE 6.4]` `maxSteps` и `maxTotalInputLength` — независимые лимиты, не являются бюджетом `ResourceGuard`.
- `[TECH REQUIREMENT]` Ошибки входного контракта (`EMPTY_SEQUENCE`, `INCOMPLETE_SOLUTION`, `SEQUENCE_TOO_LONG`, `INVALID_CONTRACT`) — транспортные/контрактные ошибки, отдельные от результата проверки; они не получают `Verdict = N/A` и не входят в Composer pipeline.
- `[OPEN TECH QUESTION]` Точная проверка согласованности SPE и условия задачи требует детализации источника SPE в Part 7.

---

## 14. Таблица граничных сценариев

| # | Сценарий | Условие | Решение алгоритма | Вердикт / исход | Маркер |
|---|---|---|---|---|---|
| 1 | Пустая последовательность | Нет ни одного шага | Открытый сценарий: отклонение на этапе A как ошибка входного контракта; шаги не обрабатываются | Классификация не принята; решение PO открыто (F-07) | `[TECH PROPOSAL]` + `[OPEN PO QUESTION]` |
| 2 | Пустой шаг | Один из шагов не содержит выражения | Открытый сценарий: отклонение на этапе A как ошибка входного контракта | Классификация не принята; решение PO открыто (F-07) | `[TECH PROPOSAL]` + `[OPEN PO QUESTION]` |
| 3 | Синтаксическая ошибка | Шаг не разбирается Java Math Core | Первая ошибка, категория «синтаксическая», оценка последующих шагов прекращается | `NOT_VERIFIED` или `PARTIAL_CORRECT` по §12 | `[TECH PROPOSAL]` |
| 4 | Невычислимое выражение | Разбор успешен, вычисление невозможно | Первая ошибка, категория «невычислимое выражение» | `NOT_VERIFIED` или `PARTIAL_CORRECT` по §12 | `[TECH PROPOSAL]` |
| 5 | Корректное вычисление при неверном переходе | Значение получено, но не выполнено хотя бы одно из двух условий §6 (эквивалентность или правило) | Первая ошибка, категория «недопустимый переход» | `NOT_VERIFIED` или `PARTIAL_CORRECT` по §12 | `[PART 1–3]` + `[TECH PROPOSAL]` |
| 6 | `NO-OP` | Точное повторение предыдущего выражения; критерий при нормализации записи открыт | Фиксируется отдельно, не ошибка, проверка продолжается | Без изменения вердикта | `[STAGE 6.4]` + `[TECH PROPOSAL]` + `[OPEN PO QUESTION]` |
| 7 | `FORM_CHANGE` | Изменение формы при сохранении значения | Отдельная категория `Rule Matcher` | Без изменения вердикта | `[STAGE 6.4]` + `[TECH PROPOSAL]` |
| 8 | Достижение конечного состояния | Вычисленное значение эквивалентно SPE; рабочее предложение требует допустимости переходов | Termination Rule, цикл прекращается | `VERIFIED` по рабочей интерпретации §12 | `[STAGE 6.4]` + `[TECH PROPOSAL]` + `[OPEN PO QUESTION]` |
| 9 | Шаги после конечного состояния | Терминальное состояние достигнуто раньше конца последовательности | Шаги игнорируются, не разбираются и не влияют на результат | Без изменения вердикта | `[STAGE 6.4]` + `[TECH PROPOSAL]` |
| 10 | Превышение `maxSteps` | Независимый лимит Stage 6.4 превышен | Отклонение на этапе B: классификация исхода открыта (PO); НЕ зафиксировано как ошибка контракта автоматически | Классификация не принята; решение PO открыто (F-07) | `[TECH PROPOSAL]` + `[OPEN PO QUESTION]` |
| 11 | Превышение `maxTotalInputLength` | Независимый лимит Stage 6.4 превышен | Отклонение на этапе B: классификация исхода открыта (PO); НЕ зафиксировано как ошибка контракта автоматически | Классификация не принята; решение PO открыто (F-07) | `[TECH PROPOSAL]` + `[OPEN PO QUESTION]` |

- `[TECH REQUIREMENT]` Превышение независимых лимитов `maxSteps` / `maxTotalInputLength` не приравнивается к `COMPUTATION_BUDGET_EXHAUSTED` без решения PO; оно не автоматически получает `Verdict = N/A` и не входит в Composer pipeline.
- `[TECH REQUIREMENT]` Превышение `maxSteps` / `maxTotalInputLength` не автоматически классифицируется как `Contract/Transport Error` (код `SEQUENCE_TOO_LONG` и др.) без решения PO.
| 12 | `REFERENCE_MISMATCH` | SPE противоречит условию задачи | Дефект задания, проверка ученика не оценивается | `N/A` | `[STAGE 6.4]` |
| 13 | `INVALID_PROBLEM_EXPRESSION` | Исходное выражение задачи некорректно | Дефект задания, проверка ученика не оценивается | `N/A` | `[STAGE 6.4]` |
| 14 | `COMPUTATION_BUDGET_EXHAUSTED` | Исчерпан бюджет `ResourceGuard` | Не-студенческий исход, без штрафа, допускается повтор | `N/A` | `[STAGE 6.4]` |

- `[TECH PROPOSAL]` `[OPEN PO QUESTION]` Сценарии 1, 2, 10, 11 показывают временные технические предложения с пометкой открытого PO-вопроса; они не фиксируют `COMPUTATION_BUDGET_EXHAUSTED` и `N/A` как утверждённое поведение.
- `[TECH REQUIREMENT]` Ошибки входного контракта (сценарии 1, 2, 10, 11) — транспортные/контрактные ошибки, отдельные от результата проверки; они не получают `Verdict = N/A` и не входят в Composer pipeline.
- `[TECH REQUIREMENT]` Превышение независимых лимитов `maxSteps` / `maxTotalInputLength` не приравнивается к `COMPUTATION_BUDGET_EXHAUSTED` без решения PO.

---

## 15. Псевдокод общего алгоритма

> `[TECH PROPOSAL]` Псевдокод детерминирован, не содержит числовых констант лимитов и не задаёт sync/async модель. Места, требующие решения PO, помечены комментариями `[OPEN PO QUESTION]`; ниже показаны временные рабочие предложения.

```text
ALGORITHM VerifyStepByStep(inputContract, stepSequence, limits, ruleSet):

    facts := empty
    processedSteps := empty
    firstError := absent
    terminalReached := false
    nonStudent := absent    // setNonStudent фиксирует код, N/A, без штрафа и этот флаг
    verdict := absent

    contract := InputContractValidator.validate(inputContract, stepSequence)
    IF contract.isInvalid THEN
        contractError := contract.errorCode          // EMPTY_SEQUENCE, INCOMPLETE_SOLUTION, INVALID_CONTRACT
        GOTO TRANSPORT_ERROR_HANDLER                 // контрактная/транспортная ошибка: вне nonStudent-ветки и вне Composer

    // [OPEN PO QUESTION] BLOCKER-01: классификация превышения maxSteps / maxTotalInputLength
    // не решена. Псевдокод НЕ фиксирует их обработку (коды ошибок, HTTP-статусы, путь в TRANSPORT_ERROR_HANDLER
    // или отдельный канал) — решение PO обязательно. Ниже — заглушка для обсуждения, НЕ алгоритм.
    IF stepSequence.count > limits.maxSteps THEN
        // [OPEN PO QUESTION] Как обработать превышение maxSteps:
        // — как Contract/Transport Error (SEQUENCE_TOO_LONG)?
        // — как отдельный класс исхода (LIMIT_EXCEEDED) с собственным HTTP-кодом?
        // — как не-студенческий исход (Infrastructure Outcome)?
        // ВЕТКА НЕ РЕШЕНА — ждёт PO.
        [LIMIT_EXCEEDANCE_HANDLING_PENDING_PO]
    IF stepSequence.totalLength > limits.maxTotalInputLength THEN
        // [OPEN PO QUESTION] Аналогично для maxTotalInputLength.
        [LIMIT_EXCEEDANCE_HANDLING_PENDING_PO]

    reference := obtainAbstractSPE()       // источник и способ — Part 7
    IF reference.isInconsistentWithProblem() THEN
        setNonStudent(facts, REFERENCE_MISMATCH, verdict = N/A, penalty = false)
        GOTO FINALIZE
    IF reference.isInvalidProblemExpression() THEN
        setNonStudent(facts, INVALID_PROBLEM_EXPRESSION, verdict = N/A, penalty = false)
        GOTO FINALIZE

    // [OPEN TECH QUESTION] BLOCKER-03: порядок/зависимость получения SPE и разбора исходного выражения
    // не фиксируется безальтернативно (§9). Реальная последовательность уточняется при необходимости.
    // Начальное выражение задачи проходит тот же защищённый контур:
    // разбор → INVALID_PROBLEM_EXPRESSION, вычисление → ResourceGuard.
    initialParse := JavaMathCore.parse(problemInitialExpression)
    IF NOT initialParse.isValid THEN
        setNonStudent(facts, INVALID_PROBLEM_EXPRESSION, verdict = N/A, penalty = false)
        GOTO FINALIZE
    initialComputation := JavaMathCore.evaluate(initialParse.ast, ResourceGuard)
    IF initialComputation.budgetExhausted THEN
        setNonStudent(facts, COMPUTATION_BUDGET_EXHAUSTED, verdict = N/A, penalty = false)
        GOTO FINALIZE
    IF NOT initialComputation.isComputable THEN
        setNonStudent(facts, INVALID_PROBLEM_EXPRESSION, verdict = N/A, penalty = false)
        GOTO FINALIZE

    previousExpression := problemInitialExpression
    previousAST := initialParse.ast
    previousValue := initialComputation.canonicalValue

    FOR EACH step IN stepSequence DO

        // 5.1: один разбор выражения шага; AST переиспользуется в 5.2–5.3.
        // [OPEN TECH QUESTION]: допустимость переиспользования AST по контракту Java Math Core.
        parsed := JavaMathCore.parse(step.expression)
        IF NOT parsed.isValid THEN
            firstError := record(step.position, SYNTAX_ERROR)
            BREAK

        // 5.2 Вычислимость и контроль затрат
        computation := JavaMathCore.evaluate(parsed.ast, ResourceGuard)
        IF computation.budgetExhausted THEN
            setNonStudent(facts, COMPUTATION_BUDGET_EXHAUSTED,
                          verdict = N/A, penalty = false)
            GOTO FINALIZE
        IF NOT computation.isComputable THEN
            firstError := record(step.position, NON_COMPUTABLE_EXPRESSION)
            BREAK

        currentExpression := step.expression
        currentAST := parsed.ast                          // структуры для Rule Matcher
        currentValue := computation.canonicalValue        // value for equivalence

        // 5.3 Корректность перехода: ОБА условия (§6)
        equivalent := JavaMathCore.valuesEqual(previousValue, currentValue)
        transition := RuleMatcher.match(previousExpression, previousAST,
                                        currentExpression, currentAST, ruleSet)
        IF NOT equivalent OR NOT transition.isAllowed THEN
            firstError := record(step.position, INVALID_TRANSITION)
            BREAK
        // NO-OP / FORM_CHANGE фиксируются отдельно, не как ошибки
        facts.add(transition.category)

        processedSteps.add(step, currentExpression, currentAST, currentValue, transition)

        // [OPEN PO QUESTION] BLOCKER-02: порядок проверки терминальности относительно проверки перехода
        // НЕ зафиксирован в алгоритме. Два варианта для обсуждения PO:
        // А) Сначала проверка перехода (как в рабочем предложении выше), потом терминальность.
        // Б) Сначала терминальность, потом проверка перехода (возможна ситуация: SPE достигнут, но переход недопустим).
        // Псевдокод ниже показывает ВАРИАНТ А как рабочее предложение, НЕ как принятое решение.
        // [OPEN PO QUESTION]: поведение при совпадении со SPE на шаге с
        // недопустимым переходом или после зафиксированной ошибки
        IF JavaMathCore.valuesEqual(currentValue, reference)
           AND firstError IS absent THEN
            terminalReached := true
            BREAK                              // все последующие шаги игнорируются

        previousExpression := currentExpression
        previousAST := currentAST
        previousValue := currentValue

    FINALIZE:
    // Раздельные пути финализации:
    // 1. Student Verification Result — через Explanation Composer и Result Composer.
    // 2. Task Defect / Infrastructure Outcome — отдельный канал без обоих Composer.
    // 3. Contract/Transport Error — не является результатом проверки; обрабатывается до FINALIZE в TRANSPORT_ERROR_HANDLER.

    IF nonStudent IS present THEN
        // Task Defect / Infrastructure Outcome: verdict = N/A, флаги problemDefect/infrastructureFailure.
        // Обход Explanation Composer и Verification Result Composer.
        verdict := N/A
        assessment := buildNonStudentAssessment(facts)
        facts.add(processedSteps, firstError, verdict, assessment,
                  problemDefectFlags, infrastructureFailureFlags,
                  ruleSet.identifier, ruleSet.version)
        sendToTaskAttemptServiceDirect(facts)  // отдельный канал без Composer
    ELSE
        // Student Verification Result
        // [OPEN PO QUESTION]: decideVerdict требует согласованных PO-правил;
        // интерпретация §12 — рабочее предложение, не закрытая семантика
        verdict := decideVerdict(terminalReached, firstError, processedSteps)
        assessment := buildAssessment(processedSteps, firstError, verdict)

        facts.add(processedSteps, firstError, verdict, assessment,
                  problemDefectFlags, infrastructureFailureFlags,
                  ruleSet.identifier, ruleSet.version)

        explanation := ExplanationComposer.receive(facts)   // однонаправленно
        ResultComposer.receive(facts, explanation)
        ResultComposer.sendTo(SnapshotQuestionAttemptService)

    RETURN result

TRANSPORT_ERROR_HANDLER:
    // Обработка транспортных/контрактных ошибок (HTTP 400/500/409)
    RETURN transportErrorResponse
```

- `[TECH PROPOSAL]` `[OPEN PO QUESTION]` `decideVerdict` показывает точку принятия решения о вердикте по согласованным PO-правилам; рабочая интерпретация §12 не является закрытой семантикой.
- `[TECH REQUIREMENT]` При не-студенческом исходе (Task Defect / Infrastructure Outcome) возвращается `N/A` без штрафа, без прохода через `Explanation Composer` и `Verification Result Composer`.
- `[TECH REQUIREMENT]` Ошибки входного контракта не входят в FINALIZE и не проходят через Composer pipeline.
- `[OPEN TECH QUESTION]` Допустимость переиспользования AST, полученного при разборе шага, в вычислительном контуре и в `Rule Matcher` по контракту Java Math Core.
- `[PART 1–3]` `ResultComposer.sendTo(...)` завершает Student Verification Result path; движок не получает результат обратно.

---

## 16. Диаграмма алгоритма

```mermaid
flowchart TD
    A["Подтверждение входного контракта<br/>InputContractValidator"] -->|"ошибка контракта"| CE["Contract/Transport Error<br/>HTTP 400/500/409"]
    A -->|"контракт подтверждён"| B{"Лимиты maxSteps /<br/>maxTotalInputLength"}
    B -->|"превышение"| LE["Превышение лимитов:<br/>классификация открыта (PO)<br/>— Contract/Transport Error?<br/>— Отдельный класс?<br/>— Infrastructure Outcome?"]
    B -->|"норма"| C["Абстрактный SPE<br/>источник — Part 7"]
    LE --> CE
    LE --> TD
    LE --> NEW["Другой канал (PO)"]
    C -->|"дефект эталона / условия"| TD["Task Defect / Infrastructure Outcome<br/>Verdict = N/A, обход Composer"]
    C -->|"эталон доступен"| D["Обработка очередного шага"]

    D --> E{"Синтаксис<br/>Java Math Core"}
    E -->|"ошибка"| FE["Фиксация первой ошибки"]
    E -->|"корректно"| F{"Вычислимость<br/>Evaluator / Rational"}
    F -->|"бюджет исчерпан"| TD
    F -->|"невычислимо"| FE
    F -->|"вычислено"| G{"Переход корректен?<br/>эквивалентность И правило (§6)"}
    G -->|"нет"| FE
    G -->|"да"| H["Фиксация NO-OP / FORM_CHANGE<br/>как отдельных категорий"]

    H --> I{"Значение эквивалентно SPE?"}
    I -->|"да"| T["Терминальное состояние<br/>Termination Rule: STOP"]
    I -->|"нет"| J{"Есть ещё шаги?"}
    J -->|"да"| D
    J -->|"нет"| V["Определение вердикта"]

    FE --> V
    T --> V
    V --> FACTS["Факты проверки<br/>Step-by-step Verification Engine"]
    TD --> DIRECT["Отдельный канал<br/>в обход Explanation Composer<br/>и Verification Result Composer"]
    FACTS --> EXPL["Explanation Composer<br/>объяснение"]
    EXPL --> COMP["Verification Result Composer<br/>итоговый результат"]
    COMP --> SNAP["SnapshotQuestionAttemptService"]
    DIRECT --> SNAP
```

- `[PART 1–3]` Ветви вывода однонаправлены: `Explanation Composer` → `Verification Result Composer` → `SnapshotQuestionAttemptService`; циклических стрелок нет.
- `[TECH PROPOSAL]` Ветка `Терминальное состояние → STOP` отражает прекращение обработки последующих шагов, включая случай достижения на 1-м шаге; точный порядок проверки терминальности — `[OPEN PO QUESTION]` (§9).
- `[PART 1–3]` Студенческий поток вывода: `Step-by-step Verification Engine` → `Explanation Composer` → `Verification Result Composer` → `SnapshotQuestionAttemptService`.
- `[TECH PROPOSAL]` Не-студенческие исходы (Task Defect / Infrastructure Outcome) идут по отдельному каналу в обход `Explanation Composer` и `Verification Result Composer` прямо в `SnapshotQuestionAttemptService`.
- `[TECH PROPOSAL]` Контрактные/транспортные ошибки обрабатываются на уровне HTTP/transport и не входят в Composer pipeline.
- `[TECH PROPOSAL]` Превышение лимитов `maxSteps` / `maxTotalInputLength` (узел `LE`) имеет открытую классификацию (PO): может идти в `Contract/Transport Error`, в `Task Defect / Infrastructure Outcome` или в отдельный канал — псевдокод §15 не фиксирует выбор.

---

## 17. Открытые технические и продуктовые вопросы

**[OPEN TECH QUESTION] (Part 5–8):**

- `[OPEN TECH QUESTION]` **Part 5:** структура `Rule Registry`, каталог правил и способ фиксации категорий `FORM_CHANGE` без объединения с `NO-OP`.
- `[OPEN TECH QUESTION]` **Part 5:** минимальный набор данных перехода, необходимый `Rule Matcher` для выбора правила.
- `[OPEN TECH QUESTION]` **Part 6:** представление позиции и категории первой ошибки в DTO результата.
- `[OPEN TECH QUESTION]` **Part 6:** представление игнорируемых после терминального состояния шагов в результате.
- `[OPEN TECH QUESTION]` **Part 7:** источник, жизненный цикл, способ предоставления SPE и совместимость с `Snapshot V1/V2`.
- `[OPEN TECH QUESTION]` **Part 7:** проверка согласованности SPE с условием задачи для выявления `REFERENCE_MISMATCH`.
- `[OPEN TECH QUESTION]` **Part 8:** числовые значения `maxSteps` и `maxTotalInputLength`, тарифы `ResourceGuard`, retry/fallback и sync/async модель.
- `[OPEN TECH QUESTION]` **Part 8:** момент контроля вычислительного бюджета относительно подэтапов шага.
- `[OPEN TECH QUESTION]` / `[OPEN PO QUESTION]` Критерий точного повторения выражения для `NO-OP`: исходная запись или нормализованная структура AST; пробелы, скобки и форма записи.
- `[OPEN TECH QUESTION]` Состав данных о выражении / структуре, передаваемых `Rule Matcher` в проверке перехода (Part 5).
- `[OPEN TECH QUESTION]` Допустимость переиспользования одного и того же AST шага для вычисления и для `Rule Matcher` по контракту Java Math Core.
- `[OPEN TECH QUESTION]` **BLOCKER-03** Порядок/зависимость получения/проверки SPE и разбора исходного выражения задачи (§9, §15) — не фиксируется безальтернативно.
- `[OPEN PO QUESTION]` Порядок проверки терминального состояния относительно проверки перехода и поведение при совпадении значения со SPE на шаге с недопустимым переходом или после зафиксированной ошибки.

**[OPEN PO QUESTION]:**

- `[OPEN PO QUESTION]` **OQ-16:** оба варианта первого шага допустимы; наблюдаемый критерий выбора не определён; эвристики, флаги и авто-распознавание запрещены.
- `[OPEN PO QUESTION]` Точное разграничение `PARTIAL_CORRECT` и `NOT_VERIFIED` (§12) требует подтверждения PO.
- `[OPEN PO QUESTION]` **BLOCKER-01** Классификация превышения `maxSteps` / `maxTotalInputLength`: к какому классу исходов относятся (не приравниваясь автоматически ни к `COMPUTATION_BUDGET_EXHAUSTED`, ни к `Contract/Transport Error`, ни к `Task Defect / Infrastructure Outcome`) и как они обрабатываются на уровне API и алгоритма — требует решения PO.
- `[OPEN PO QUESTION]` Итоговая таксономия категорий первой ошибки и её отображение требуют подтверждения PO.
- `[OPEN PO QUESTION]` Достаточность условия «все переходы допустимы» для признания терминального состояния требует подтверждения PO.
- `[OPEN PO QUESTION]` Обработка пустой последовательности и пустого шага как ошибок входного контракта требует подтверждения PO.
- `[OPEN PO QUESTION]` Требуется ли продолжать разбор последующих шагов после первой ошибки только для диагностики объяснения.
- `[OPEN PO QUESTION]` Правила сопоставления комбинаций исходов шагов со студенческими вердиктами и критерий разграничения `PARTIAL_CORRECT` / `NOT_VERIFIED` (§12, §15).
- `[OPEN PO QUESTION]` **BLOCKER-02** Порядок проверки терминального состояния относительно проверки перехода (включая поведение при совпадении со SPE на шаге с недопустимым переходом) — требует решения PO; псевдокод §15 не фиксирует один вариант за алгоритм.

---

## 18. Матрица трассируемости требований Stage 6.4 к алгоритмическим решениям

| Требование / факт | Источник | Алгоритмическое решение Part 4 | Дальнейшая детализация |
|---|---|---|---|
| Три студенческих вердикта, `N/A` для не-студенческих исходов | `[STAGE 6.4]` 2.1 | §12 (рабочая интерпретация `[OPEN PO QUESTION]`), §13 | Part 6, PO |
| Termination Rule, включая 1-й шаг | `[STAGE 6.4]` 2.2 | §9–§10: замкнутое поведение — немедленная остановка и игнорирование последующих шагов; порядок проверки терминальности относительно перехода — `[OPEN PO QUESTION]` (**BLOCKER-02**), сценарии 8–9, псевдокод `BREAK` (вариант А как рабочее предложение) | PO |
| `NO-OP` не ошибка; `FORM_CHANGE` отдельно | `[STAGE 6.4]` 2.3 | §3, §8, сценарии 6–7; критерий точного повторения — `[OPEN PO QUESTION]` | Part 5, PO |
| Не-студенческие ошибки без штрафа | `[STAGE 6.4]` 2.4 | §13, сценарии 12–14; сценарии 10–11 — классификация открыта (**BLOCKER-01**), не является временным предложением | Part 7, Part 8, PO |
| Конфигурируемые `maxSteps`, `maxTotalInputLength` | `[STAGE 6.4]` 2.5 | §4 этап B, сценарии 10–11, псевдокод (**BLOCKER-01**: классификация исхода открыта, псевдокод не фиксирует обработку) | Part 8 |
| OQ-16 открыт, без эвристик | `[STAGE 6.4]` 2.6 | §7, `[OPEN PO QUESTION]` | PO |
| Состав результата (8 элементов) | `[STAGE 6.4]` 2.7 | §4 этап F, §11, §15 (`facts.add`) | Part 6 |
| Однонаправленный Composer-поток | `[PART 1–3]` | §4 этап F, §12, §16 | — |
| Разделение ролей валидатора, ядра и Rule Matcher | `[PART 1–3]` | §4–§6 | Part 5 |
| `ExpressionValidatorImpl` не валидатор каждого шага | `[PART 1–3]` | §5, §6 | — |
| SPE абстрактен, не привязан к Snapshot | `[PART 1–3]` | §4 этап C, §9 | Part 7 |
| Порядок/зависимость получения SPE и разбора исходного выражения | `[PART 1–3]` + `[TECH PROPOSAL]` | §9, §15: не фиксируется безальтернативно (**BLOCKER-03**), требует уточнения при необходимости | Part 7 |
| Sync/async не фиксируется | `[PART 1–3]` | §15 примечание, `[OPEN TECH QUESTION]` | Part 8 |
| Точная рациональная арифметика, `%` процентная | `[PART 1–3]` | §2, §5 подэтап 5.2, §6 | — |
| Вычисление не равно корректности перехода | `[PART 1–3]` | §5 подэтап 5.3, §6 (оба условия), §15 (AST и значение раздельно) | Part 5 |
| Представление выражения / AST и вычисленное значение | `[PART 1–3]` | §3, §5, §6, §8, §15; `Rule Matcher` получает структуру, не только значение | Part 5, Part 6 |

---

**Конец Part 4.** Документ передан на ревью; переход к Part 5 не выполняется до явного принятия Part 4.

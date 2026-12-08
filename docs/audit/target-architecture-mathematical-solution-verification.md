# Target Architecture — Пошаговая проверка математических решений учеников

**Stage 7 — Part 3: Target Architecture and Components**

| Атрибут | Значение |
|---|---|
| Документ | `docs/audit/target-architecture-mathematical-solution-verification.md` |
| Тип | Архитектурный дизайн (целевая логическая архитектура) |
| Статус | Проект архитектуры Part 3, передан на ревью |
| Прогресс Stage 7 на входе | 2/10 (20 %); Part 1 — Fact-Finding Audit и Part 2 — Math Parity Audit завершены и приняты (по вводным Stage 7) |
| Источники истины | Принятые Part 1 и Part 2 (в сводке вводных Stage 7, §3) и неизменяемые решения Stage 6.4 (вводные Stage 7, §2) |
| Область детализации | Только Part 3. Алгоритм, Rule Registry, DTO, БД и квоты оставлены для Part 4–8 |

**Легенда маркировки (обязательна для всех разделов):**

- `[FACT]` — факт из принятых Part 1 / Part 2 (в сводке вводных Stage 7).
- `[PRODUCT REQUIREMENT]` — неизменяемое решение Stage 6.4.
- `[ARCHITECTURE PROPOSAL]` — архитектурное предложение Part 3.
- `[OPEN TECH QUESTION]` — технический вопрос для Part 4–8.
- `[OPEN PO QUESTION]` — вопрос, остающийся за Product Owner.

---

## 1. Цель и границы архитектурного проектирования

- `[FACT]` Stage 7 выполняется последовательно; на входе Part 3 приняты Part 1 (фактическое состояние системы) и Part 2 (математический паритет Frontend/Java), прогресс 2/10 (20 %) — по вводным Stage 7.
- `[ARCHITECTURE PROPOSAL]` Цель Part 3 — зафиксировать целевую логическую архитектуру пошаговой проверки математических решений учеников и каталог компонентов с ответственностью, не переходя к алгоритмам и контрактам подробной реализации.
- `[ARCHITECTURE PROPOSAL]` Результат Part 3 — единая архитектурная рамка, в которой существующие компоненты SchoolPoint переиспользуются, а выявленные пробелы получают architectural slots без преждевременного выбора реализации.

**Scope In (Part 3):**

- `[ARCHITECTURE PROPOSAL]` Целевая логическая архитектура: слои, компоненты, направления зависимостей.
- `[ARCHITECTURE PROPOSAL]` Каталог ответственностей новых и адаптируемых компонентов (по 6 аспектов на компонент).
- `[ARCHITECTURE PROPOSAL]` Концептуальные взаимодействия и end-to-end потоки для всех классов вердиктов.
- `[ARCHITECTURE PROPOSAL]` Границы Frontend/Backend и точка стыковки с существующим Snapshot flow.
- `[ARCHITECTURE PROPOSAL]` Обоснование выбора направления интеграции и матрица трассируемости.

**Scope Out (не проектируется детально в Part 3):**

- `[ARCHITECTURE PROPOSAL]` Алгоритм пошаговой верификации, правила прекращения проверки и распознавание NO-OP / FORM_CHANGE → **Part 4**.
- `[ARCHITECTURE PROPOSAL]` Структура и семантика Rule Registry → **Part 5**.
- `[ARCHITECTURE PROPOSAL]` Точные JSON/REST DTO-контракты → **Part 6**.
- `[ARCHITECTURE PROPOSAL]` Схема БД, таблицы, миграции, JPA-сущности → **Part 7**.
- `[ARCHITECTURE PROPOSAL]` Числовые квоты, тарифы `ResourceGuard`, retry/fallback-политики → **Part 8**.
- `[ARCHITECTURE PROPOSAL]` Выделение отдельного микросервиса не рассматривается: эволюция монолита SchoolPoint.

---

## 2. Исходные архитектурные факты

### 2.1. Backend (существующее)

- `[FACT]` `SnapshotQuestionAttemptService` обеспечивает SNAPSHOT flow: идемпотентность, загрузку `ExerciseReference` и snapshot, проверку ответа, сохранение попытки и начисление XP (Part 1, сводка вводных §3).
- `[FACT]` `ExpressionValidatorImpl` выполняет проверку математических выражений в рамках существующего контракта проверки ответа относительно эталона, но не является пошаговым движком (Part 1).
- `[FACT]` `InputContractValidator` отвечает за валидацию входного контракта (Part 1).
- `[FACT]` Математическое ядро Java: `Lexer`, `Parser`, `Evaluator`, `Rational` (`BigInteger`) (Part 1, Part 2).
- `[FACT]` `ResourceGuard` обеспечивает серверный контроль вычислительных затрат (Part 1, Part 2).
- `[FACT]` `ExerciseSnapshotFactory` создаёт `ExerciseSnapshot` V1/V2; `StudentExerciseSnapshotService` читает snapshot и формирует student-safe DTO (Part 1).

### 2.2. Frontend (существующее)

- `[FACT]` `frontend/src/features/lesson-editor/model/math-engine/`: `rational.ts` (`bigint`), `parser.ts`, `evaluator.ts` (AST и S1 regroup), `steps.ts`, `engine.ts` (`evaluateExpression`) (Part 2).
- `[FACT]` `StudentSnapshotQuestionCard` и `useSubmitSnapshotAnswer` обеспечивают отправку ответа с идемпотентностью (Part 1).

### 2.3. Установленные пробелы (Part 1)

- `[FACT]` Отсутствуют: Backend Step-by-step Verification Engine, Backend Rule Registry, Backend Rule Matcher, Student Step-by-step UI, Frontend Step Sequence Collector, API отправки последовательности шагов, выделенное поле Semantic Problem Expression в snapshot, персистентность промежуточных шагов (Part 1).
- `[ARCHITECTURE PROPOSAL]` Сам факт отсутствия не является решением о реализации: каждый пробел ниже получает архитектурную позицию и обоснование размещения.

### 2.4. Факты математического паритета (Part 2)

- `[FACT]` Точная рациональная арифметика присутствует и в JS (`bigint`), и в Java (`BigInteger`) (Part 2).
- `[FACT]` На Frontend отсутствуют аналог `ResourceGuard`, аналог `InputContractValidator`, парсинг бинарного `%` (`p % q`) в `parser.ts` и парсинг LaTeX-дробей (Part 2).
- `[FACT]` Внутренние несокращённые дроби в памяти не считаются нарушением паритета на границе канонического контракта (Part 2).
- `[FACT]` Статус спецификаций: Math Core Extension v1 закрыта; Math System v1 — рабочая; EXPRESSION v1 — черновик и не используется как утверждённый стандарт (Part 2).
- `[ARCHITECTURE PROPOSAL]` Различия клиентского и серверного парсинга учитываются как риск расхождения, а не как основание для передачи авторитетной проверки клиенту.

---

## 3. Архитектурные требования и ограничения

### 3.1. Неизменяемые продуктовые решения Stage 6.4

- `[PRODUCT REQUIREMENT]` 2.1 Verdicts: ровно три студенческих вердикта — `VERIFIED`, `PARTIAL_CORRECT`, `NOT_VERIFIED`. `REFERENCE_MISMATCH`, `INVALID_PROBLEM_EXPRESSION` и `COMPUTATION_BUDGET_EXHAUSTED` — не-студенческие исходы (Task Defect / Infrastructure Outcome); они не являются вердиктами и не возвращают `Verdict = N/A` в значении студенческого вердикта. Ошибки входного контракта — отдельный транспортный/контрактный уровень, вне результатов проверки.
- `[PRODUCT REQUIREMENT]` 2.2 Termination Rule: проверка прекращается сразу после достижения правильного конечного состояния, включая достижение на 1-м шаге; все последующие шаги игнорируются.
- `[PRODUCT REQUIREMENT]` 2.3 NO-OP и FORM_CHANGE: точное повторение выражения — допустимый `NO-OP` (не ошибка, не блокирует проверку); `FORM_CHANGE` выделяется как отдельный вид преобразования.
- `[PRODUCT REQUIREMENT]` 2.4 Non-Student Errors: `REFERENCE_MISMATCH`, `INVALID_PROBLEM_EXPRESSION`, `COMPUTATION_BUDGET_EXHAUSTED` не трактуются как ошибки ученика и не приводят к штрафу; первые два требуют исправления задания, третий допускает повторную проверку.
- `[PRODUCT REQUIREMENT]` 2.5 Resource Limits: отдельные конфигурируемые лимиты `maxSteps` и `maxTotalInputLength` без хардкода числовых значений; не заимствовать `MAX_STEPS=64` из authoring engine.
- `[PRODUCT REQUIREMENT]` 2.6 Open Question OQ-16: оба варианта первого шага (пересказ исходного условия или непосредственное первое преобразование) допустимы; наблюдаемый критерий выбора не определён. Архитектура явным образом сохраняет неопределённость как открытый вопрос PO; эвристики, флаги и авто-распознавание для обхода OQ-16 запрещены.
- `[PRODUCT REQUIREMENT]` 2.7 Verification Result Composition: логический результат включает последовательность решения, результаты проверки отдельных шагов, позицию и категорию первой ошибки, итоговый вердикт, детализацию оценки, отображаемое объяснение, признаки дефекта задания и инфраструктурного сбоя, идентификатор и версию набора правил.

### 3.2. Системные инварианты архитектуры Part 3

- `[ARCHITECTURE PROPOSAL]` Эволюция монолита SchoolPoint без выделения отдельного микросервиса.
- `[ARCHITECTURE PROPOSAL]` Максимальное переиспользование Java Math Core (`Lexer`, `Parser`, `Evaluator`, `Rational`) без дублирования вычислений; `InputContractValidator`, `ResourceGuard` и `ExpressionValidatorImpl` переиспользуются в своих установленных ролях.
- `[ARCHITECTURE PROPOSAL]` Разделение ответственностей: парсинг/вычисление ≠ распознавание правил преобразования (Rule Matching) ≠ оркестрация и оценивание ≠ генерация объяснений.
- `[ARCHITECTURE PROPOSAL]` Backend не зависит от Frontend; авторитетная проверка выполняется только на Backend.
- `[ARCHITECTURE PROPOSAL]` Student DTO не раскрывает эталонные ответы.
- `[ARCHITECTURE PROPOSAL]` Идемпотентность и корректность начисления XP сохраняются; конкретная модель выполнения (синхронная или асинхронная) в Part 3 не фиксируется → Part 8.
- `[ARCHITECTURE PROPOSAL]` Каноническая форма рационального значения (`gcd = 1`, `d > 0`, знак в числителе) обязательна на границе контракта; внутренние несокращённыеRepresentation допустимы внутри ядра.

---

## 4. Целевая логическая архитектура

- `[ARCHITECTURE PROPOSAL]` Целевая система — четыре логических слоя внутри монолита: клиентский слой, интеграционный слой, прикладной слой оркестрации и доменный/инфраструктурный слой.
- `[ARCHITECTURE PROPOSAL]` Клиентский math-engine остаётся в клиентском слое как UX-помощник; авторитетные вычисления и вердикт находятся в прикладном слое Backend.
- `[ARCHITECTURE PROPOSAL]` Rule Registry и Rule Matcher выделены в доменный слой; сборка результата и объяснение формируются отдельными компонентами прикладного слоя.

```mermaid
flowchart TB
    subgraph FE["Frontend — клиентский слой"]
        SCQ["StudentSnapshotQuestionCard — существует, адаптация"]
        SSUI["Student Step-by-step UI — новый"]
        SCOL["Step Sequence Collector — новый"]
        USE["useSubmitSnapshotAnswer — существует, адаптация"]
        MCE["math-engine: rational.ts / parser.ts / evaluator.ts / steps.ts / engine.ts — UX-помощник"]
    end

    subgraph API["Интеграционный слой"]
        STEPAPI["Step Sequence Submission API — точка стыковки, детали Part 6"]
        SNAP["SnapshotQuestionAttemptService — существует, точка расширения"]
    end

    subgraph APP["Backend — прикладной слой"]
        SVE["Step-by-step Verification Engine — новый, детали Part 4"]
        COMP["Verification Result Composer — новый"]
        EXPL["Explanation Composer — новый"]
    end

    subgraph DOM["Backend — доменный слой"]
        RR["Rule Registry — новый, детали Part 5"]
        RM["Rule Matcher — новый, детали Part 5"]
        CORE["Java Math Core: Lexer / Parser / Evaluator / Rational"]
        ICV["InputContractValidator"]
        RG["ResourceGuard"]
        EV["ExpressionValidatorImpl — проверка ответа относительно эталона"]
    end

    subgraph INF["Backend — инфраструктурный слой"]
        SNAPSTORE["ExerciseSnapshot V1/V2: ExerciseSnapshotFactory + StudentExerciseSnapshotService; SPE — возможное расширение, решение Part 7"]
        STEPSTORE["Intermediate Step Persistence — точка стыковки, Part 7"]
    end

    SCQ --> SSUI
    SSUI --> SCOL
    SCOL --> USE
    USE --> STEPAPI
    MCE -.->|"только UX-подсказки, не авторитет"| SSUI
    STEPAPI --> SNAP
    SNAP --> SVE
    SVE --> ICV
    SVE --> CORE
    SVE --> RG
    SNAP --> EV
    SVE --> RR
    SVE --> RM
    %% Два независимых маршрута результатов
    SVE -.->|"Student Verification Result"| EXPL
    EXPL --> COMP
    COMP --> SNAP
    SVE -.->|"Task Defect / Infrastructure Outcome"| SNAP
    SNAP --> SNAPSTORE
    SVE --> STEPSTORE
```

- `[ARCHITECTURE PROPOSAL]` Направление зависимостей: клиент → интеграционный слой → прикладной слой → доменный/инфраструктурный слой; обратных зависимостей Backend от Frontend нет.
- `[TECH REQUIREMENT]` `Step-by-step Verification Engine` формирует два независимых маршрута результатов:
  1. **Student Verification Result** → `Explanation Composer` → `Verification Result Composer` → `SnapshotQuestionAttemptService`.
  2. **Task Defect / Infrastructure Outcome** → отдельный согласованный канал передачи без `Explanation Composer` и `Verification Result Composer` → `SnapshotQuestionAttemptService`.

- `[ARCHITECTURE PROPOSAL]` Направление зависимостей: клиент → интеграционный слой → прикладной слой → доменный/инфраструктурный слой; обратных зависимостей Backend от Frontend нет.

---

## 5. Каталог компонентов и их ответственности

### 5.1. Student Step-by-step UI (новый)

1. **Ответственность:** `[ARCHITECTURE PROPOSAL] — представление последовательности шагов решения ученика и отображение student-safe результата проверки.
2. **Обоснование выделения:** `[FACT]` Student Step-by-step UI отсутствует (Part 1); `[ARCHITECTURE PROPOSAL]` отдельный компонент нужен, чтобы не перегружать `StudentSnapshotQuestionCard` одношаговым контрактом.
3. **Связи с компонентами:** `[ARCHITECTURE PROPOSAL]` использует `StudentSnapshotQuestionCard`, `Step Sequence Collector`, клиентский math-engine (для UX), получает результат через `useSubmitSnapshotAnswer`.
4. **Вход/выход (концептуально):** `[ARCHITECTURE PROPOSAL]` вход — student-safe данные задания; выход — последовательность шагов и отображаемое объяснение.
5. **Переиспользуемые компоненты:** `[FACT]` `StudentSnapshotQuestionCard`, `useSubmitSnapshotAnswer`, `math-engine/` (Part 1, Part 2).
6. **Анти-ответственности:** `[ARCHITECTURE PROPOSAL]` не вычисляет вердикт, не хранит эталон, не реализует серверные лимиты, не подменяет авторитетную проверку.

### 5.2. Frontend Step Sequence Collector (новый)

1. **Ответственность:** `[ARCHITECTURE PROPOSAL]` сбор и упорядочивание шагов, введённых учеником, в последовательность для отправки.
2. **Обоснование выделения:** `[FACT]` Frontend Step Sequence Collector отсутствует (Part 1); `[ARCHITECTURE PROPOSAL]` сбор последовательности — отдельная задача от отображения и от отправки.
3. **Связи с компонентами:** `[ARCHITECTURE PROPOSAL]` получает данные от `Student Step-by-step UI`, передаёт в `useSubmitSnapshotAnswer` → `Step Sequence Submission API`.
4. **Вход/выход (концептуально):** `[ARCHITECTURE PROPOSAL]` вход — шаги UI; выход — концептуальная последовательность шагов с сохранением порядка.
5. **Переиспользуемые компоненты:** `[FACT]` `useSubmitSnapshotAnswer` с идемпотентностью (Part 1).
6. **Анти-ответственности:** `[ARCHITECTURE PROPOSAL]` не распознаёт правила, не сравнивает с эталоном, не применяет `maxSteps`/`maxTotalInputLength` как авторитетные ограничения.

### 5.3. Step Sequence Submission API (новая архитектурная точка стыковки)

1. **Ответственность:** `[ARCHITECTURE PROPOSAL]` принятие последовательности шагов в существующий SNAPSHOT flow.
2. **Обоснование выделения:** `[FACT]` API отправки последовательности шагов отсутствует (Part 1); `[ARCHITECTURE PROPOSAL]` точка входа отделена от доменной логики.
3. **Связи с компонентами:** `[ARCHITECTURE PROPOSAL]` клиент — `useSubmitSnapshotAnswer`, сервер — `SnapshotQuestionAttemptService`.
4. **Вход/выход (концептуально):** `[ARCHITECTURE PROPOSAL]` вход — последовательность шагов + идемпотентный контекст попытки; выход — результат проверки в student-safe форме.
5. **Переиспользуемые компоненты:** `[FACT]` идемпотентный механизм отправки `useSubmitSnapshotAnswer` (Part 1).
6. **Анти-ответственности:** `[ARCHITECTURE PROPOSAL]` не содержит бизнес-логики проверки, не определяет DTO-схему (Part 6), не раскрывает эталон.

### 5.4. SnapshotQuestionAttemptService (существующий, адаптируемый)

1. **Ответственность:** `[FACT]` SNAPSHOT flow: идемпотентность, загрузка `ExerciseReference` и snapshot, проверка ответа, сохранение попытки, начисление XP (Part 1).
2. **Обоснование выделения:** `[ARCHITECTURE PROPOSAL]` расширение существующего потока сохраняет идемпотентность и корректность начисления XP вместо создания параллельного механизма; модель выполнения уточняется в Part 8.
3. **Связи с компонентами:** `[ARCHITECTURE PROPOSAL]` получает запрос от `Step Sequence Submission API`, запускает `Step-by-step Verification Engine`, использует `ExerciseSnapshotFactory` / `StudentExerciseSnapshotService`, взаимодействует с хранилищем попыток.
4. **Вход/выход (концептуально):** `[ARCHITECTURE PROPOSAL]` вход — контекст попытки и ответ (одношаговый или последовательность); выход — сохранённая попытка, XP, student-safe результат.
5. **Переиспользуемые компоненты:** `[FACT]` весь существующий SNAPSHOT flow (Part 1).
6. **Анти-ответственности:** `[ARCHITECTURE PROPOSAL]` не выполняет пошаговую верификацию сам, не дублирует Rule Matching, не меняет правила начисления XP.

### 5.5. Step-by-step Verification Engine (новый)

1. **Ответственность:** `[ARCHITECTURE PROPOSAL]` оркестрация пошаговой проверки: вызов ядра, сопоставление правил, применение лимитов, прекращение проверки по правилу 2.2, формирование двух независимых маршрутов результатов.
2. **Обоснование выделения:** `[FACT]` Backend Step-by-step Verification Engine отсутствует (Part 1); `[PRODUCT REQUIREMENT]` правила 2.2–2.4 требуют единого места оркестрации.
3. **Связи с компонентами:** `[ARCHITECTURE PROPOSAL]` вызывается `SnapshotQuestionAttemptService`; использует `InputContractValidator`, Java Math Core, `ResourceGuard`, `Rule Registry`, `Rule Matcher`; передаёт факты проверки по двум маршрутам:
   - **Student Verification Result** → `Explanation Composer` → `Verification Result Composer`;
   - **Task Defect / Infrastructure Outcome** → отдельный согласованный канал обработки без `Explanation Composer` и `Verification Result Composer`.
   `ExpressionValidatorImpl` не участвует в основном пути шагов.
4. **Вход/выход (концептуально):** `[ARCHITECTURE PROPOSAL]` вход — подтверждённый входной контракт, последовательность шагов, эталонное семантическое выражение, источник и способ предоставления которого определяются в Part 7, конфигурируемые лимиты; выход — результаты шагов, позиция/категория первой ошибки, признаки не-студенческих исходов.
5. **Переиспользуемые компоненты:** `[FACT]` `Lexer`, `Parser`, `Evaluator`, `Rational`, `InputContractValidator`, `ResourceGuard` (Part 1, Part 2).
6. **Анти-ответственности:** `[ARCHITECTURE PROPOSAL]` не реализует Rule Registry (Part 5), не описан алгоритмом в Part 3 (Part 4), не формирует DTO (Part 6), не назначает квоты (Part 8), не принимает продуктовых решений по OQ-16.

### 5.6. Rule Registry (новая архитектурная точка стыковки)

1. **Ответственность:** `[ARCHITECTURE PROPOSAL]` хранение набора правил преобразований с идентификатором и версией.
2. **Обоснование выделения:** `[FACT]` Backend Rule Registry отсутствует (Part 1); `[PRODUCT REQUIREMENT]` 2.7 требует идентификатор и версию набора правил в результате.
3. **Связи с компонентами:** `[ARCHITECTURE PROPOSAL]` потребитель — `Step-by-step Verification Engine`; источник для `Rule Matcher`.
4. **Вход/выход (концептуально):** `[ARCHITECTURE PROPOSAL]` вход — конфигурация правил (структура — Part 5); выход — активный набор правил с версией.
5. **Переиспользуемые компоненты:** `[ARCHITECTURE PROPOSAL]` не предполагается; структуру и семантику определяет Part 5.
6. **Анти-ответственности:** `[ARCHITECTURE PROPOSAL]` не выполняет сопоставление, не содержит алгоритм верификации, не заменяет спецификации Math Core Extension v1 / Math System v1.

### 5.7. Rule Matcher (новая архитектурная точка стыковки)

1. **Ответственность:** `[ARCHITECTURE PROPOSAL]` распознавание вида преобразования между соседними шагами на основе правил из `Rule Registry`.
2. **Обоснование выделения:** `[FACT]` Backend Rule Matcher отсутствует (Part 1); `[ARCHITECTURE PROPOSAL]` раз Separation: парсинг/вычисление ≠ распознавание правил.
3. **Связи с компонентами:** `[ARCHITECTURE PROPOSAL]` вызывается `Step-by-step Verification Engine`, использует `Rule Registry` и канонические значения из Java Math Core.
4. **Вход/выход (концептуально):** `[ARCHITECTURE PROPOSAL]` вход — пары вычисленных состояний шагов; выход — категория преобразования, включая `NO-OP` и `FORM_CHANGE` как отдельные виды.
5. **Переиспользуемые компоненты:** `[FACT]` `Rational` и `Evaluator` для получения сопоставимых значений (Part 1, Part 2).
6. **Анти-ответственности:** `[ARCHITECTURE PROPOSAL]` не computes вердикт, не применяет termination rule, не вводит эвристики для OQ-16.

### 5.8. Verification Result Composer (новый)

1. **Ответственность:** `[ARCHITECTURE PROPOSAL]` сборка логического результата проверки из восьми обязательных элементов по правилу 2.7.
2. **Обоснование выделения:** `[PRODUCT REQUIREMENT]` 2.7 задаёт состав результата; `[ARCHITECTURE PROPOSAL]` сборка отделена от оркестрации и от генерации объяснения.
3. **Связи с компонентами:** `[ARCHITECTURE PROPOSAL]` получает результаты/факты проверки от `Step-by-step Verification Engine` и сформированное объяснение от `Explanation Composer`, передаёт student-safe представление `SnapshotQuestionAttemptService`.
4. **Вход/выход (концептуально):** `[ARCHITECTURE PROPOSAL]` вход — последовательность, результаты шагов, первая ошибка, вердикт, детализация, флаги, идентификатор/версия правил и сформированное объяснение; выход — логический результат проверки.
5. **Переиспользуемые компоненты:** `[FACT]` student-safe механизм `StudentExerciseSnapshotService` как образец ограничения раскрытия данных (Part 1).
6. **Анти-ответственности:** `[ARCHITECTURE PROPOSAL]` не изменяет вердикт, не инициирует генерацию объяснения (поток однонаправленный), не раскрывает эталон в student DTO, не определяет DTO-схему (Part 6).

### 5.9. Explanation Composer (новый)

1. **Ответственность:** `[ARCHITECTURE PROPOSAL]` формирование отображаемого объяснения по независимым фактам проверки, полученным от `Step-by-step Verification Engine`.
2. **Обоснование выделения:** `[ARCHITECTURE PROPOSAL]` генерация объяснений явно отделена от оценивания в принципах Part 3.
3. **Связи с компонентами:** `[ARCHITECTURE PROPOSAL]` получает независимые факты проверки непосредственно от `Step-by-step Verification Engine`; сформированное объяснение передаёт `Verification Result Composer` однонаправленно, без обратных запросов.
4. **Вход/выход (концептуально):** `[ARCHITECTURE PROPOSAL]` вход — факты проверки от `Step-by-step Verification Engine`: категории преобразований, позиция первой ошибки, вердикт; выход — отображаемое объяснение для `Verification Result Composer`.
5. **Переиспользуемые компоненты:** `[FACT]` клиентский `steps.ts` как источник визуальных обозначений преобразований, без передачи ему авторитетной роли (Part 2).
6. **Анти-ответственности:** `[ARCHITECTURE PROPOSAL]` не меняет оценку, не запрашивает данные у `Verification Result Composer`, не содержит эталон, не зависит от Frontend.

### 5.10. Intermediate Step Persistence (новая архитектурная точка стыковки)

1. **Ответственность:** `[ARCHITECTURE PROPOSAL]` хранение промежуточных шагов и результатов их проверки в рамках попытки.
2. **Обоснование выделения:** `[FACT]` персистентность промежуточных шагов отсутствует (Part 1); `[PRODUCT REQUIREMENT]` 2.7 требует последовательность решения и результаты шагов в результате.
3. **Связи с компонентами:** `[ARCHITECTURE PROPOSAL]` используется `Step-by-step Verification Engine`, читается при формировании результата через `SnapshotQuestionAttemptService`.
4. **Вход/выход (концептуально):** `[ARCHITECTURE PROPOSAL]` вход — шаги и результаты их проверки; выход — сохранённая последовательность для результата.
5. **Переиспользуемые компоненты:** `[FACT]` существующая инфраструктура сохранения попыток `SnapshotQuestionAttemptService` (Part 1).
6. **Анти-ответственности:** `[ARCHITECTURE PROPOSAL]` не определяет схему БД и JPA-сущности (Part 7), не меняет идемпотентность.

### 5.11. Semantic Problem Expression (SPE) — архитектурная потребность / вариант расширения

1. **Ответственность:** `[ARCHITECTURE PROPOSAL]` архитектурная потребность в эталонном семантическом выражении задания для серверной проверки; рассматривается как вариант расширения snapshot, не зафиксированный как обязательный.
2. **Обоснование выделения:** `[FACT]` выделенное поле Semantic Problem Expression в snapshot отсутствует (Part 1); `[ARCHITECTURE PROPOSAL]` потребность в эталонном выражении должна быть обеспечена, но источник данных, жизненный цикл и совместимость V1/V2 определяются в Part 7; `[OPEN TECH QUESTION]`.
3. **Связи с компонентами:** `[ARCHITECTURE PROPOSAL]` потребитель — `Step-by-step Verification Engine`; возможная точка расширения — `ExerciseSnapshot` V1/V2 через `ExerciseSnapshotFactory`; конкретный способ не фиксируется в Part 3 (Part 7).
4. **Вход/выход (концептуально):** `[ARCHITECTURE PROPOSAL]` вход — авторские данные задания; выход — эталонное выражение для серверной проверки (не раскрывается в student DTO); место хранения — Part 7.
5. **Переиспользуемые компоненты:** `[FACT]` `ExerciseSnapshotFactory`, `StudentExerciseSnapshotService`, `ExerciseSnapshot` V1/V2 (Part 1); `[ARCHITECTURE PROPOSAL]` как возможная точка расширения.
6. **Анти-ответственности:** `[ARCHITECTURE PROPOSAL]` не зафиксирован как обязательное расширение snapshot в Part 3, не попадает в student-safe ответ, не подменяет проверку ответа относительно эталона, не определяет, является ли первый шаг пересказом условия или первым преобразованием: `OQ-16` остаётся открытым вопросом PO без эвристик.

### 5.12. Java Math Core: Lexer / Parser / Evaluator / Rational (существующий, переиспользуемый)

1. **Ответственность:** `[FACT]` лексический и синтаксический разбор, вычисление, точная рациональная арифметика на `BigInteger` (Part 1, Part 2).
2. **Обоснование выделения:** `[ARCHITECTURE PROPOSAL]` переиспользование исключает дублирование вычислений и обеспечивает авторитетность серверной проверки.
3. **Связи с компонентами:** `[ARCHITECTURE PROPOSAL]` вызывается `Step-by-step Verification Engine` как основной путь разбора и вычисления промежуточных выражений и переходов.
4. **Вход/выход (концептуально):** `[ARCHITECTURE PROPOSAL]` вход — выражение шага; выход — вычисленное рациональное значение в канонической форме на границе контракта.
5. **Переиспользуемые компоненты:** `[FACT]` весь существующий Java Math Core (Part 1, Part 2).
6. **Анти-ответственности:** `[ARCHITECTURE PROPOSAL]` не распознаёт правила преобразований, не формирует вердикт и объяснение.

### 5.13. InputContractValidator (существующий, адаптируемый)

1. **Ответственность:** `[FACT]` валидация входного контракта (Part 1).
2. **Обоснование выделения:** `[PRODUCT REQUIREMENT]` 2.1 и 2.4 требуют отделять ошибки входного контракта от ошибок ученика; `[FACT]` на Frontend аналога нет (Part 2).
3. **Связи с компонентами:** `[ARCHITECTURE PROPOSAL]` вызывается `Step-by-step Verification Engine` до вычислений.
4. **Вход/выход (концептуально):** `[ARCHITECTURE PROPOSAL]` вход — отправленная последовательность и контекст; выход — подтверждённый контракт или не-студенческий исход.
5. **Переиспользуемые компоненты:** `[FACT]` существующий `InputContractValidator` (Part 1).
6. **Анти-ответственности:** `[ARCHITECTURE PROPOSAL]` не проверяет математическую корректность шагов, не назначает штрафы.

### 5.14. ResourceGuard (существующий, переиспользуемый)

1. **Ответственность:** `[FACT]` серверный контроль вычислительных затрат (Part 1, Part 2).
2. **Обоснование выделения:** `[PRODUCT REQUIREMENT]` 2.4 и 2.5 требуют отдельного контроля бюджета и конфигурируемых лимитов без хардкода.
3. **Связи с компонентами:** `[ARCHITECTURE PROPOSAL]` используется `Step-by-step Verification Engine`.
4. **Вход/выход (концептуально):** `[ARCHITECTURE PROPOSAL]` вход — вычислительная работа ядра; выход — признак `COMPUTATION_BUDGET_EXHAUSTED` при превышении.
5. **Переиспользуемые компоненты:** `[FACT]` существующий `ResourceGuard` (Part 1, Part 2).
6. **Анти-ответственности:** `[ARCHITECTURE PROPOSAL]` не задаёт числовые квоты в Part 3 (Part 8), не трактует превышение как ошибку ученика.

### 5.15. ExpressionValidatorImpl (существующий, переиспользуемый в установленной роли)

1. **Ответственность:** `[FACT]` валидация ответа относительно эталона в рамках существующего SNAPSHOT flow; не является универсальным валидатором выражений внутри каждого шага (Part 1).
2. **Обоснование выделения:** `[ARCHITECTURE PROPOSAL]` переиспользование существующей проверки ответа относительно эталона без создания нового валидатора; синтаксическая допустимость/вычислимость выражений и математическая корректность переходов между шагами относятся к Java Math Core и выделенным компонентам проверки шагов/переходов.
3. **Связи с компонентами:** `[ARCHITECTURE PROPOSAL]` используется в точке проверки ответа относительно эталона `SnapshotQuestionAttemptService`; основной путь шагов проходит через `Step-by-step Verification Engine` → Java Math Core / `Rule Matcher`.
4. **Вход/выход (концептуально):** `[ARCHITECTURE PROPOSAL]` вход — ответ и эталон в существующем контракте проверки ответа; выход — результат валидации ответа относительно эталона.
5. **Переиспользуемые компоненты:** `[FACT]` `ExpressionValidatorImpl` как часть существующего SNAPSHOT flow; Java Math Core как основа вычислимой проверки (Part 1).
6. **Анти-ответственности:** `[ARCHITECTURE PROPOSAL]` не проверяет каждый промежуточный шаг, не подменяет `Lexer` / `Parser` / `Evaluator` / `Rational`, не распознаёт переходы между шагами, не формирует вердикт пошаговой проверки.

### 5.16. ExerciseSnapshotFactory / StudentExerciseSnapshotService (существующие, адаптируемые)

1. **Ответственность:** `[FACT]` создание `ExerciseSnapshot` V1/V2 и чтение snapshot с формированием student-safe DTO (Part 1).
2. **Обоснование выделения:** `[ARCHITECTURE PROPOSAL]` переиспользование существующих компонентов создания и чтения `ExerciseSnapshot` V1/V2 вместо нового хранилища задания; возможное расширение snapshot для хранения SPE упоминается только как вариант, решение принимается в Part 7.
3. **Связи с компонентами:** `[ARCHITECTURE PROPOSAL]` используются `SnapshotQuestionAttemptService`; взаимодействие со `Step-by-step Verification Engine` по предоставлению эталонного выражения, включая возможное расширение snapshot для SPE, определяется в Part 7.
4. **Вход/выход (концептуально):** `[ARCHITECTURE PROPOSAL]` вход — авторские данные задания; выход — `ExerciseSnapshot` V1/V2 и student-safe представление; источник и способ предоставления эталонного выражения — Part 7.
5. **Переиспользуемые компоненты:** `[FACT]` оба существующих сервиса (Part 1).
6. **Анти-ответственности:** `[ARCHITECTURE PROPOSAL]` не раскрывают эталон в student DTO, не определяют схему БД в Part 3.

### 5.17. StudentSnapshotQuestionCard / useSubmitSnapshotAnswer (существующие, адаптируемые)

1. **Ответственность:** `[FACT]` отображение задания и отправка ответа с идемпотентностью (Part 1).
2. **Обоснование выделения:** `[ARCHITECTURE PROPOSAL]` сохранение обратной совместимости с одношаговыми ответами.
3. **Связи с компонентами:** `[ARCHITECTURE PROPOSAL]` связаны с `Student Step-by-step UI`, `Step Sequence Collector`, `Step Sequence Submission API`.
4. **Вход/выход (концептуально):** `[ARCHITECTURE PROPOSAL]` вход — student-safe задание и ответ; выход — идемпотентный запрос отправки.
5. **Переиспользуемые компоненты:** `[FACT]` существующие компоненты (Part 1).
6. **Анти-ответственности:** `[ARCHITECTURE PROPOSAL]` не выполняют авторитетную проверку, не содержат серверные лимиты.

### 5.18. Клиентский math-engine: rational.ts / parser.ts / evaluator.ts / steps.ts / engine.ts (существующий, переиспользуемый как UX)

1. **Ответственность:** `[FACT]` клиентские AST, точная арифметика на `bigint`, пошаговые представления и `evaluateExpression` (Part 2).
2. **Обоснование выделения:** `[FACT]`_frontEnd disparities (отсутствие `ResourceGuard`, `InputContractValidator`, парсинга бинарного `%`, LaTeX-дробей) не позволяют считать его авторитетным (Part 2); `[ARCHITECTURE PROPOSAL]` роль — UX-помощник.
3. **Связи с компонентами:** `[ARCHITECTURE PROPOSAL]` используется `Student Step-by-step UI` и `Explanation Composer` только как источник обозначений.
4. **Вход/выход (концептуально):** `[ARCHITECTURE PROPOSAL]` вход — выражение, введённое учеником; выход — подсказки и визуальные шаги.
5. **Переиспользуемые компоненты:** `[FACT]` файлы `frontend/src/features/lesson-editor/model/math-engine/` (Part 2).
6. **Анти-ответственности:** `[ARCHITECTURE PROPOSAL]` не определяет вердикт, не сравнивает с эталоном, не является источником канонического контракта, не заменяет серверный `ResourceGuard`.

---

## 6. Взаимодействие компонентов

### 6.1. Концептуальные интерфейсы

| Интерфейс (концептуально) | Сторона-поставщик | Сторона-потребитель | Маркер |
|---|---|---|---|
| Последовательность шагов (упорядоченная) | `Step Sequence Collector` | `Step Sequence Submission API` | `[ARCHITECTURE PROPOSAL]` |
| Контекст идемпотентной попытки | `useSubmitSnapshotAnswer` | `SnapshotQuestionAttemptService` | `[FACT]` + `[ARCHITECTURE PROPOSAL]` |
| Подтверждённый входной контракт | `InputContractValidator` | `Step-by-step Verification Engine` | `[ARCHITECTURE PROPOSAL]` |
| Эталонное семантическое выражение (SPE, вариант) | источник и способ предоставления уточняются в Part 7 | `Step-by-step Verification Engine` | `[ARCHITECTURE PROPOSAL]` + `[OPEN TECH QUESTION]` |
| Категория преобразования шага | `Rule Matcher` | `Step-by-step Verification Engine` | `[ARCHITECTURE PROPOSAL]` |
| Результат проверки шага | Java Math Core + `Rule Matcher` | `Step-by-step Verification Engine` | `[ARCHITECTURE PROPOSAL]` |
| Логический результат проверки (Student Verification Result) | `Verification Result Composer` | `SnapshotQuestionAttemptService` | `[ARCHITECTURE PROPOSAL]` |
| Task Defect / Infrastructure Outcome | `Step-by-step Verification Engine` | `SnapshotQuestionAttemptService` | `[TECH REQUIREMENT]` |
| Contract / Transport Error | `InputContractValidator` / Transport Layer | `SnapshotQuestionAttemptService` / HTTP | `[TECH REQUIREMENT]` |
| Независимые факты проверки | `Step-by-step Verification Engine` | `Explanation Composer` | `[ARCHITECTURE PROPOSAL]` |
| Сформированное объяснение | `Explanation Composer` | `Verification Result Composer` → UI | `[ARCHITECTURE PROPOSAL]` |
| Student-safe представление | `StudentExerciseSnapshotService` | `Student Step-by-step UI` | `[FACT]` + `[ARCHITECTURE PROPOSAL]` |

### 6.2. Контракты взаимодействия

- `[ARCHITECTURE PROPOSAL]` Точные DTO не определяются в Part 3; фиксируются только концептуальные границы и состав логического результата → Part 6.
- `[ARCHITECTURE PROPOSAL]` Значения, comparable между шагами, получаются через Java Math Core; внутренние несокращённые дроби допустимы, каноническая форма обязательна на границе контракта.
- `[ARCHITECTURE PROPOSAL]` `Verdict = N/A` — внутренний маркер отсутствия студенческого вердикта для Task Defect / Infrastructure Outcome; он не является четвёртым студенческим вердиктом и не обязательно проецируется в публичное API/DTO.
- `[ARCHITECTURE PROPOSAL]` Ошибки входного контракта — отдельный транспортный/контрактный уровень вне результатов проверки; они не получают `Verdict = N/A` и не входят в Composer pipeline.
- `[ARCHITECTURE PROPOSAL]` OQ-16 не кодируется в интерфейсах: оба варианта первого шага остаются допустимими без наблюдаемого критерия выбора → `[OPEN PO QUESTION]`.

### 6.3. Направление зависимостей

- `[ARCHITECTURE PROPOSAL]` Frontend → Integration → Application → Domain/Infrastructure; Backend не импортирует и не вызывает клиентский math-engine.
- `[ARCHITECTURE PROPOSAL]` `Step-by-step Verification Engine` не зависит от UI и от DTO-представления.
- `[ARCHITECTURE PROPOSAL]` Два независимых маршрута результатов:
  1. **Student Verification Result**: `Step-by-step Verification Engine` → `Explanation Composer` → `Verification Result Composer` → `SnapshotQuestionAttemptService`.
  2. **Task Defect / Infrastructure Outcome**: `Step-by-step Verification Engine` → отдельный согласованный канал без `Explanation Composer` и `Verification Result Composer` → `SnapshotQuestionAttemptService`.
- `[ARCHITECTURE PROPOSAL]` Ошибки входного контракта — транспортный/контрактный уровень, не входящий в результаты проверки.
- `[ARCHITECTURE PROPOSAL]` `Explanation Composer` не запрашивает данные у Composer-компонентов, а `Verification Result Composer` не инициирует генерацию объяснения.

---

## 7. Основные потоки данных

### 7.1. Успешное решение (`VERIFIED`)

- `[PRODUCT REQUIREMENT]` 2.2: проверка прекращается сразу после достижения правильного конечного состояния; последующие шаги игнорируются.
- `[ARCHITECTURE PROPOSAL]` Поток: сбор последовательности → идемпотентная отправка → загрузка snapshot → валидация контракта → пошаговая верификация → сборка результата → сохранение попытки и XP → student-safe ответ.

### 7.2. Частичное решение (`PARTIAL_CORRECT`)

- `[PRODUCT REQUIREMENT]` 2.1: `PARTIAL_CORRECT` — один из трёх студенческих вердиктов.
- `[ARCHITECTURE PROPOSAL]` Поток отличается только составом детализации оценки: фиксируются шаги, достигшие корректного состояния, и позиция/категория первой ошибки;termination rule применяется, если конечное состояние достигнуто.

### 7.3. Ошибка ученика (`NOT_VERIFIED`)

- `[PRODUCT REQUIREMENT]` 2.1: `NOT_VERIFIED` — студенческий вердикт.
- `[PRODUCT REQUIREMENT]` 2.7: результат содержит позицию и категорию первой ошибки.
- `[ARCHITECTURE PROPOSAL]` `[PRODUCT REQUIREMENT]` 2.3: точное повторение выражения — `NO-OP`, не ошибка и не блокирует проверку; `FORM_CHANGE` фиксируется отдельным видом преобразования. Алгоритм распознавания — Part 4.

### 7.4. Не-студенческие исходы: Task Defect / Infrastructure Outcome

- `[PRODUCT REQUIREMENT]` 2.1: ровно три студенческих вердикта — `VERIFIED`, `PARTIAL_CORRECT`, `NOT_VERIFIED`.
- `[PRODUCT REQUIREMENT]` 2.4: `REFERENCE_MISMATCH` и `INVALID_PROBLEM_EXPRESSION` — дефекты задания, требуют исправления задания; `COMPUTATION_BUDGET_EXHAUSTED` — инфраструктурный исход, допускает повторную проверку; ни один из исходов не приводит к штрафу, не начисляет и не списывает баллы/XP/прогресс, не кодируется как `correct = false`.
- `[ARCHITECTURE PROPOSAL]` Дефекты задания (`REFERENCE_MISMATCH`, `INVALID_PROBLEM_EXPRESSION`) и инфраструктурные исходы (`COMPUTATION_BUDGET_EXHAUSTED`) не проходят через `Explanation Composer` и `Verification Result Composer`; формируются до Composer-слоя и направляются в сервис попыток через отдельный согласованный канал/результат (Part 6, Part 7).
- `[ARCHITECTURE PROPOSAL]` Ошибки входного контракта — отдельный транспортный/контрактный уровень вне результатов проверки; они не получают `Verdict = N/A` и не входят в Composer pipeline.

### 7.5. Достижение ответа на 1-м шаге

- `[PRODUCT REQUIREMENT]` 2.2: достижение правильного конечного состояния на 1-м шаге прекращает проверку; все последующие шаги игнорируются.
- `[ARCHITECTURE PROPOSAL]` Архитектура не требует от UI скрывать последующие шаги как ошибку; обработка игнорирования — ответственность движка (Part 4).

### 7.6. Sequence-диаграмма

```mermaid
sequenceDiagram
    participant UI as Student Step-by-step UI
    participant COL as Step Sequence Collector
    participant USE as useSubmitSnapshotAnswer
    participant API as Step Sequence Submission API
    participant SNAP as SnapshotQuestionAttemptService
    participant ENG as Step-by-step Verification Engine
    participant ICV as InputContractValidator
    participant CORE as Java Math Core
    participant RULE as Rule Registry / Rule Matcher
    participant COMP as Verification Result Composer
    participant EXPL as Explanation Composer
    participant STORE as Snapshot / Step Storage

    UI->>COL: последовательность шагов
    COL->>USE: упорядоченные шаги
    USE->>API: отправка с идемпотентностью
    API->>SNAP: запрос проверки в рамках попытки
    SNAP->>STORE: загрузка ExerciseReference и ExerciseSnapshot
    SNAP->>ENG: запуск пошаговой проверки
    ENG->>ICV: валидация входного контракта
    alt контракт невалиден
        ICV-->>ENG: ошибка контракта (transport error)
        ENG-->>SNAP: Contract/Transport Error
        SNAP-->>UI: HTTP 400/500/409
    else контракт валиден
        loop пока не достигнуто конечное состояние
            ENG->>CORE: разбор и вычисление шага
            CORE-->>ENG: каноническое значение
            ENG->>RULE: сопоставление преобразования
            RULE-->>ENG: категория шага
        end
        alt Student Verification Result
            ENG->>EXPL: независимые факты проверки
            EXPL->>COMP: отображаемое объяснение
            ENG->>COMP: шаги, первая ошибка, флаги, версия правил
            COMP->>SNAP: готовый логический результат проверки
            SNAP->>STORE: сохранение попытки и XP идемпотентно
        else Task Defect / Infrastructure Outcome
            ENG-->>SNAP: Task Defect / Infrastructure Outcome<br/>Verdict = N/A (нет ученического вердикта); без Explanation Composer и Verification Result Composer
            SNAP->>STORE: фиксация технического исхода<br/>без начисления/списания баллов и XP, без изменения прогресса ученика
        end
        SNAP-->>UI: student-safe результат
    end
```

---

## 8. Границы Frontend / Backend

- `[FACT]` На Frontend отсутствуют аналог `ResourceGuard`, аналог `InputContractValidator`, парсинг бинарного `%` и LaTeX-дробей (Part 2).
- `[FACT]` Точная рациональная арифметика есть на обеих сторонах (`bigint` / `BigInteger`), но внутренние несокращённыеRepresentation не являются нарушением паритета на границе канонического контракта (Part 2).
- `[ARCHITECTURE PROPOSAL]` Авторитетная проверка, verдикт и детализация оценки выполняются только на Backend.
- `[ARCHITECTURE PROPOSAL]` Клиентский math-engine используется как UX-помощник: подсказки, визуальные шаги, обозначения преобразований; его результаты не принимаются как доказательство корректности.
- `[ARCHITECTURE PROPOSAL]` Защита от расхождений из Part 2: сервер independently пересчитывает значения через Java Math Core, не доверяет клиентскому парсингу `%` и LaTeX-дробей, применяет `InputContractValidator` и `ResourceGuard` только на сервере.
- `[ARCHITECTURE PROPOSAL]` Student DTO формируется по образцу `StudentExerciseSnapshotService` и не содержит эталонное выражение.
- `[ARCHITECTURE PROPOSAL]` Backend не зависит от Frontend на уровне компонентов и контрактов.

---

## 9. Интеграция с существующим Snapshot flow

- `[FACT]` `SnapshotQuestionAttemptService` уже обеспечивает идемпотентность, загрузку `ExerciseReference` и snapshot, проверку ответа, сохранение попытки и XP (Part 1).
- `[ARCHITECTURE PROPOSAL]` Точка расширения — внутри существующего потока попытки: multi-step запрос проходит те же проверки идемпотентности, что и одношаговый.
- `[FACT]` `ExerciseSnapshot` V1/V2 создаётся `ExerciseSnapshotFactory`, student-safe чтение выполняет `StudentExerciseSnapshotService` (Part 1).
- `[ARCHITECTURE PROPOSAL]` Semantic Problem Expression рассматривается как архитектурная потребность / вариант расширения snapshot, а не как окончательно выбранное расширение; источник данных, жизненный цикл и совместимость V1/V2 — Part 7. Наличие SPE само по себе не определяет, является ли первый шаг пересказом условия или первым преобразованием: `OQ-16` остаётся открытым вопросом PO.
- `[ARCHITECTURE PROPOSAL]` Промежуточные шаги сохраняются в рамках попытки; конкретное хранилище — Part 7.
- `[ARCHITECTURE PROPOSAL]` Обратная совместимость: одношаговые ответы продолжают обрабатываться существующим путём; пошаговый путь — дополнение, а не замена.
- `[ARCHITECTURE PROPOSAL]` Идемпотентность и начисление XP должны сохраняться при любой модели выполнения; выбор синхронной или асинхронной модели — Part 8.
- `[TECH REQUIREMENT]` Технические исходы (`COMPUTATION_BUDGET_EXHAUSTED`) и дефекты задания (`REFERENCE_MISMATCH`, `INVALID_PROBLEM_EXPRESSION`) не проходят через `Explanation Composer` / `Verification Result Composer`; формируются до Composer-слоя и направляются в сервис попыток через отдельный согласованный канал/результат (Part 6, Part 7).

---

## 10. Переиспользование существующего математического ядра

| Компонент (факт) | Роль в целевом пайплайне | Маркер | Граница детализации |
|---|---|---|---|
| `ExpressionValidatorImpl` | Валидация ответа относительно эталона в существующем SNAPSHOT flow; не валидатор каждого шага | `[FACT]` + `[ARCHITECTURE PROPOSAL]` | — |
| `Lexer`, `Parser`, `Evaluator` | Разбор и вычисление выражения шага | `[FACT]` + `[ARCHITECTURE PROPOSAL]` | — |
| `Rational` (`BigInteger`) | Точная арифметика; каноническая форма на границе контракта | `[FACT]` + `[ARCHITECTURE PROPOSAL]` | внутренние несокращённые формы допустимы (Part 2) |
| `InputContractValidator` | Отделение ошибок контракта от ошибок ученика | `[FACT]` + `[ARCHITECTURE PROPOSAL]` | — |
| `ResourceGuard` | Серверный контроль вычислительных затрат, исход `COMPUTATION_BUDGET_EXHAUSTED` | `[FACT]` + `[ARCHITECTURE PROPOSAL]` | квоты и тарифы — Part 8 |
| Конфигурируемые `maxSteps`, `maxTotalInputLength` | Ограничения последовательности, без хардкода | `[PRODUCT REQUIREMENT]` 2.5 | числовые значения — Part 8 |

- `[ARCHITECTURE PROPOSAL]` Дублирование вычислений на Backend запрещено: все значения шагов получаются через один и тот же Java Math Core.
- `[ARCHITECTURE PROPOSAL]` Клиентский `bigint`-calc не является вторым авторитетным вычислением.
- `[OPEN TECH QUESTION]` Порядок вызова `InputContractValidator`, `Evaluator`, `ResourceGuard` и выделенных компонентов проверки шагов/переходов внутри шага уточняется в Part 4; `ExpressionValidatorImpl` в этом пути не участвует.

---

## 11. Архитектурные альтернативы и обоснование выбранного направления

### 11.1. Интеграция: расширение SNAPSHOT flow vs отдельный pipeline

- `[ARCHITECTURE PROPOSAL]` Выбрано: пошаговая проверка встраивается в существующий `SnapshotQuestionAttemptService`.
- `[ARCHITECTURE PROPOSAL]` Обоснование: `[FACT]` идемпотентность, загрузка snapshot, сохранение попытки и XP уже реализованы (Part 1); alternative с отдельным pipeline потребовала бы дублирования транзакционности и новых точек согласования.
- `[ARCHITECTURE PROPOSAL]` Отвергнуто: отдельный микросервис и отдельный pipeline вне монолита — противоречит принципу эволюции монолита.

### 11.2. Модель выполнения пошаговой проверки (не зафиксирована в Part 3)

- `[ARCHITECTURE PROPOSAL]` Part 3 не выбирает между синхронной и асинхронной моделью выполнения пошаговой проверки: этот выбор вынесен в открытые технические вопросы Part 8.
- `[ARCHITECTURE PROPOSAL]` В Part 3 сохраняется требование корректности идемпотентности и начисления XP при любой модели выполнения.
- `[OPEN TECH QUESTION]` **Part 8:** выбор синхронной или асинхронной модели с учётом времени удержания блокировок, конкуренции за профиль ученика и устойчивости.
- `[OPEN TECH QUESTION]` **Part 8:** retry/fallback-политики для `COMPUTATION_BUDGET_EXHAUSTED`.

### 11.3. Роль клиентского math-engine

- `[ARCHITECTURE PROPOSAL]` Выбрано: UX-помощник, не авторитетный вычислитель.
- `[FACT]` Обоснование: на Frontend нет `ResourceGuard`, `InputContractValidator`, парсинга бинарного `%` и LaTeX-дробей (Part 2); авторитетная проверка должна опираться на полный серверный контракт.
- `[ARCHITECTURE PROPOSAL]` Отвергнуто: передача вердикта клиенту или использование клиентских результатов как входных для оценки.

### 11.4. Разделение Rule Matching и оркестрации

- `[ARCHITECTURE PROPOSAL]` Выбрано: `Rule Matcher` отделён от `Step-by-step Verification Engine`; `Explanation Composer` отделён от `Verification Result Composer`.
- `[ARCHITECTURE PROPOSAL]` Обоснование: принцип разделения парсинг/вычисление ≠ распознавание правил ≠ оркестрация и оценивание ≠ генерация объяснений.

---

## 12. Открытые технические вопросы

- `[OPEN TECH QUESTION]` **Part 4:** как precisely фиксировать достижение правильного конечного состояния и прекращение проверки, включая достижение на 1-м шаге, не пересматривая правило 2.2.
- `[OPEN TECH QUESTION]` **Part 4:** как различать `NO-OP` и `FORM_CHANGE` при сопоставлении соседних шагов, сохраняя 2.3.
- `[OPEN TECH QUESTION]` **Part 4:** как определять позицию и категорию первой ошибки в составе результата по 2.7.
- `[OPEN TECH QUESTION]` **Part 5:** структура и семантика `Rule Registry`, включая идентификатор и версию набора правил.
- `[OPEN TECH QUESTION]` **Part 5:** правила `Rule Matcher` для категорий преобразований, допустимых в Math Core Extension v1.
- `[OPEN TECH QUESTION]` **Part 6:** точные DTO и REST-контракты отправки последовательности шагов и возврата результата.
- `[OPEN TECH QUESTION]` **Part 6:** student-safe проекция результата без раскрытия эталонного выражения.
- `[OPEN TECH QUESTION]` **Part 7:** источник данных, жизненный цикл и совместимость V1/V2 для SPE как варианта расширения snapshot.
- `[OPEN TECH QUESTION]` **Part 7:** способ хранения промежуточных шагов и связь с идемпотентностью попытки.
- `[OPEN TECH QUESTION]` **Part 8:** конфигурация `maxSteps`, `maxTotalInputLength` и тарифов `ResourceGuard` без хардкода.
- `[OPEN TECH QUESTION]` **Part 8:** выбор синхронной или асинхронной модели выполнения пошаговой проверки (время удержания блокировок, конкуренция за профиль ученика, устойчивость) при сохранении идемпотентности и начисления XP.
- `[OPEN TECH QUESTION]` **Part 8:** retry/fallback-политики при `COMPUTATION_BUDGET_EXHAUSTED`.
- `[OPEN PO QUESTION]` **OQ-16:** оба варианта первого шага допустимы; наблюдаемый критерий выбора не определён. Архитектура сохраняет неопределённость и не вводит эвристик, флагов или авто-распознавания.

---

## 13. Риски и зависимости для следующих частей Stage 7

| ID | Риск / зависимость | Часть | Архитектурная точка стыковки | Маркер |
|---|---|---|---|---|
| R-01 | Неопределённость критерия выбора первого шага (OQ-16) может быть случайно «решена» в алгоритме | Part 4 | `Step-by-step Verification Engine`: оба варианта допустимы, эвристики запрещены | `[OPEN PO QUESTION]` |
| R-02 | Различия парсинга `%` и LaTeX-дробей между Frontend и Backend | Part 4, Part 6 | авторитетный парсинг только в Java Math Core | `[FACT]` + `[ARCHITECTURE PROPOSAL]` |
| R-03 | Попадание эталонного выражения в student DTO | Part 6, Part 7 | `Verification Result Composer` + `StudentExerciseSnapshotService` | `[ARCHITECTURE PROPOSAL]` |
| R-04 | Структура Rule Registry несовместима с форматом результата 2.7 | Part 5 | идентификатор и версия набора правил в результате | `[PRODUCT REQUIREMENT]` + `[ARCHITECTURE PROPOSAL]` |
| R-05 | Потеря идемпотентности при добавлении последовательности шагов | Part 6, Part 7 | `SnapshotQuestionAttemptService` | `[FACT]` + `[ARCHITECTURE PROPOSAL]` |
| R-06 | Архитектурная потребность в SPE; источник данных, жизненный цикл и совместимость V1/V2 не определены | Part 7 | `ExerciseSnapshotFactory`, `ExerciseSnapshot` V1/V2 как возможная точка расширения | `[ARCHITECTURE PROPOSAL]` + `[OPEN TECH QUESTION]` |
| R-07 | Отсутствие персистентности промежуточных шагов | Part 7 | `Intermediate Step Persistence` | `[FACT]` + `[ARCHITECTURE PROPOSAL]` |
| R-08 | Хардкод лимитов вместо конфигурируемых `maxSteps` / `maxTotalInputLength` | Part 8 | `Step-by-step Verification Engine` + `ResourceGuard` | `[PRODUCT REQUIREMENT]` 2.5 |
| R-09 | Не-студенческие исходы могут быть восприняты как ошибка ученика | Part 4, Part 6 | `Verification Result Composer`, флаги дефекта/сбоя | `[PRODUCT REQUIREMENT]` 2.4 |
| R-10 | Ошибочная опора на `EXPRESSION v1` как на утверждённый стандарт | Part 5, Part 6 | источники: Math Core Extension v1 (закрыта), Math System v1 (рабочая) | `[FACT]` |

---

## 14. Traceability Matrix

| Требование / факт | Источник | Архитектурное решение Part 3 | Дальнейшая детализация |
|---|---|---|---|
| Три студенческих вердикта; Task Defect / Infrastructure Outcome не являются вердиктами | `[PRODUCT REQUIREMENT]` 2.1 | `Verification Result Composer` (Student Verification Result); Task Defect / Infrastructure Outcome — отдельный канал | Part 6 |
| Termination rule, включая 1-й шаг | `[PRODUCT REQUIREMENT]` 2.2 | `Step-by-step Verification Engine`, потоки §7.1 и §7.5 | Part 4 |
| `NO-OP` и `FORM_CHANGE` | `[PRODUCT REQUIREMENT]` 2.3 | `Rule Matcher`, категории шагов §5.7 | Part 4, Part 5 |
| Не-студенческие ошибки без штрафа | `[PRODUCT REQUIREMENT]` 2.4 | §7.4, флаги в Composition | Part 4, Part 8 |
| Конфигурируемые `maxSteps`, `maxTotalInputLength` | `[PRODUCT REQUIREMENT]` 2.5 | §5.5, §5.14, §10 | Part 8 |
| OQ-16 открыт, без эвристик | `[PRODUCT REQUIREMENT]` 2.6 | §6.2, §12, R-01 | `[OPEN PO QUESTION]` — PO |
| Состав результата (8 элементов) | `[PRODUCT REQUIREMENT]` 2.7 | §5.8, §6.1 | Part 6 |
| `SnapshotQuestionAttemptService` и идемпотентность | `[FACT]` Part 1 | §5.4, §9 | Part 6, Part 7 |
| `ExerciseSnapshot` V1/V2, student-safe DTO; SPE как вариант | `[FACT]` Part 1 + `[ARCHITECTURE PROPOSAL]` | §5.11, §5.16, §9 | Part 6, Part 7 (SPE: источник, жизненный цикл, совместимость) |
| Отсутствующие компоненты (движок, правила, UI, коллектор, API, поле, персистентность) | `[FACT]` Part 1 | §5.1–§5.11 | Part 4–7 |
| Паритет `bigint` / `BigInteger` | `[FACT]` Part 2 | §5.12, §8 | — |
| Отсутствие Frontend `ResourceGuard` / `InputContractValidator` / `%` / LaTeX-дробей | `[FACT]` Part 2 | §8, §10, R-02 | Part 4, Part 6 |
| Внутренние несокращённые дроби допустимы | `[FACT]` Part 2 | §3.2, §5.12 | — |
| Статусы спецификаций | `[FACT]` Part 2 | §5.6, R-10 | Part 5 |
| Разделение парсинг / Rule Matching / оркестрация / объяснение | `[ARCHITECTURE PROPOSAL]` | §4, §5.5–§5.9, §11.4 | Part 4, Part 5 |
| Авторитетная проверка только на Backend | `[ARCHITECTURE PROPOSAL]` | §8, §11.3 | Part 6 |
| Модель выполнения пошаговой проверки не фиксируется; сохраняются идемпотентность и XP | `[ARCHITECTURE PROPOSAL]` + `[OPEN TECH QUESTION]` | §3.2, §9, §11.2 | Part 8 |

---

**Конец Part 3.** Документ передан на ревью; переход к Part 4 не выполняется.

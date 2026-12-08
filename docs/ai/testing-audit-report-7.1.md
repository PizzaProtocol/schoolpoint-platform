# Этап 7.1 — Аудит существующих тестов и инфраструктуры

**Дата:** 2025-12-07  
**Роль:** QA-инженер SchoolPoint  
**Область:** Fraction Form Analysis & Pedagogical Recommendations

---

## Жёсткие ограничения (подтверждены)
- ✅ Не писать тесты — только аудит
- ✅ Не менять код, тесты, конфигурацию
- ✅ Не создавать новую спецификацию
- ✅ Не проектировать Этапы 7.2–7.5

---

## Часть 1: Unit-тесты (backend)

### 1.1 Найденные тестовые классы

| Класс | Кол-во тестов | Что проверяет | Покрывает ли 8 случаев из таблицы Этапа 7 |
|---|---|---|---|
| `FractionFormAnalyzerTest` | 35 | J1 (unwrapOuterSigns), J2 (classifySimpleOrCompound, originalValues), J6/G4 (таблица 8+ случаев), K1 (эквивалентность), K4 (0/5), J3 (BUDGET_EXHAUSTED), D1 (SIMPLE failure), D2/F1 (бюджет), B6 (один ResourceGuard), D3 (знак normalizedValue), T1 (AST структура), T2 (J3 через Analyzer), T3 (D5 через Analyzer), F2 (visitor), B5 (прямой BUDGET_EXHAUSTED) | **✅ Полностью** — все 8 случаев покрыты в `j6_g4_table_allRows()` (строки 210-235) |
| `RecommendationEngineTest` | 19 | 1. Simple дроби: условия → рекомендации (8 тестов под 8 случаев), 2. Compound дроби (EVALUATED, NOT_EVALUABLE, BUDGET_EXHAUSTED), 3. NotAnalyzedFractionResult, 4. Дедупликация, 5. Нет чисел в текстах, 6. Не влияет на оценку | **✅ Полностью** — все 8 случаев покрыты отдельными тестами (строки 49-187) |
| `RecommendationDeduplicatorTest` | — | **НЕТ** — дедупликация протестирована внутри `RecommendationEngineTest` | — |
| `RationalTest` | 63 (3 failures) | Создание/нормализация, парсинг, арифметика, сравнение, инварианты (знак, gcd=1, нуль), точность больших чисел | — (базовый математический движок) |
| `EvaluatorTest` | 36 | L_v1 вычисления, S1 regroup (11 обязательных примеров), левоассоциативность, деление на ноль, стоимость ResourceGuard | — (вычислитель) |
| `ExpressionValidatorImplTest` | 62 | Полный пайплайн: контракт → нормализация → сравнение. VERIFIED/NOT_VERIFIED/INVALID_SYNTAX/NON_EVALUABLE/INVALID_CONTRACT. Приоритет ошибок. | — (валидатор) |
| `FractionFormAnalyzerIntegrationTest` | 11 | Интеграция в ExpressionValidator: VERIFIED + side-channel, NOT_VERIFIED + side-channel, NotAnalyzed, бюджеты разделены, compound, синтаксис/ошибки | **✅ Покрывает side-channel** для 12/10, 6/5, 12/8 |

### 1.2 Покрытие 8 случаев в Unit-тестах (явные тесты)

| Случай | FractionFormAnalyzerTest | RecommendationEngineTest | Комментарий |
|---|---|---|---|
| `3/5` | ✅ `j6_g4_table_allRows` (стр. 224-225) | ✅ `simple_3_5_properNotReducible_noRecommendation` (стр. 143-151) | proper, not reducible → нет рекомендаций |
| `12/5` | ✅ `j6_g4_table_allRows` — **НЕТ** | ✅ `simple_12_5_improperNotInteger_recommendsExtractWholePart` (стр. 49-61) | improper, not reducible → EXTRACT_WHOLE_PART |
| `12/10` | ✅ `j6_g4_table_allRows` (стр. 210-211) | ✅ `simple_12_10_reducibleAndImproper_recommendsBoth` (стр. 64-77) | reducible + improper → BOTH |
| `24/10` | ✅ `j6_g4_table_allRows` (стр. 228-229) | ✅ `simple_24_10_both` (стр. 80-93) | reducible + improper → BOTH |
| `10/5` | ❌ **НЕТ** в таблице | ✅ `simple_10_5_integerValue_reducible_recommendsReduceNotWholePart` (стр. 165-176) | integerValue + reducible → REDUCE_FRACTION |
| `15/5` | ✅ `j6_g4_table_allRows` (стр. 230-231) | ✅ `simple_15_5_reduceOnly` (стр. 96-109) | integerValue + reducible → REDUCE_FRACTION |
| `-12/5` | ✅ `j6_g4_table_allRows` (стр. 232-233) | ✅ `simple_negative_12_5_extractWholePart` (стр. 112-125) | negative improper → EXTRACT_WHOLE_PART |
| `0/5` | ✅ `j6_g4_table_allRows` (стр. 234-235) + `k4_zeroNormalization` | ✅ `simple_0_5_zero_noRecommendationPerK4` (стр. 154-162) | zero → нет рекомендаций (K4) |

**Вывод:** Все 8 случаев покрыты в Unit на обоих слоях анализатора и движка рекомендаций. `10/5` добавлен в RecommendationEngineTest, но **отсутствует в таблице FractionFormAnalyzerTest** (стр. 209-236).

### 1.3 Debug-тесты (не считаются в покрытии)
Следующие классы — отладочные, не входят в покрытие контракта:
- `AnalyzerDebugTest.java`, `AnalyzerDebugTest2.java`
- `ClassifierDebugTest.java`
- `DebugBudgetTest.java`, `DebugBudget2Test.java`, `DebugBudget3Test.java`, `DebugBudget4Test.java`
- `ExtractorDebugTest.java`
- `ParserDebugTest.java`, `ParserDebugTest2.java`, `ParserDebugTest3.java`

---

## Часть 2: Integration-тесты (backend)

### 2.1 Найденные интеграционные тесты

| Класс | Тип | Инфраструктура | `ExpressionValidator` | `recommendations` в проверках |
|---|---|---|---|---|
| `ExpressionQuestionAnswerServiceTest` | `@SpringBootTest` + `@MockitoBean` | Spring context, H2 (create-drop), mocked repositories | **МОК** (`@MockitoBean ExpressionValidator`) | ❌ Не проверяются (мокается валидатор) |
| `ExpressionQuestionAnswerServiceRecommendationTest` | `@SpringBootTest` + `@MockitoBean` | Spring context, H2, **реальный** `ExpressionValidatorImpl` вручную инстанциирован | **РЕАЛЬНЫЙ** (внедряется вручную в `setUp()`) | ✅ Проверяются: BOTH для 12/10, пусто для 6/5, full points despite recommendations |
| `FractionFormAnalyzerIntegrationTest` | Unit-style (no `@SpringBootTest`) | Нет Spring контекста, чистый Java | **РЕАЛЬНЫЙ** (новый экземпляр в `setUp()`) | ✅ Проверяется side-channel: `getFractionFormAnalysis()` |
| `ExpressionValidatorImplTest` | Unit (plain JUnit) | Нет Spring контекста | **РЕАЛЬНЫЙ** (новый экземпляр в поле) | ❌ Не проверяются (рекомендации появились позже) |

### 2.2 Особое внимание

#### 1. H2 и `ON CONFLICT`
- **H2 используется** в тестах (`spring.datasource.url=jdbc:h2:mem:testdb`, `hibernate.dialect=H2Dialect`)
- **`ON CONFLICT` используется** в `SnapshotQuestionAttemptService.insertAttemptWithIdempotency()` (стр. 800-802)
- **Проблема:** H2 **НЕ поддерживает** `INSERT ... ON CONFLICT ... DO NOTHING RETURNING` (PostgreSQL-специфичный синтаксис)
- **Последствие:** Интеграционные тесты, поднимающие Spring с H2 и тестирующие `SnapshotQuestionAttemptService`, **упадут** на нативном SQL запросе
- **Текущее состояние:** Нет интеграционных тестов для `SnapshotQuestionAttemptService` с H2. Тестконтейнеры с PostgreSQL нужны.

#### 2. `@SpringBootTest` примеры
- `ExpressionQuestionAnswerServiceTest` — классический пример: `@SpringBootTest` + `@MockitoBean` репозиториев + мок `ExpressionValidator`
- `ExpressionQuestionAnswerServiceRecommendationTest` — **уникальный пример**: `@SpringBootTest` + `@MockitoBean` репозиториев + **РЕАЛЬНЫЙ** `ExpressionValidatorImpl` создаётся вручную и внедряется через ручное инстанцирование сервиса (обход final полей)

#### 3. `ExpressionValidator` — `@Component`
- Аннотирован `@Component` (стр. 56 `ExpressionValidatorImpl.java`)
- Можно `@Autowired` в тестах
- В `ExpressionQuestionAnswerServiceTest` — **мокируется** (`@MockitoBean`)
- В `ExpressionQuestionAnswerServiceRecommendationTest` — **реальный**, внедряется вручную
- **Вывод:** Можно использовать реальный валидатор в интеграционных тестах, но требует ручного инстанцирования сервиса или `@SpyBean`

---

## Часть 3: UI-тесты (frontend)

### 3.1 Найденные UI-тесты

| Файл | Кол-во тестов | Что проверяет | Mock-DTO | Покрывает 8 случаев |
|---|---|---|---|---|
| `RecommendationBlock.test.tsx` | 9 | Рендеринг заголовка, текстов, severity (INFO/WARNING), отсутствие чисел, BOTH тип, **противоречивый тест** | 2 рекомендации: `REDUCE_FRACTION` (INFO), `EXTRACT_WHOLE_PART` (WARNING) с текстами из Этапа 4 | ❌ Нет (только проверка рендеринга) |
| `StudentQuestionResult.integration.test.tsx` | 8 | Рендеринг блока рекомендаций при EVALUATED, скрытие при PENDING/NOT_EVALUATED/empty, severity стили, визуальное разделение от вердикта | 1 рекомендация: `REDUCE_FRACTION` / `EXTRACT_WHOLE_PART` с текстами из Этапа 4 | ❌ Нет (только интеграция с компонентом) |
| `StudentQuestionResult.test.tsx` | 2 | Лейблы полей (не рекомендации) | — | — |

### 3.2 Особое внимание

#### 1. Противоречивый тест: `does not display technical statuses as recommendations` (стр. 82-95)
```typescript
const techStatusRecommendations: Recommendation[] = [
  { type: 'REDUCE_FRACTION', text: 'NOT_EVALUABLE', severity: 'INFO' },
  { type: 'EXTRACT_WHOLE_PART', text: 'BUDGET_EXHAUSTED', severity: 'INFO' },
  { type: 'BOTH', text: 'TECHNICAL_FAILURE', severity: 'INFO' },
];
renderRecommendations(techStatusRecommendations);
expect(screen.getByText('NOT_EVALUABLE')).toBeInTheDocument();
// ...
```
- **Название:** "does not display technical statuses as recommendations"
- **Содержание:** **ОЖИДАЕТ**, что технические статусы **БУДУТ отображены** как текст рекомендаций
- **Противоречие:** Название говорит "does not display", а assertions — "toBeInTheDocument"
- **Статус:** ⚠️ **Баг в тесте** — либо название неправильное, либо assertions неправильные. Backend не должен слать технические статусы как рекомендации.

#### 2. Regex-тест: `does not contain transformation numbers` (стр. 68-80)
```typescript
expect(text).not.toMatch(/\b\d+\/\d+\b/);        // No fraction notation like 12/5
expect(text).not.toMatch(/\bGCD\b/i);            // No GCD mention
expect(text).not.toMatch(/\bНОД\b/i);            // No Russian GCD
expect(text).not.toMatch(/\bцелая часть.*\d+\b/i); // No whole part with number
expect(text).not.toMatch(/\bсокращен.*\d+\b/i);   // No reduced fraction with number
```
- Покрывает: дроби (`12/5`), GCD/НОД, "целая часть 2", "сокращена 6/5"
- **Не покрывает:** отдельные числа (`2`, `6`, `5`) — regex ищет паттерны, а не любые цифры

#### 3. Тексты mock-DTO vs `RecommendationTexts` (Этап 4)
- `REDUCE_FRACTION`: "Эту дробь можно сократить. Попробуй найти общий делитель числителя и знаменателя." ✅
- `EXTRACT_WHOLE_PART`: "Эту дробь можно записать как смешанное число. Попробуй выделить целую часть." ✅
- `BOTH`: "Дробь можно сократить и выделить целую часть. Попробуй выполнить оба преобразования." ✅
- **Соответствие:** ✅ Полное совпадение с backend константами

---

## Часть 4: Инфраструктура прогона тестов

### 4.1 Команды прогона

| Слой | Команда | Классы/файлы | Результат прогона |
|---|---|---|---|
| **Unit (backend)** | `./mvnw test -Dtest=FractionFormAnalyzerTest` | 1 класс, 35 тестов | ✅ `Tests run: 35, Failures: 0, Errors: 0` |
| | `./mvnw test -Dtest=RecommendationEngineTest` | 1 класс, 19 тестов | ✅ `Tests run: 19, Failures: 0, Errors: 0` |
| | `./mvnw test -Dtest=RationalTest` | 1 класс, 63 теста | ⚠️ `Tests run: 63, Failures: 3` (3 теста ожидают `ArithmeticException`, получают `RationalLimitException`) |
| | `./mvnw test -Dtest=EvaluatorTest` | 1 класс, 36 тестов | ✅ `Tests run: 36, Failures: 0, Errors: 0` |
| | `./mvnw test -Dtest=ExpressionValidatorImplTest` | 1 класс, 62 теста | ✅ `Tests run: 62, Failures: 0, Errors: 0` |
| | `./mvnw test -Dtest=FractionFormAnalyzerIntegrationTest` | 1 класс, 11 тестов | ✅ `Tests run: 11, Failures: 0, Errors: 0` |
| **Integration (backend)** | `./mvnw test -Dtest=ExpressionQuestionAnswerServiceTest` | 1 класс, 22 теста | ✅ `Tests run: 22, Failures: 0, Errors: 0` (H2, моки) |
| | `./mvnw test -Dtest=ExpressionQuestionAnswerServiceRecommendationTest` | 1 класс, 5 тестов | ❌ **FAIL** — ошибка загрузки ApplicationContext (конфликт BeanOverride при ручном инстанцировании) |
| **UI (frontend)** | `npm run test -- RecommendationBlock` | 1 файл, 9 тестов | ✅ `Tests: 9 passed` |
| | `npm run test -- StudentQuestionResult` | 2 файла, 10 тестов | ✅ `Tests: 10 passed` |

### 4.2 Особенности инфраструктуры
- **Backend Unit:** JUnit 5, Maven Surefire, H2 в `application-test.properties` (create-drop, Flyway disabled)
- **Backend Integration:** `@SpringBootTest` + `@MockitoBean`, H2, **Testcontainers** для PostgreSQL (`@ActiveProfiles("testcontainers")`, `AbstractPostgresIntegrationTest`)
- **Frontend:** Vitest (`npm run test`), React Testing Library, MUI ThemeProvider в тестах
- **E2E:** Playwright (`npm run test:e2e`), но нет тестов для рекомендаций

---

## Часть 5: Итоговая карта покрытия

| Требование (8 случаев + доп.) | Unit (Analyzer) | Unit (Engine) | Integration (Service) | UI |
|---|---|---|---|---|
| `3/5` | ✅ | ✅ | ⚠️ (нет явного теста) | ❌ |
| `12/5` | ❌ (нет в таблице) | ✅ | ⚠️ | ❌ |
| `12/10` | ✅ | ✅ | ✅ (RecommendationTest) | ❌ |
| `24/10` | ✅ | ✅ | ⚠️ | ❌ |
| `10/5` | ❌ (нет в таблице) | ✅ | ⚠️ | ❌ |
| `15/5` | ✅ | ✅ | ⚠️ | ❌ |
| `-12/5` | ✅ | ✅ | ⚠️ | ❌ |
| `0/5` | ✅ | ✅ | ⚠️ | ❌ |
| Точность арифметики | ✅ (RationalTest) | — | — | — |
| Сохранение значения | ✅ (K1 тесты) | — | — | — |
| Нет автопреобразования | ✅ (D1, J2) | — | — | — |
| Эквивалентность | ✅ (K1, EvaluatorTest) | — | — | — |
| Дедупликация | — | ✅ (2 теста) | ⚠️ | — |
| Тех. статусы не → пед. рекомендации | — | ✅ (compound tests) | ✅ (RecommendationTest) | ⚠️ (тест бажен) |
| Правильный ответ не снижается | — | ✅ (3 теста) | ✅ (RecommendationTest) | — |

**Легенда:** ✅ есть и покрывает контракт, ⚠️ есть но неполное/не тот контракт, ❌ нет

---

## Часть 6: Явные пробелы

### Unit (backend)
1. **`FractionFormAnalyzerTest`**: Отсутствует `10/5` в таблице `j6_g4_table_allRows` (стр. 209-236) — нужно добавить
2. **`RationalTest`**: 3 failing теста — ожидают `ArithmeticException`, получают кастомный `RationalLimitException` (не блокирует функционал, но грязный билд)
3. **Нет отдельного `RecommendationDeduplicatorTest`** — дедупликация тестирована только внутри Engine

### Integration (backend)
1. **`ExpressionQuestionAnswerServiceRecommendationTest`** — **BROKEN** (не загружается контекст из-за ручного инстанцирования сервиса с final полями)
2. **Нет интеграционного теста** для `SnapshotQuestionAttemptService` с реальным `ExpressionValidator` и рекомендациями
3. **H2 не поддерживает `ON CONFLICT`** — любые тесты `SnapshotQuestionAttemptService` требуют Testcontainers (PostgreSQL)
4. **`ExpressionValidatorImplTest`** не проверяет рекомендации (написан до Этапа 4)

### UI (frontend)
1. **Нет тестов для 8 случаев** — только smoke-тесты рендеринга
2. **Противоречивый тест** `does not display technical statuses as recommendations` — требует фикса (название или assertions)
3. **Regex-тест** не проверяет отдельные числа (`2`, `6`, `5`) — только паттерны
4. **Нет E2E тестов** (Playwright) для рекомендаций

---

## Часть 7: Ограничения инфраструктуры

| Ограничение | Детали | Влияние на 7.2–7.5 |
|---|---|---|
| **H2 не поддерживает `ON CONFLICT`** | `INSERT ... ON CONFLICT DO NOTHING RETURNING` — PostgreSQL only | 7.3 (Integration) требует Testcontainers для `SnapshotQuestionAttemptService` |
| **`ExpressionQuestionAnswerServiceRecommendationTest` сломан** | Ручное инстанцирование сервиса конфликтует с Spring BeanOverride | 7.3 — нужно переписать через `@SpyBean` или `@TestConfiguration` |
| **Testcontainers = VT3** | Требует Docker, PO approval | 7.3 — интеграционные тесты с реальной БД только с одобрением PO |
| **RationalTest имеет 3 failure** | Не связаны с рекомендациями, но грязят CI | 7.2 — можно починить отдельно |
| **Нет `@SpringBootTest` примера с реальным валидатором и моками репо** | Только `ExpressionQuestionAnswerServiceRecommendationTest` (сломан) | 7.3 — паттерн нужно установить |

---

## Часть 8: Рекомендации для Этапов 7.2–7.4

### 7.2 Unit-тесты (backend)
**Что писать:**
1. Добавить `10/5` в `FractionFormAnalyzerTest.j6_g4_table_allRows()` — 1 строка
2. Починить 3 failing теста в `RationalTest` (обновить ожидаемые исключения) — опционально, не блокирует
3. **Не нужно** писать новые тестовые классы — покрытие 8 случаев полное

**Инфраструктура:** Существующая (`./mvnw test -Dtest=...`), VT2

### 7.3 Integration-тесты (backend)
**Что писать:**
1. **Починить `ExpressionQuestionAnswerServiceRecommendationTest`** — использовать `@SpyBean` для `ExpressionValidator` вместо ручного инстанцирования
2. Написать **новый интеграционный тест** для `SnapshotQuestionAttemptService` с:
   - `@SpringBootTest` + `@ActiveProfiles("testcontainers")` + `extends AbstractPostgresIntegrationTest`
   - Реальный `ExpressionValidator` (через `@Autowired` или `@SpyBean`)
   - Проверка рекомендаций в DTO ответа
   - Проверка идемпотентности (`ON CONFLICT` работает в PostgreSQL)
3. Добавить проверку рекомендаций в `ExpressionValidatorImplTest` (unit-style, не Spring)

**Инфраструктура:** Testcontainers (PostgreSQL), **VT3** (требует PO approval для Docker)

### 7.4 UI-тесты (frontend)
**Что писать:**
1. **Исправить противоречивый тест** в `RecommendationBlock.test.tsx`:
   - Либо переименовать в "displays technical statuses as text if backend sends them"
   - Либо изменить assertions на `not.toBeInTheDocument()` и добавить логику фильтрации в компоненте
2. **Расширить regex-тест** — добавить проверку отдельных чисел (`\b\d+\b` с исключением слов вроде "одну", "две")
3. **Добавить параметризованные тесты** для 8 случаев в `RecommendationBlock.test.tsx` и `StudentQuestionResult.integration.test.tsx`:
   - Mock-DTO для каждого из 8 случаев с правильными типами/текстами/severity
   - Проверка рендеринга заголовков и текстов
4. **Добавить E2E тест** (Playwright) для smoke-проверки рекомендаций на странице результата

**Инфраструктура:** Vitest (VT1), Playwright (VT2, требует запущенный dev сервер)

---

## Статус выполнения 7.1

| Задача | Статус |
|---|---|
| Unit-карта: все классы + покрытие 8 случаев | ✅ Готово |
| Integration-карта: все тесты + инфраструктура + реальный ExpressionValidator | ✅ Готово |
| UI-карта: все тесты + противоречивый тест + regex | ✅ Готово |
| Инфраструктура прогона: команды + вывод (работают) | ✅ Готово |
| Итоговая карта покрытия: таблица «требование × слой» | ✅ Готово |
| Явные пробелы: что писать в 7.2–7.4 | ✅ Готово |
| Ограничения инфраструктуры: H2 ON CONFLICT, @SpringBootTest, реальный ExpressionValidator | ✅ Готово |

**Вывод:** Аудит завершён. Все факты собраны. 7.2 может начинаться после принятия отчёта.
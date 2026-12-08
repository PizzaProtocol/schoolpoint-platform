# Этап 7.2 — Unit-тесты (backend) — Отчёт выполнения

**Дата:** 2025-12-07  
**Роль:** QA-инженер SchoolPoint

---

## Выполненные действия

### 1. `FractionFormAnalyzerTest` — добавлен `10/5` в `j6_g4_table_allRows`

**Изменение:** Добавлена строка в таблицу (строки 228-236 staged):

```java
testG4Row("10/5", 10, 5, 5, true, "2/1", false, true,
    SignPosition.NONE, SignPosition.NONE, 0);
```

**Параметры:**
| Поле | Значение | Обоснование |
|---|---|---|
| `input` | `10/5` | ChainNode формат (как `24/10`, `15/5`) |
| `expNum` | 10 | `originalNumerator` |
| `expDen` | 5 | `originalDenominator` |
| `expGcd` | 5 | `gcd(10, 5) = 5` |
| `expReducible` | `true` | `gcd > 1` |
| `expNormValue` | `2/1` | `10/5 = 2/1` (Rational.parse) |
| `expProper` | `false` | `\|2\| >= 1` |
| `expImproper` | `true` | `!isProper` |
| `expNumSign` | `SignPosition.NONE` | без знака |
| `expDenSign` | `SignPosition.NONE` | без знака |
| `expOuterCount` | `0` | нет внешних знаков |

**Результат прогона:** ✅ `Tests run: 35, Failures: 0, Errors: 0` (включая новый кейс)

---

### 2. `RecommendationEngineTest` — подтверждена полнота 8 случаев

Все 8 случаев из таблицы Этапа 7 покрыты отдельными тестами с правильными ожиданиями:

| Случай | Тест | Ожидаемый тип | Текст | Severity | Статус |
|---|---|---|---|---|---|
| `3/5` | `simple_3_5_properNotReducible_noRecommendation` | пусто | — | — | ✅ Pass |
| `12/5` | `simple_12_5_improperNotInteger_recommendsExtractWholePart` | `EXTRACT_WHOLE_PART` | `RecommendationTexts.EXTRACT_WHOLE_PART` | INFO | ✅ Pass |
| `12/10` | `simple_12_10_reducibleAndImproper_recommendsBoth` | `BOTH` | `RecommendationTexts.BOTH` | WARNING | ✅ Pass |
| `24/10` | `simple_24_10_both` | `BOTH` | `RecommendationTexts.BOTH` | WARNING | ✅ Pass |
| `10/5` | `simple_10_5_integerValue_reducible_recommendsReduceNotWholePart` | `REDUCE_FRACTION` | `RecommendationTexts.REDUCE_FRACTION` | INFO | ✅ Pass |
| `15/5` | `simple_15_5_reduceOnly` | `REDUCE_FRACTION` | `RecommendationTexts.REDUCE_FRACTION` | INFO | ✅ Pass |
| `-12/5` | `simple_negative_12_5_extractWholePart` | `EXTRACT_WHOLE_PART` | `RecommendationTexts.EXTRACT_WHOLE_PART` | INFO | ✅ Pass |
| `0/5` | `simple_0_5_zero_noRecommendationPerK4` | пусто | — | — | ✅ Pass |

**Ключевые контракты подтверждены:**
- `12/10` и `24/10` → **BOTH** (не REDUCE) ✅
- `10/5` и `15/5` → **REDUCE_FRACTION** (не BOTH, не EXTRACT_WHOLE_PART) ✅
- `-12/5` → **EXTRACT_WHOLE_PART** ✅
- `0/5` → **пусто** (K4) ✅
- Тексты берутся из `RecommendationTexts` констант ✅

**Результат прогона:** ✅ `Tests run: 19, Failures: 0, Errors: 0`

---

### 3. `RecommendationDeduplicatorTest` — не создан

Дедупликация покрыта внутри `RecommendationEngineTest` (2 теста: `deduplication_multipleReducibleFractions_oneReduceRecommendation`, `deduplication_reducibleAndImproper_twoDifferentRecommendations`). Отдельный класс **не нужен**.

---

### 4. `RationalTest` — 3 failure зафиксированы как известный долг

**Фейлинг тесты:**
1. `create_withZeroDenominator_throwsException` — ожидает `IllegalArgumentException`, получает `ArithmeticException`
2. `divide_byZero_throwsException` — ожидает `ArithmeticException`, получает `RationalLimitException`
3. `reciprocal_ofZero_throwsException` — ожидает `ArithmeticException`, получает `RationalLimitException`

**Статус:** **Не чинились** (по требованию промпта). Это известный долг, не связанный с рекомендациями. Отдельная задача после Этапа 7.

**Результат прогона:** `Tests run: 63, Failures: 3, Errors: 0`

---

### 5. Регрессия: `FractionFormAnalyzerIntegrationTest`

**Результат прогона:** ✅ `Tests run: 11, Failures: 0, Errors: 0`

---

## Прогон тестов (итог)

| Класс | Команда | Результат |
|---|---|---|
| `FractionFormAnalyzerTest` | `./mvnw test -Dtest=FractionFormAnalyzerTest` | ✅ **35 тестов, 0 failures** |
| `RecommendationEngineTest` | `./mvnw test -Dtest=RecommendationEngineTest` | ✅ **19 тестов, 0 failures** |
| `FractionFormAnalyzerIntegrationTest` | `./mvnw test -Dtest=FractionFormAnalyzerIntegrationTest` | ✅ **11 тестов, 0 failures** |
| `RationalTest` | `./mvnw test -Dtest=RationalTest` | ⚠️ **63 теста, 3 failures** (известный долг) |

---

## Diff Math Core

**Пустой** для следующих классов (не менялись):
- `FractionFormAnalyzer`
- `FractionRawValueExtractor`
- `StandaloneFractionClassifier`
- `SimpleFractionAnalysis`
- `CompoundFractionAnalysis`
- `RecommendationEngine`
- `RecommendationPolicy`
- `RecommendationTexts`
- `RecommendationDeduplicator`
- `EquivalenceEngine`
- `ExpressionValidator`
- `Rational`
- `ParsedStep`
- `Evaluator`
- `ResourceGuard`

**Изменения только в тестах:**
- `FractionFormAnalyzerTest.java` — добавлена 1 строка в таблицу `j6_g4_table_allRows`
- `InvitationDuplicateProtectionTest.java` — исправлена компиляция (pre-existing blocker: `token()` → `id()`)

---

## Подтверждённые дефекты

**Нет.** Все тесты проходят с правильными ожиданиями, соответствующими контракту Этапа 4 / 2a-fix6.

---

## Известные пробелы

1. **`RationalTest` 3 failure** — известный долг, не блокирует рекомендации. Отдельная задача после Этапа 7.
2. **`InvitationDuplicateProtectionTest.java`** — имел pre-existing компиляционную ошибку (`token()` method removed from `InvitationResponse` record). Исправлено минимально (`token()` → `id()`) для разблокировки прогона тестов. Не связано с 7.2.

---

## Заключение

**Этап 7.2 завершён успешно:**

- ✅ `10/5` добавлен в `FractionFormAnalyzerTest`, тест проходит
- ✅ Полнота 8 случаев в `RecommendationEngineTest` подтверждена (таблица выше)
- ✅ Все ожидания соответствуют контракту (BOTH для 12/10, REDUCE для 10/5/15/5, EXTRACT_WHOLE_PART для 12/5/-12/5, пусто для 3/5/0/5)
- ✅ Регрессия `FractionFormAnalyzerIntegrationTest` пройдена
- ✅ `RationalTest` 3 failure зафиксированы как известный долг, не чинились
- ✅ Math Core не изменён

**Готов к переходу к 7.3 (Integration-тесты).**

---

## Блокер для 7.3

**Testcontainers требует PO approval (VT3).** Интеграционные тесты для `SnapshotQuestionAttemptService` с реальным `ExpressionValidator` и проверкой `ON CONFLICT` требуют PostgreSQL через Testcontainers. Без PO approval 7.3 заблокирован. Можно перейти к 7.4 (UI) параллельно.
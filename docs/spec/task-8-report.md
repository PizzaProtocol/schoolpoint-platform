# Этап 8 — финальная регрессия, верификация и документация

Дата: 2025-02-14  
Режим: L_v1; решения Этапов 2–4 не пересматривались.  
Статус: **выполнен**.

---

## 1. Сводка

Выполнены задачи 8.0–8.7. Восстановлен `docs/spec/task-4-open-questions.md` с тремя принятыми решениями. Все обязательные входные артефакты подтверждены.

| Проверка | Результат |
|---|---|
| Входные артефакты | ✅ 16/16 присутствуют и непусты |
| Frontend L_v1 regression suite | ✅ 15 файлов, **269 тестов**, 0 падений |
| Backend verification regression suite | ✅ **253 теста**, 0 падений |
| TypeScript-контракт Math Engine | ✅ strict typecheck целевого набора, 0 ошибок |
| Matrix cases на трёх уровнях | ✅ `6/18`, `-2/5`, `5/4`, `0/n` |
| Negative contract | ✅ нет `REDUCE_FRACTION` для несократимых |
| No-merge criterion | ✅ 25 тестов |
| Открытые вопросы Этапа 4 | ✅ 3 закрыты, регрессионный тест `5/4 + 1/2 = 7/4` добавлен |
| Открытые вопросы внутри Stage 8 | Нет |

---

## 2. Задача 8.0 — подтверждение входных артефактов

Полный перечень с SHA-256 зафиксирован в `docs/spec/task-8-input-artifacts.md`.

Подтверждены:

- `docs/spec/task-2-fraction-reduction-spec.md`;
- `docs/spec/task-3-1-step-contract.md`;
- `docs/spec/task-3-1-explanation-language.md`;
- `docs/spec/task-3-report.md`;
- `docs/spec/task-4-report.md`;
- `docs/spec/task-4-open-questions.md`;
- `docs/spec/task-5-2-no-merge-criterion.md`;
- `docs/spec/task-5-report.md`;
- `docs/spec/task-6-report.md`;
- `docs/spec/task-7-report.md`;
- `docs/audit/task-1-8-addendum.md`;
- исходники и тесты Math Engine / Backend verification.

**Критерий 8.0:** ✅ все входные артефакты доступны, восстановленный документ Этапа 4 содержит 3 решения.

---

## 3. Задача 8.1 — Frontend L_v1 regression

Команда:

```bash
cd frontend
npx vitest run \
  src/features/lesson-editor/model/math-engine/steps.test.ts \
  src/features/lesson-editor/model/math-engine/matrix-contract.test.ts \
  src/features/lesson-editor/model/math-engine/no-reduce-contract.test.ts \
  src/features/lesson-editor/model/math-engine/operations-contract.test.ts \
  src/features/lesson-editor/model/math-engine/step-chain.test.ts \
  src/features/lesson-editor/model/math-engine/step-no-merge.test.ts \
  src/features/lesson-editor/model/math-engine/step-equivalence.test.ts \
  src/features/lesson-editor/model/math-engine/step-no-extra.test.ts \
  src/features/lesson-editor/model/math-engine/equals-integration.test.ts \
  src/features/lesson-editor/model/math-engine/stage8-regression.test.ts \
  src/features/lesson-editor/blocks/math/components/StepRow.test.tsx \
  src/features/lesson-editor/blocks/math/components/CalculationChain.test.tsx \
  src/features/lesson-editor/blocks/math/components/stepLocalization.test.ts \
  src/features/lesson-editor/blocks/math/components/katex-rendering.test.ts \
  src/features/lesson-editor/blocks/math/components/no-compute.test.tsx
```

Результат: **15 test files passed, 269 tests passed, 0 failed**.

Добавленный suite `stage8-regression.test.ts` содержит 15 проверок: matrix cases, literal evaluator parity, negative contract, принятые решения Этапа 4 и обязательные поля DTO шага.

**Критерий 8.1:** ✅ frontend-регрессия L_v1 зелёная.

---

## 4. Задача 8.2 — Backend verification regression

Проверен пакет `ru.ildar.schoolpoint.assessment.application.verification`:

- `TransitionMatcherTest`;
- `TransitionValidatorTest`;
- `TransitionDiagnosticTest`;
- `TransitionDiagnosticCodeTest`;
- debug/diagnostic тесты пакета.

Результат JUnit ConsoleLauncher: **253 tests found, 253 successful, 0 failed**.

В ходе регрессии исправлены реальные дефекты, выявленные suite:

1. `REORDER_TERMS` теперь распознаёт перестановку внутри вложенного выражения (`2*(3*4) → 2*(4*3)`, `2*(3+4) → 2*(4+3)`) без переассоциации.
2. Сообщения диагностики содержат стабильное имя enum-правила (например, `DISTRIBUTIVE_EXPAND`) и его строковый код.
3. `TransitionDiagnosticCode.fromCode()` принимает как строковый код, так и enum-name без учёта регистра.
4. Устранены противоречия в matrix-наборе `TransitionMatcherTest`: идентичные выражения и нерелевантные случаи больше не ожидают `LIMITED REDUCE_FRACTION`.

**Критерий 8.2:** ✅ целевой backend verification suite зелёный.

---

## 5. Задача 8.3 — Matrix cases на трёх уровнях

| Case | Rational | Evaluator | Step Engine | Статус |
|---|---|---|---|---|
| `6/18` | `gcd=6`, `reduce → 1/3` | значение `6/18` (unsimplified) | `REDUCE_FRACTION`, `gcd=6`, `before=6/18`, `after=1/3` | ✅ |
| `-2/5` | знак в числителе, `gcd=1` | `-2/5` | нет `REDUCE_FRACTION` | ✅ |
| `5/4` | improper, `gcd=1` | `5/4` | `CONVERT_TO_MIXED_NUMBER`, нет `REDUCE_FRACTION` | ✅ |
| `0/n` | `reduce → 0/1` | ноль | нет `REDUCE_FRACTION` | ✅ |

Эти проверки закреплены в `matrix-contract.test.ts` и `stage8-regression.test.ts`.

**Критерий 8.3:** ✅ matrix-набор покрыт literal-тестами, косвенное покрытие не использовалось.

---

## 6. Задача 8.4 — Negative contract

Проверено:

- `1/2 + 1/3 = 5/6` → шаги `COMMON_DENOMINATOR → ADD_FRACTIONS`, без `REDUCE_FRACTION`;
- `2/7 + 3/7 = 5/7` → без `REDUCE_FRACTION`;
- `5/8 − 2/8 = 3/8` → без `REDUCE_FRACTION`;
- `2/3 × 5/7 = 10/21` → без `REDUCE_FRACTION`;
- `5/4` → нет `REDUCE_FRACTION`, есть `CONVERT_TO_MIXED_NUMBER`.

**Критерий 8.4:** ✅ negative contract выполняется.

---

## 7. Задача 8.5 — No-merge / качество шагов

`step-no-merge.test.ts`: **25/25 тестов зелёные**.

Подтверждено:

- `REDUCE_FRACTION` не склеивается с арифметическими правилами;
- `COMMON_DENOMINATOR` отделён от `ADD_FRACTIONS`/`SUBTRACT_FRACTIONS`;
- `ADD_NUMERATORS`/`SUBTRACT_NUMERATORS` отделены от итоговой операции;
- `MULTIPLY_FRACTIONS` отделено от `MULTIPLY`, `DIVIDE_FRACTIONS` — от `DIVIDE`;
- `WRITE_AS_FRACTION` отделено от `MULTIPLY_FRACTIONS`;
- нет двух подряд `REDUCE_FRACTION` для одного и того же значения.

**Критерий 8.5:** ✅ критерий 5.2 не нарушен.

---

## 8. Задача 8.6 — Закрытие решений Этапа 4 и документация

`docs/spec/task-4-open-questions.md` восстановлен и содержит:

1. `ADD_NUMERATORS` для разных знаменателей — оставить как есть, педагогическая модель L_v1.
2. `−6/18` как `DIVIDE_FRACTIONS` — оставить как есть, дизайн L_v1-парсера, результат корректен.
3. `CONVERT_TO_MIXED_NUMBER` для результатов операций — оставить как есть, добавлен тест `5/4 + 1/2 = 7/4`.

Регрессионный тест добавлен в `operations-contract.test.ts`; результат операции проверяется математически (`reduce(eval) = 7/4`), а шаг — по фактическому контракту (`CONVERT_TO_MIXED_NUMBER`, `latex = 1\frac{3}{4}`).

Дополнительно синхронизирован публичный контракт `CalculationStep` из `task-3-1-step-contract.md`: добавлены `StepType`, `NumeratorDenominatorOperation`, `ruleId`, `stepType`, `isIntermediate`, `gcd`, `divisor`, `numeratorOperation`, `denominatorOperation`.

**Критерий 8.6:** ✅ решения Этапа 4 не пересмотрены, документация и контракт синхронизированы.

---

## 9. Задача 8.7 — Итоговая приёмка

| Критерий | Статус |
|---|---|
| `docs/spec/task-4-open-questions.md` создан и содержит 3 решения | ✅ |
| Решения Этапа 4 не пересмотрены | ✅ |
| Все входные артефакты подтверждены | ✅ |
| Frontend L_v1 regression suite | ✅ 269/269 |
| Backend verification regression suite | ✅ 253/253 |
| Matrix cases на Rational/Evaluator/Step Engine | ✅ |
| Negative contract | ✅ |
| No-merge criterion | ✅ |
| Регрессионный тест `5/4 + 1/2 = 7/4` | ✅ |
| Внутри Stage 8 не осталось открытых вопросов | ✅ |

### Изменённые/созданные артефакты Stage 8

| Файл | Назначение |
|---|---|
| `docs/spec/task-4-open-questions.md` | Восстановленный документ 3 решений |
| `docs/spec/task-8-input-artifacts.md` | Подтверждение входных артефактов и SHA-256 |
| `docs/spec/task-8-report.md` | Итоговый отчёт Этапа 8 |
| `frontend/.../math-engine/stage8-regression.test.ts` | Консолидированный regression suite Этапа 8 |
| `frontend/.../math-engine/operations-contract.test.ts` | Регрессионный тест `5/4 + 1/2` |
| `frontend/.../math-engine/types.ts` | Синхронизация контракта шага |
| `frontend/.../math-engine/{evaluator,format,parser}.ts` | Type-safe обработка зарезервированных L_ext-узлов |
| `backend/.../verification/TransitionMatcher.java` | Вложенный `REORDER_TERMS` без переассоциации |
| `backend/.../verification/model/TransitionDiagnostic*.java` | Стабильные диагностические сообщения и case-insensitive lookup |
| `backend/.../verification/TransitionMatcherTest.java` | Устранены противоречия matrix-набора |

### Границы проверки

Stage 8 относится к L_v1. В рабочем дереве присутствуют параллельные незавершённые L_ext/иные изменения вне scope, поэтому общепроектный полный прогон не использовался как критерий приёмки. Целевые L_v1-наборы, перечисленные выше, прошли полностью. Это не блокирует Этап 8.

**Итог:** Этап 8 выполнен; блокеров и открытых вопросов в рамках Stage 8 нет.

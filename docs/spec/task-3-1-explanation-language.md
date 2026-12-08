# Задача 3.1 (уточнение) — Язык `explanation.title` и `explanation.description`

Дата: 2025-02-14  
Режим: только документ. Код не изменялся.

---

## 1. Текущее состояние

| Шаг (rule) | `explanation.title` | `explanation.description` | Язык | Проверяется в тестах |
|---|---|---|---|---|
| `ADD_NUMERATORS` | `Add numerators` | — (нет) | EN | Нет |
| `SUBTRACT_NUMERATORS` | `Subtract numerators` | — | EN | Нет |
| `COMMON_DENOMINATOR` | `Common denominator` | — | EN | **Да** (`steps.test.ts`: `expect(steps[0]!.explanation.title).toBe('Common denominator')`) |
| `MULTIPLY_FRACTIONS` | `Multiply numerators and denominators` | — | EN | Нет |
| `DIVIDE_FRACTIONS` | `Multiply by reciprocal` | — | EN | Нет |
| `REDUCE_FRACTION` (в `pushReduceFraction`) | `Reduce fraction` | `Divide numerator and denominator by {gcd}: {original} → {reduced}` | EN | Нет (только `gcd`, `divisor`, `ruleId` проверяются в `matrix-contract.test.ts`) |
| `CONVERT_TO_INTEGER` | `Integer result` | — | EN | Нет |
| `CONVERT_TO_MIXED_NUMBER` | `Convert to mixed number` | — | EN | Нет |
| `WRITE_AS_FRACTION` | `Write as fraction` | — | EN | Нет |
| `ADD_FRACTIONS` | `Add fractions` | — | EN | Нет |
| `SUBTRACT_FRACTIONS` | `Subtract fractions` | — | EN | Нет |
| `MULTIPLY` | `Multiply` | — | EN | Нет |
| `DIVIDE` | `Divide` | — | EN | Нет |
| `ADD` | `Add` | — | EN | Нет |
| `SUBTRACT` | `Subtract` | — | EN | Нет |
| `POWER` | `Power` | — | EN | Нет |
| `ROOT` | `Root` | — | EN | Нет |
| `PERCENT` | `Percent` | — | EN | Нет |
| `MODULO` | `Modulo` | — | EN | Нет |
| `ABS` | `Absolute value` | — | EN | Нет |
| `NORMALIZE_FRACTION` | `Fraction form` | — | EN | Нет |

**Итого:** Все 22 правила используют **только английский (EN)** для `title`. Только `REDUCE_FRACTION` (в генераторе `pushReduceFraction`) имеет `description` — тоже на английском.

### Проверка в тестах:
- `steps.test.ts` проверяет `steps[0]!.explanation.title === 'Common denominator'` (EN)
- `matrix-contract.test.ts` проверяет `gcd`, `divisor`, `ruleId`, `stepType` — **не проверяет** `explanation.title`
- `no-reduce-contract.test.ts` проверяет отсутствие шага — **не проверяет** `explanation`
- `steps.test.ts` проверяет наличие `explanation.title.length > 0` — не проверяет конкретное значение языка

### Язык в `mathCommands.ts` (UI палитра):
Все `name` полей в `mathCommands.ts` — **на русском** (например: `'Дробь'`, `'Квадратный корень'`, `'Сложение и вычитание дробей'`, `'Плюс'`, `'Модуль'`, `'Синус'`, `'Конструкторы'`).

---

## 2. Решение

**`explanation.title` и `explanation.description` для всех шагов (включая `REDUCE_FRACTION`) — на английском (EN).**

---

## 3. Обоснование

1. **Текущая реализация уже использует EN** — все 22 правила в `explanationFor()` и генератор `pushReduceFraction()` возвращают `title` и `description` на английском. Это не требует изменений кода.

2. **Тесты ожидают EN** — `steps.test.ts` явно проверяет `'Common denominator'` (EN). Смена на RU сломала бы этот тест.

3. **`rule` и `ruleId` — стабильные технические идентификаторы (EN)** — `explanation.title` — человекочитаемое поле для отображения. В текущей архитектуре `explanation` отделена от `rule` именно для локализации (см. комментарий в `types.ts`: *"Rule-level texts are English-only by design"* и *"so localization can be added later without touching the engine logic"*). Выбор EN как базового языка соответствует этому дизайну.

4. **Совместимость с Этапом 6.5** — задача 6.5 («объяснение, почему числитель и знаменатель делятся на одно число») будет расширять `explanation.description` для `REDUCE_FRACTION`. Начальный текст на EN позволяет добавить RU через i18n-слой позже без переписывания генератора.

5. **Совместимость с Этапом 7** — `TransitionMatcher` на Backend работает с `rule`/`ruleId` (стабильные EN-идентификаторы), не с `explanation.title`. Язык `explanation` не влияет на проверку.

6. **Разделение ответственности** — палитра (`mathCommands.ts`) — это UI-слой с русскими названиями для пользователей. `explanation` в Math Engine — это данные для рендеринга объяснений; базовый язык EN соответствует практике «API на английском, UI локализуется отдельно».

---

## 4. Последствия

### Что **не меняется**:
- `rule` (enum `CalculationRule`) — остаётся EN-идентификаторами (`REDUCE_FRACTION`, `ADD_FRACTIONS`, ...)
- `ruleId` (string) — остаётся стабильными EN-идентификаторами, совпадающими с `rule`
- `stepType` — enum `StepType` (`reduction`, `transformation`, `conversion`)
- `numeratorOperation` / `denominatorOperation` — enum `NumeratorDenominatorOperation` (`divide_by_gcd`)
- Поля `gcd`, `divisor` (string) — не зависят от языка
- Контракт 3.1 (поля `CalculationStep`) — не меняется, только уточняется язык значений `explanation`

### Что **требует изменений, если язык будет сменён на RU** (не применяется, так как решение — оставить EN):
- `steps.test.ts`: строка 188 — `'Common denominator'` → `'Общий знаменатель'`
- `steps.ts`: все 22 возврата в `explanationFor()` + генератор `pushReduceFraction()` — перевод title/description на RU
- Потенциально: `mathAnswerView.ts` (`annotatedFractionLatex` использует `EXPLANATION_ACCENT_COLOR` но не тексты) — не затрагивается

**С текущим решением (EN) — никаких изменений кода не требуется.**

---

## 5. Противоречия с 1.8 / addendum

**Противоречий не найдено.**  
- `docs/spec/task-3-1-step-contract.md` §4: *"explanation.title: English-only by design"* — прямо подтверждает решение.
- `docs/audit/task-1-8-addendum.md` — не регламентирует язык `explanation`.
- `docs/spec/task-3-report.md` — не указывает язык, оставляет открытым для Этапа 6.5.

---

## 6. Что осталось открытым

1. **Локализация (RU) для UI** — когда будет добавлена (Этап 6.5+), потребуется i18n-слой, мапящий `rule`/`ruleId` → локализованные строки. Поля `explanation.title/description` в Engine останутся базовыми (EN) или будут вычисляться на лету через i18n.

2. **`explanation.description` для остальных шагов** — сейчас только у `REDUCE_FRACTION` (в `pushReduceFraction`). Для `COMMON_DENOMINATOR`, `ADD_FRACTIONS` и др. `description` отсутствует. Заполнение их — задача Этапа 6.5.

3. **Согласование с `mathCommands.ts`** — палитра использует RU `name`, Engine использует EN `explanation.title`. Это нормально для разделения UI / Data, но при генерации «Пошагового объяснения» (Этап 6.5) потребуется маппинг `ruleId` → RU-текст.

---

**Примечание:** Документ создан в режиме «только чтение». Код не изменялся. Тесты не запускались (текущее состояние зафиксировано по статическому анализу).

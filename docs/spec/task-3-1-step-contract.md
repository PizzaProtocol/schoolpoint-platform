# Этап 3.1 — Контракт шага сокращения дробей (REDUCE_FRACTION)

Дата: 2025-02-14  
Основано на: `docs/spec/task-2-fraction-reduction-spec.md` §7.2

---

## 1. Обязательные поля (обновлённый CalculationStep)

Следующие поля добавляются к существующему `CalculationStep` в `frontend/src/features/lesson-editor/model/math-engine/types.ts`.

| Поле | Тип | Обязательное | Источник | Примечание |
|---|---|---|---|---|
| `id` | string | ✅ | существующее | `step-{counter}-{index}` |
| `rule` | CalculationRule | ✅ | существующее | `REDUCE_FRACTION` |
| `ruleId` | string | ✅ | **новое** | Стабильный идентификатор: `"REDUCE_FRACTION"` |
| `stepType` | StepType | ✅ | **новое** | `"reduction"` (enum: `reduction \| transformation \| conversion`) |
| `isIntermediate` | boolean | ✅ | **новое** | `true` если есть последующие шаги, иначе `false` |
| `before` | MathNode | ✅ | существующее | AST до сокращения |
| `after` | MathNode | ✅ | существующее | AST после сокращения |
| `latex` | string | ✅ | существующее | рендер `after` через `rationalToLatex` |
| `gcd` | string | ✅ | **новое** | НОД как строка (для произвольной точности) |
| `divisor` | string | ✅ | **новое** | = `gcd` (для педагогики: «на что сократили») |
| `explanation` | StepExplanation | ✅ | существующее | см. ниже |
| `numeratorOperation` | NumeratorDenominatorOperation | ✅ | **новое** | `"divide_by_gcd"` |
| `denominatorOperation` | NumeratorDenominatorOperation | ✅ | **новое** | `"divide_by_gcd"` |

## 2. Опциональные поля

| Поле | Тип | Обязательное | Примечание |
|---|---|---|---|
| `explanation.description` | string | ❌ | детали: делитель, значения до/после |
| `position` | number | ❌ | порядковый номер шага (для отладки) |

## 3. Новые типы

```typescript
/** Классификация шага для внешнего контракта. */
export type StepType = 'reduction' | 'transformation' | 'conversion';

/** Операции над числителем/знаменателем в шаге сокращения. */
export type NumeratorDenominatorOperation = 'divide_by_gcd';

/** Расширенное объяснение (поддержка локализации). */
export interface StepExplanation {
  title: string;           // локализованный заголовок (ru/en)
  description?: string;    // опционально: «Сократили на 3: 6/18 → 1/3»
}
```

## 4. Решение по типу `gcd`/`divisor`: **string**

**Обоснование:**
- Backend использует `BigInteger` (произвольная точность).
- Frontend использует `bigint` (произвольная точность).
- JSON не поддерживает `bigint` нативно — сериализация в `number` теряет точность для больших чисел.
- `string` сохраняет точное значение без потерь при передаче через API/DTO.
- При отображении в UI строка используется напрямую.

## 5. `explanation.title` — язык и формат

**Решение:** Английский (EN) как базовый, с поддержкой локализации через отдельный слой (не в Этапе 3).  
Значение для `REDUCE_FRACTION`: `"Reduce fraction"` (EN).  
Русский вариант добавляется через i18n в Этапе 6/позже.

## 6. `isIntermediate` — вычисление

Вычисляется **после** генерации всей последовательности шагов в `buildCalculationSteps`:
```typescript
steps.forEach((step, index) => {
  step.isIntermediate = index < steps.length - 1;
});
```
Для `REDUCE_FRACTION` — `true`, если после него есть `CONVERT_TO_INTEGER` или `CONVERT_TO_MIXED_NUMBER`; иначе `false` (если это последний шаг).

## 7. Совместимость с существующим кодом

- Существующие поля (`id`, `rule`, `before`, `after`, `latex`, `explanation`) **не меняются**.
- Новые поля добавляются как **optional** в интерфейсе для обратной совместимости с текущими потребителями (legacy `stepEvaluator.ts`, UI).
- При создании шага в `StepBuilder.push()` новые поля заполняются генератором (3.2).

## 8. Связь с Этапом 3.1 (внешний DTO)

Внутренний `CalculationStep` — основа для нейтрального DTO Этапа 3.1. Поля `ruleId`, `stepType`, `gcd`, `divisor`, `numeratorOperation`, `denominatorOperation`, `isIntermediate` переносятся 1:1 во внешний контракт. `schemaVersion` добавляется на уровне DTO-обёртки, не в самом шаге.

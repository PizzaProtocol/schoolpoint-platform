# Задача 5.2 — Критерий «нет склеивания шагов» (No Step Merging)

Дата: 2025-02-14  
Статус: **Черновик, требует подтверждения PO**

---

## 1. Проблема

В аудите 1.8 (раздел 6) зафиксировано: текущая реализация проверяет связность `before/after`, но **нет проверки**, что два педагогически разных преобразования не объединены в один шаг.

Пример нежелательного склеивания (гипотетический):
- Один шаг: `1/2 + 1/3 → 5/6` (правила `COMMON_DENOMINATOR` + `ADD_FRACTIONS` + `REDUCE_FRACTION` одновременно)
- Правильно: три отдельных шага с разными `rule`

---

## 2. Критерий «педагогически разного преобразования»

### Определение
Два преобразования считаются **педагогически разными**, если они соответствуют разным значениям `rule` (CalculationRule).

### Правила разделения (Must-Split)

| Правило | Не может быть объединено с | Обоснование |
|---|---|---|
| `REDUCE_FRACTION` | `ADD_FRACTIONS`, `SUBTRACT_FRACTIONS`, `MULTIPLY_FRACTIONS`, `DIVIDE_FRACTIONS`, `MULTIPLY`, `DIVIDE`, `ADD`, `SUBTRACT`, `COMMON_DENOMINATOR`, `ADD_NUMERATORS`, `SUBTRACT_NUMERATORS`, `CONVERT_TO_INTEGER`, `CONVERT_TO_MIXED_NUMBER`, `WRITE_AS_FRACTION`, `NORMALIZE_FRACTION` | Сокращение — отдельная педагогическая операция |
| `COMMON_DENOMINATOR` | `ADD_FRACTIONS`, `SUBTRACT_FRACTIONS`, `ADD_NUMERATORS`, `SUBTRACT_NUMERATORS` | Приведение к общему знаменателю — отдельный этап |
| `ADD_NUMERATORS` / `SUBTRACT_NUMERATORS` | `ADD_FRACTIONS` / `SUBTRACT_FRACTIONS` | Сложение числителей и сборка дроби — разные этапы |
| `MULTIPLY_FRACTIONS` | `MULTIPLY` | Перемножение числителей/знаменателей и финальный результат — разные этапы |
| `DIVIDE_FRACTIONS` | `DIVIDE` | Умножение на обратную и финальный результат — разные этапы |
| `WRITE_AS_FRACTION` | `MULTIPLY_FRACTIONS`, `DIVIDE_FRACTIONS` | Запись целого как дроби — подготовка к умножению/делению |

### Допустимые повторения (May-Repeat)

Два **подряд идущих** шага с **одинаковым** `rule` допустимы, если они применяются к **разным значениям**:

| Ситуация | Пример | Оценка |
|---|---|---|
| Два `REDUCE_FRACTION` для разных дробей | `((6/18) + (4/12)) → 1/3 + 1/3 → 2/3` → два `REDUCE_FRACTION` (6/18→1/3, 4/12→1/3) | ✅ Допустимо |
| Два `REDUCE_FRACTION` для одной дроби | `6/18 → 1/3` (два шага сокращения одной дроби) | ❌ Недопустимо (нарушает «сокращение за один шаг на полный НОД») |
| Два `CONVERT_TO_INTEGER` | Не встречается на практике | — |

---

## 3. Формальная проверка (алгоритм)

Для каждой сгенерированной последовательности `steps: CalculationStep[]`:

```typescript
function checkNoStepMerging(steps: CalculationStep[]): { ok: boolean; violations: string[] } {
  const violations: string[] = [];
  
  // 1. Каждый шаг имеет ровно одно rule (по конструкции типа — всегда true)
  // 2. Соседние шаги не должны иметь разные rule, которые по критерию нельзя объединять
  //    (но это проверяется на уровне генератора, а не постфактум)
  
  // 3. Проверка: нет двух подряд REDUCE_FRACTION для одного и того же значения
  for (let i = 1; i < steps.length; i++) {
    const prev = steps[i - 1];
    const curr = steps[i];
    
    if (prev.rule === 'REDUCE_FRACTION' && curr.rule === 'REDUCE_FRACTION') {
      // Проверяем, что before текущего ≠ before предыдущего
      // (структурное сравнение AST)
      if (nodesEqual(prev.before, curr.before)) {
        violations.push(`Два подряд REDUCE_FRACTION для одного значения: шаг ${i-1} и ${i}`);
      }
    }
  }
  
  return { ok: violations.length === 0, violations };
}
```

---

## 4. Тестовые случаи для верификации

### 5.2.1 — Основные сценарии (нет склеивания разных rule)

| Выражение | Ожидаемая последовательность rule | Проверка |
|---|---|---|
| `1/10 + 1/10` | `ADD_NUMERATORS` → `ADD_FRACTIONS` → `REDUCE_FRACTION` | 3 разных rule |
| `2/7 + 3/7` | `ADD_NUMERATORS` → `ADD_FRACTIONS` | 2 разных rule, нет REDUCE_FRACTION |
| `1/3 + 1/6` | `COMMON_DENOMINATOR` → `ADD_FRACTIONS` → `REDUCE_FRACTION` | 3 разных rule |
| `2/3 × 3/4` | `MULTIPLY_FRACTIONS` → `MULTIPLY` → `REDUCE_FRACTION` | 3 разных rule |
| `2/3 ÷ 4/5` | `DIVIDE_FRACTIONS` → `DIVIDE` → `REDUCE_FRACTION` | 3 разных rule |
| `5/4 + 3/4` | `ADD_NUMERATORS` → `ADD_FRACTIONS` → `CONVERT_TO_INTEGER` | 3 разных rule |
| `5/4` | `NORMALIZE_FRACTION` → `CONVERT_TO_MIXED_NUMBER` | 2 разных rule |
| `-6/18` | `DIVIDE_FRACTIONS` → `DIVIDE` → `REDUCE_FRACTION` | 3 разных rule |

### 5.2.2 — Проверка отсутствия дублей REDUCE_FRACTION для одного значения

| Выражение | Проверка |
|---|---|
| `1/10 + 1/10` | Один `REDUCE_FRACTION` (2/10 → 1/5) |
| `2/3 × 3/4` | Один `REDUCE_FRACTION` (6/12 → 1/2) |
| `3/12 + 1/12` | Один `REDUCE_FRACTION` (4/12 → 1/3) |
| `7/12 - 1/12` | Один `REDUCE_FRACTION` (6/12 → 1/2) |
| `2/3 ÷ 4/5` | Один `REDUCE_FRACTION` (10/12 → 5/6) |

### 5.2.3 — Допустимые повторы (разные значения)

| Выражение | Ожидаемое |
|---|---|
| `6/18 + 4/12` (если парсер поддерживает) | Два `REDUCE_FRACTION` для 6/18 и 4/12 — допустимо |

---

## 5. Статус и следующее действие

- [ ] Критерий зафиксирован в этом документе
- [ ] Тесты добавлены в `step-no-merge.test.ts` (новый файл)
- [ ] **Требуется подтверждение PO** по следующим пунктам:
  1. Допустимы ли два подряд `REDUCE_FRACTION` для разных дробей в одном выражении?
  2. Должен ли генератор явно запрещать склеивание, или достаточно постфактум тестов?
  3. Нужно ли добавлять runtime-проверку в `StepBuilder.finalizeSteps()`?

---

**Примечание:** Этот критерий — **новая функциональность** (не доработка). Он влияет на Этапы 5.2 и 8.4. Не блокирует задачи 5.1, 5.3–5.6.

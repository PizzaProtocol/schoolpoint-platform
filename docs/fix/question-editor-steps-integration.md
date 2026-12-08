# Question editor — интеграция CalculationStep[] в UI

Дата: 2025-02-14  
Статус: выполнено. Движок шагов переиспользуется, вычислительная логика не дублируется.

---

## 1. Где рендерится MathResultPanel и почему цепочки не было

`MathResultPanel` используется в lesson-editor:

- `frontend/src/features/lesson-editor/blocks/math/MathBlock.tsx` — `<MathResultPanel analysis={analysis} />`, то есть `showFullChain` остаётся `false`.

В редакторе вопросов (`/content/exercises/:exerciseId/edit`) фактически используется не `MathResultPanel`, а inline `MathAnswerAssist` внутри:

- `frontend/src/features/content-studio/exercises/components/QuestionComposer.tsx`.

Причина отсутствия цепочки: `MathAnswerAssist` рендерил только финальный результат («Вычислено: …») и кнопку «Использовать как ответ». Он не вызывал `CalculationChain`, хотя `MathAnalysis.evaluationState.originalAst` уже доступен.

---

## 2. Решение по блоку «ОБЪЯСНЕНИЕ»

Блок «ОБЪЯСНЕНИЕ» остаётся отдельной сохраняемой сущностью (`explanation: string`) и не перезаписывается автоматически.

Выбран неразрушающий вариант:

- при нажатии `=` и наличии шагов появляется кнопка **«Вставить шаги Примера N»**;
- кнопка формирует текст пошагового решения через существующий `buildStepsExplanationText(...)`;
- результат записывается в соответствующую секцию единственного поля `explanation` через `setExampleSection(...)`;
- авторский текст не заменяется;
- при изменении/удалении `=` устаревшая секция сбрасывается существующим lifecycle-механизмом.

Таким образом, объяснение явно связано с `CalculationStep[]`, но не затирает ручной текст преподавателя. Автоматическая запись при каждом `=` не включена намеренно: это destructive-поведение для уже написанного объяснения.

---

## 3. Что подключено

### Единый selector для CalculationStep[]

В `frontend/src/features/lesson-editor/model/math/mathAnswerView.ts` добавлен:

```ts
getCalculationSteps(analysis: MathAnalysis): CalculationStep[]
```

Он использует:

- `analysis.evaluationState.originalAst`;
- существующий `legacyToCore(...)`;
- существующий `buildCalculationSteps(...)`.

Новый evaluator/step engine не создавался.

### MathResultPanel

`FullChainView` теперь использует общий `getCalculationSteps(analysis)`. При `showFullChain={true}` отображаются:

- `math-result-full-chain`;
- `CalculationChain`;
- `StepRow`;
- RU-пояснения из `stepLocalization.ts`;
- `÷ 2` и `(НОД = 2)` для `REDUCE_FRACTION`.

### MathAnswerAssist в редакторе вопросов

В `QuestionComposer.tsx` под строкой «Вычислено: …» добавлен блок:

```tsx
<Box data-testid="math-computed-chain">
  <CalculationChain steps={getCalculationSteps(analysis)} />
</Box>
```

Аналогично обновлена extracted-реализация `question-editor/composer/components/panels/MathAnswerAssist.tsx`.

---

## 4. Изменённые файлы

| Файл | Изменение |
|---|---|
| `frontend/src/features/lesson-editor/model/math/mathAnswerView.ts` | Добавлен `getCalculationSteps` — единый view-selector над существующим core step engine. |
| `frontend/src/features/lesson-editor/blocks/math/MathResultPanel.tsx` | `FullChainView` переведён на `getCalculationSteps`; убрано локальное дублирование `legacyToCore/buildCalculationSteps`. |
| `frontend/src/features/content-studio/exercises/components/QuestionComposer.tsx` | В используемый `MathAnswerAssist` добавлен `CalculationChain` под финальным результатом. |
| `frontend/src/features/question-editor/composer/components/panels/MathAnswerAssist.tsx` | Та же интеграция для extracted/legacy композера. |
| `frontend/src/features/content-studio/exercises/components/MathCalculatedVsCorrectAnswer.test.tsx` | Добавлены интеграционные проверки цепочки, RU-пояснения и вставки шагов. |

`steps.ts`, `rational.ts`, `evaluator.ts`, `parser.ts` и контракт `CalculationStep` не изменялись.

---

## 5. Тесты

Добавлены проверки:

1. В редакторе вопросов для `1/10 + 1/10 =`:
   - отображается `calculation-chain`;
   - видны `÷ 2` и `(НОД = 2)`;
   - RU-пояснение: `Сократили на 2: 2/10 → 1/5`;
   - кнопка «Вставить шаги Примера 1» заполняет ОБЪЯСНЕНИЕ;
   - «Использовать как ответ» записывает `1/5` (финальное simplified-значение).

2. `MathResultPanel showFullChain={true}`:
   - рендерится `math-result-full-chain`;
   - внутри рендерится `calculation-chain`;
   - присутствуют `÷ 2`, `(НОД = 2)` и RU-пояснение сокращения.

Запуск:

```bash
npx vitest run \
  src/features/lesson-editor/model/math-engine/steps.test.ts \
  ... \
  src/features/content-studio/exercises/components/MathCalculatedVsCorrectAnswer.test.tsx \
  src/features/content-studio/exercises/components/QuestionComposer.test.tsx
```

Результат: **17 test files passed, 365 tests passed, 0 failed**.

---

## 6. «Использовать как ответ»

Кнопка продолжает использовать существующий `getMathFinalPayload(analysis)`:

- для `1/10 + 1/10` записывается финальное `1/5`, а не промежуточное unsimplified `2/10`;
- формат остаётся строкой (`correctAnswer` contract не менялся).

---

## 7. Что осталось открытым

1. Автоматическая запись шагов в ОБЪЯСНЕНИЕ при каждом `=` не включена: выбран неразрушающий ручной insert. Если требуется auto-fill, это отдельное продуктовое решение.
2. Скриншот браузера в рамках этой задачи не создавался; поведение подтверждено DOM-тестами, проверяющими те же элементы, тексты и действия.

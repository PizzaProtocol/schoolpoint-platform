# Проверка F-06 на текущем коде и канонической спецификации

## 1. Идентификация проверенных материалов

| Материал | Идентификация |
|---|---|
| Каноническая спецификация | `docs/specifications/expression-v1.md`, 544 строки, SHA-256 `814417cbe83887b4964d6301e568296b72b94254ab4873f925cb3e7b08007466` |
| Источник F-06 | `docs/audit/expression-v1-specification-review.md`, строки 83–89 |
| Режим проверки | Только чтение: исходники и спецификация читались, не изменялись; тесты и сборки не запускались |

## 2. Фактическая модель изменения `correctAnswer`

### 2.1. Ручной ввод

`EXPRESSION` входит в `DIRECT_ANSWER_TYPES`:

- `frontend/src/features/content-studio/exercises/components/questionPayload.ts:84` — `new Set(['NUMBER', 'SHORT_TEXT', 'EXPRESSION'])`;
- там же, строка 86 — `isDirectAnswerType`.

`AnswerPanel` определяет `isDirectAnswer` через этот набор:

- `frontend/src/features/question-editor/composer/components/panels/AnswerPanel.tsx:61` — `const isDirectAnswer = DIRECT_ANSWER_TYPES.has(questionType);`;
- строки 182–183 — ветка прямого ответа;
- строки 190–204 — `TextField` со значением `correctAnswer`;
- строка 193 — `onChange={(e) => onCorrectAnswerChange(e.target.value)}`.

Компонент вызывается из `QuestionComposer`:

- `frontend/src/features/question-editor/composer/QuestionComposer.tsx:1166–1172`;
- строка 1172 — `onCorrectAnswerChange={(v) => setState((p) => ({ ...p, correctAnswer: v }))}`.

Вывод: автор может напрямую вводить и изменять `correctAnswer` для `EXPRESSION`. Этот путь не вызывает обработчик «Использовать как ответ».

### 2.2. Действие «Использовать как ответ»

Вычисленное значение формируется в `MathAnswerAssist`:

- `frontend/src/features/question-editor/composer/components/panels/MathAnswerAssist.tsx:40–41` — `getMathFinalLatex(analysis)` и `getMathFinalPayload(analysis)`;
- строки 56–64 — кнопка «Использовать как ответ»;
- строка 60 — `onClick={() => onUseAsAnswer(payload)}`.

`getMathFinalPayload` определен в `frontend/src/features/lesson-editor/model/math/mathAnswerView.ts:79–84`: при `analysis.status === 'ok'` возвращает `formatRational(final.rational)`, иначе `analysis.display`.

Обработчик связывается в `QuestionComposer`:

- `frontend/src/features/question-editor/composer/QuestionComposer.tsx:642–648` — локальный wrapper;
- строки 1161–1164 — передача `onUseAsAnswer={handleUseComputedAsAnswer}`.

Фактическая запись в состояние выполняется в хуке:

- `frontend/src/features/question-editor/composer/hooks/useQuestionComposerState.ts:702–724`;
- строки 715–720 — для direct-answer типов выполняет `commitNextState(... correctAnswer: value ...)`;
- строка 724 — досрочный `return`, то есть placeholder-ветка для `EXPRESSION` в этом сценарии не используется.

Вывод: действие «Использовать как ответ» независимо записывает вычисленное значение в тот же самый `state.correctAnswer`, что и ручной ввод.

### 2.3. Повторное вычисление выражения

Повторное вычисление math-блока обновляет только анализ и производные UI-состояния:

- `frontend/src/features/question-editor/composer/components/canvas/BlockEditor.tsx:340–352` — `useMathStepEvaluation`, затем `onMathAnalysisChange` для `mathInsights`;
- `frontend/src/features/question-editor/composer/hooks/useMathInsights.ts:37–52` — обновление `mathInsights`;
- там же, строки 74–85 — вычисление `mathItems` из `contentBlocks` и `mathInsights`;
- строки 101–114 — эффект обновляет только `explanation`;
- `frontend/src/features/lesson-editor/blocks/math/useMathStepEvaluation.ts:81` — `analysis` вычисляется через `analyzeLatex`, строка 129 — возврат `{ analysis, anchored, evaluationState, pressEquals }`.

Построение payload не пересчитывает выражение и не изменяет состояние:

- `frontend/src/features/content-studio/exercises/components/questionPayload.ts:147–152` — `buildQuestionPayloadFields` объявлен чистым; `correctAnswer` читается как есть;
- там же, строки 31–40 — комментарий: математический механизм не запускается повторно; только явный клик записывает `correctAnswer`;
- строки 140–145 — direct answer path отправляет `state.correctAnswer.trim()`.

Поиск прямых присваиваний `correctAnswer` в composer показывает только:

- инициализацию/сброс состояния;
- restoration из сохранённой correct-опции;
- ручной ввод через `QuestionComposer.tsx:1172`;
- явное действие через `useQuestionComposerState.ts:719`.

Вывод: повторное вычисление выражения само по себе не перезаписывает уже установленный `correctAnswer`. Эта часть исходного [ФАКТ] в §2.1 верна.

### 2.4. Два источника и их независимость

Ручной ввод и действие «Использовать как ответ» — два независимых механизма записи одного и того же поля состояния:

- ручной путь: `AnswerPanel TextField onChange` → `setState(... correctAnswer: v)`;
- расчётный путь: math analysis → `getMathFinalPayload` → кнопка → `handleUseComputedAsAnswer` → `commitNextState(... correctAnswer: value)`.

Ни один из этих обработчиков не вызывает другой. Поэтому «только явное действие» не соответствует текущему коду.

## 3. Проверка пунктов F-06

| Пункт F-06 | Результат | Факты |
|---|---|---|
| Автор может редактировать `correctAnswer` напрямую в `TextField` | Подтверждено | `AnswerPanel.tsx:190–193`, `QuestionComposer.tsx:1172`; `EXPRESSION` входит в direct-answer set, `questionPayload.ts:84` |
| Повторное вычисление не перезаписывает ответ | Подтверждено как отдельный факт | `BlockEditor.tsx:340–352`, `useMathInsights.ts:37–52,74–85,101–114`, `questionPayload.ts:147–152` |
| Утверждение «только явное действие» неверно | Подтверждено | §2.1, строка 58; противоречит коду и строке 68 спецификации |
| Ручной ввод и явное действие — два источника | Подтверждено | Два независимых обработчика записывают `state.correctAnswer` |
| Следствие F-06: нормализация не покроет ручной ввод | Подтверждено на уровне текущей спецификации | §2.1, строка 68; §6.3, строки 284–289; §11.1, строка 433 |

## 4. Актуальные формулировки спецификации

### §2.1

Строка 58:

> | Источник значения | Только явное действие «Использовать как ответ»; ре-вычисление не перезаписывает ответ | ...

Строка 68:

> **[ФАКТ]** Фактический формат строки не зафиксирован: пользователь может вручную ввести `x^2`, `1/0`, `12/2024` или произвольный текст, и он будет сохранён, если непустой.

Строка 73:

> 3. два разных источника значения (расчётный и ручной текст) дают разные формы (`3/2` и `1.5`);

Таким образом, внутри §2.1 уже существует внутреннее противоречие: строка 58 утверждает «только явное действие», а строки 68 и 73 прямо признают ручной текст вторым источником.

### §11.1

Строка 433:

> Требуется решение, нормализовать ли ручной ввод в composer (изменение frontend — вне scope); ...

§11.1 не повторяет ошибочного «только», но и не фиксирует полную модель источников значения. Он лишь указывает открытый вопрос про нормализацию ручного ввода.

### §6.3

Строка 284 фиксирует текущую frontend-валидацию как «только непустота», строка 289 прямо отмечает, что перенос канонизации в authoring для ручного ввода требует отдельного решения. Это подтверждает последствие F-06.

## 5. Обнаруженные дефекты

1. Основной дефект F-06 подтверждён: формулировка §2.1, строка 58, неверно ограничивает источник `correctAnswer` только явным действием.
2. Дополнительная неточность в неканоническом комментарии исходного кода: `AnswerPanel.tsx:182` называет ветку «NUMBER, SHORT_TEXT», хотя использование `DIRECT_ANSWER_TYPES` означает, что ветка применяется и к `EXPRESSION`. На поведение это не влияет, но комментарий устарел.
3. Код не содержит автоматической перезаписи `correctAnswer` при пересчёте; эту часть утверждения §2.1 сохранять следует.

## 6. Вердикт

**ISSUE CONFIRMED**

F-06 подтверждён: текущий код имеет два независимых источника `correctAnswer` — ручной ввод и явное действие «Использовать как ответ» — а каноническая спецификация §2.1, строка 58, по-прежнему утверждает обратное. Часть формулировки про отсутствие автоматической перезаписи при повторном вычислении верна и должна быть сохранена при исправлении.

## 7. Рекомендация по формулировке спецификации

Для §2.1, строка 58, рекомендуется заменить:

> Только явное действие «Использовать как ответ»; ре-вычисление не перезаписывает ответ

на фактическую формулировку:

> Два независимых источника значения: ручной ввод в `AnswerPanel` и явное действие «Использовать как ответ»; повторное вычисление математического выражения не перезаписывает уже установленный `correctAnswer`.

Эта рекомендация не является продуктовым решением и не меняет правила нормализации ручного ввода; она только исправляет фактическое описание текущего кода.

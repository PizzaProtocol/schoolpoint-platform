# BlockEditor LaTeX Autocomplete Fix Report

> **Статус: `IMPLEMENTED / NOT FULLY VERIFIED`**
>
> Реализация внесена, но независимая проверка выбора мышью и Enter в реальном
> браузере ещё не выполнена. Результаты jsdom/unit-тестов не считаются
> доказательством реального браузерного поведения. До прохождения
> Playwright-сценариев в Chromium этот отчёт не является окончательной
> приёмкой.

## Problem
LaTeX autocomplete in Question Editor's BlockEditor was not working:
- Typing `\` did not show command suggestions
- Commands like `\frac`, `\sqrt` could not be selected
- Preview showed `\` in red color

## Root Cause Analysis
The autocomplete chain was broken at multiple points:

1. **Event handlers not reaching input element**: `onSelect`, `onKeyDown`, `onKeyUp`, `onClick` were passed directly on MUI TextField instead of via `inputProps` (required in MUI v6 to forward to underlying `<input>`)

2. **Missing `aria-label` on input**: Accessibility attribute was on wrapper div instead of input element

3. **Autocomplete not triggered on typing**: `syncAutocomplete` was not called in `onChange`, so typing `\frac` didn't detect the command token

4. **Test environment guards missing**: `el.value === undefined` checks missing in `syncAutocomplete`, `syncMathCursor`, `acceptSuggestion`

## Fix Applied
**File**: `frontend/src/features/question-editor/composer/components/canvas/BlockEditor.tsx`

### Changes:
1. **Event handlers via `inputProps`** (lines 608-614):
   ```tsx
   inputProps={{
     onKeyDown: handleKeyDown,
     onKeyUp: handleMathKeyUp,
     onClick: syncMathCaret,
     onSelect: syncMathCaret,
     'aria-label': 'Математическое выражение (LaTeX)',
   }}
   ```

2. **Autocomplete trigger on change** (line 604):
   ```tsx
   onChange={(e) => {
     // ... existing code
     syncAutocomplete(e.target);
   }}
   ```

3. **Undefined value guards** in:
   - `syncAutocomplete` (line 394): `if (el == null || el.value === undefined) return;`
   - `syncMathCursor` (line 344): `if (el && el.value !== undefined) ...`
   - `acceptSuggestion` (line 453): `if (el == null || suggestion == null || el.value === undefined) return;`
   - `useEffect` for focus (line 335): Added `el.value !== undefined` check

## Verification
**Статус: `IMPLEMENTED / NOT FULLY VERIFIED`.**

Ранее полученный результат jsdom-тестов (`4/6`) является историческим и не
является подтверждением реального браузерного поведения. Причины падения двух
сценариев в jsdom не доказаны и не должны использоваться как основание для
приёмки.

Для закрытия проверки требуются отдельные Playwright-сценарии в Chromium:
- Enter при открытом списке подсказок;
- реальный pointer-клик по подсказке (`mousedown` → `mouseup` → `click`) с
  восстановлением фокуса и каретки.

## Scenarios To Verify In A Real Browser
1. **Type `\`** → autocomplete list appears
2. **Type `\fr`** → list filters to `\frac` commands
3. **Type `\sq`** → list shows `\sqrt{}` as first option
4. **Press Escape** → list closes, editor stays focused
5. **Continue typing** → autocomplete re-triggers correctly

## Implementation Matches
The fix follows the exact same pattern as `frontend/src/features/lesson-editor/blocks/math/MathBlock.tsx` which has working autocomplete:
- `inputProps` for native input events
- `syncAutocomplete` called on `onChange` and `onSelect`
- `detectCommandToken` + `autocompleteMathCommands` for suggestions
- `acceptSuggestion` with `replaceCommandToken` for commit
- `MathAutocomplete` portal component for rendering

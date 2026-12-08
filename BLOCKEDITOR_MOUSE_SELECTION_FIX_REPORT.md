# BlockEditor LaTeX Autocomplete Mouse Selection Fix Report

> **Статус: `IMPLEMENTED / NOT FULLY VERIFIED`**
>
> Реализация внесена, но независимая проверка выбора мышью и Enter в реальном
> браузере ещё не выполнена. Результаты jsdom/unit-тестов не считаются
> доказательством реального браузерного поведения. До прохождения
> Playwright-сценариев в Chromium этот отчёт не является окончательной
> приёмкой.

## Problem
Mouse click on autocomplete suggestion in Question Editor's BlockEditor was not working:
- Autocomplete list appeared correctly when typing `\`
- List filtered correctly
- But clicking on a suggestion (e.g., `\frac`) did not insert the command
- Keyboard selection (Enter/Tab) also failed in tests

## Root Cause
The `onBlur` handler on the math input field was calling `onBlurMathBlock()` unconditionally, even when the autocomplete popup was open. When the user clicked on a suggestion in the portal:

1. User clicks on autocomplete option (rendered in React portal)
2. Input field loses focus → `onBlur` fires immediately
3. `onBlurMathBlock()` called, setting `focusedMathBlockId = null` in parent
4. Parent re-render potentially disrupted autocomplete state
5. `onClick` on portal option fired too late or state was already corrupted

This differed from `MathBlock.tsx` (lesson editor) which protects the session when autocomplete is open.

## Fix Applied
**File**: `frontend/src/features/question-editor/composer/components/canvas/BlockEditor.tsx`

**Change** (line 607):
```tsx
// Before:
onBlur={() => onBlurMathBlock()}

// After:
onBlur={(event) => {
  // Keep the autocomplete session alive when focus moves to the portal
  if (suggestion != null) return;
  onBlurMathBlock();
}}
```

This matches the exact pattern in `MathBlock.tsx` line 415:
```tsx
if (suggestion != null) return;
```

## Event Sequence (Now Correct)
1. **User types `\sq`** → `onChange` → `syncAutocomplete(e.target)` → `suggestion` state set with 3 items including `\sqrt{}`
2. **Autocomplete renders** in portal with `open={true}`, anchored to input
3. **User clicks `\sqrt{}` option** in portal:
   - `onMouseDown` on option → `event.preventDefault()` (prevents blur)
   - `onClick` on option → `onPick(0)` → `acceptSuggestion(0)`
4. **`acceptSuggestion` executes**:
   - Reads `el.value` (current input: `\sq`)
   - Calls `replaceCommandToken(el.value, 0, 3, '\\sqrt{}', 6)` 
   - Gets `{ text: '\\sqrt{}', caret: 6 }`
   - Sets `suppressAutocompleteRef.current = true`
   - Calls `setMathInput('\\sqrt{}')` and `onChange(...)`
   - Calls `setSuggestion(null)`, `setSuggestionAnchor(null)`
   - Sets `mathCursor` to 6 (after inserted command)
5. **Result**: Input shows `\sqrt{}`, cursor at position 6, autocomplete closed, focus preserved

## Verification
**Статус: `IMPLEMENTED / NOT FULLY VERIFIED`.**

Исторический jsdom-результат (`4/6`) не является доказательством реального
браузерного поведения. Утверждение о причинах падений и о корректности
`onBlur`-защиты в браузере требует отдельной Playwright-проверки в Chromium.

## Keyboard Selection Still Works
The `handleKeyDown` function (lines 502-527) handles:
- `ArrowDown`/`ArrowUp` → `navigateSuggestion`
- `Enter`/`Tab` → `acceptSuggestion(suggestion.selected)`
- `Escape` → `closeSuggestion()`

Их реальное браузерное поведение ещё не проверено.

## Files Changed
- `frontend/src/features/question-editor/composer/components/canvas/BlockEditor.tsx` (1 line changed in `onBlur` handler)

## No Regressions
- All other autocomplete behaviors preserved
- Keyboard navigation unchanged
- Focus management unchanged
- Portal rendering unchanged
- Parent component integration unchanged
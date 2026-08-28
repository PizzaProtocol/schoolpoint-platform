# Math Editor

## Current Implementation

### MathBlock (`blocks/math/MathBlock.tsx`, 496 lines)

Dual-mode component:
- **Edit mode:** LaTeX TextField + live KaTeX preview + command reference popover + inline autocomplete
- **Preview mode:** KaTeX-rendered equation (click to enter edit mode)

Every keystroke commits `latex` directly to the store. Canvas double-click opens with caret at END. Tab cycles through insertionPlaceholders (tab stops from autocomplete).

### KaTeX Rendering

```ts
katex.renderToString(latex, { throwOnError: false, displayMode })
```

Single render path for all LaTeX strings. Degrades gracefully on parse errors.

### Math Commands Registry (`mathCommands.ts`, 434 lines)

12 categories of school-relevant LaTeX commands:
1. Powers & Indices
2. Fractions (with tab stops)
3. Roots
4. Fractional Powers
5. Brackets
6. Operators
7. Greek letters (12 lowercase + 5 uppercase)
8. Math symbols
9. Sum & Product with bounds
10. Logical symbols
11. Geometry symbols
12. Functions

Key functions:
- `searchMathCommands(query)` — full-text search
- `autocompleteMathCommands(query, limit=8)` — prefix filter
- `insertCommandAtCursor(text, start, end, command)` — insert at caret/selection
- `detectCommandToken(value, caret)` — detects `\letters` token at caret

### Math Autocomplete (`MathAutocomplete.tsx`)

Portaled Popover anchored to formula input. Shows up to 8 matching commands with KaTeX preview. Keyboard: ArrowUp/Down navigate, Enter/Tab commit, Escape closes.

### Smart Math Detection (`mathDetector.ts`, 509 lines)

Advisory detector that determines if selected text resembles a math expression. Uses structural analysis (tokenize → validate grammar → compute confidence).

Supported patterns: arithmetic, equations, comparisons, powers, grouping, implicit multiplication.

False positive guards: phone prefixes, dates, programming names (C++, C#), multi-letter words, emails/URLs.

Confidence scoring: Equations (0.9) > Comparisons (0.85) > Powers (0.75) > Parentheses (0.7) > Multi-operator (0.65) > Single operator (0.55-0.6) > Implicit mul (0.55).

### Text-to-Math Conversion (`mathExpression.ts`, ~500 lines)

Parser that converts plain-text math to minimal LaTeX. Normalizes: x → \times, ÷ → \div, ^n → ^{n}, <= → \leq. Never evaluates (teachers may write intentionally wrong equations).

### Store Action: `convertTextToMath`

1. Splits source TEXT block at selection
2. Creates MATH block with LaTeX
3. Handles inline vs paragraph merge modes
4. Single transaction (one revision bump, one autosave)

## Known Issues

- Text → Math conversion was recently fixed (mergeBefore/mergeAfter parameters added).
- Regression tests exist in editorStore.test.ts for partial conversion scenarios.

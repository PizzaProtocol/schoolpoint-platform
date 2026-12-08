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

### Math Commands Registry (`mathCommands.ts`, 456 lines)

15 categories of school-relevant LaTeX commands:
1. Powers & Indices
2. Annotations over/under (`\overset`, `\underset`, with tab stops)
3. Fractions (with tab stops)
4. Roots
5. Fractional Powers
6. Brackets
7. Operators
8. Greek letters (12 lowercase + 5 uppercase)
9. Math symbols
10. Sum & Product with bounds
11. Logical symbols
12. Geometry symbols
13. Functions
14. Absolute value
15. Worked formula examples

`\overset` / `\underset` are the commenting tool for step explanations: the
teacher writes `\overset{сокращаем}{\frac{2}{4}}` as a regular formula block,
so the annotation is stored, previewed and rendered as part of the same LaTeX
string — no separate annotation layer. Both are KaTeX-verified through the
registry test (`mathCommands.test.ts` renders every `preview` with
`throwOnError: true`).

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

### SchoolPoint Math Engine (`model/math-engine/`, framework-agnostic)

Independent TypeScript core with no React/UI/browser imports (pure
`Input → Parser → AST → Exact Evaluator → Step Engine → MathEvaluationResult`):

```text
evaluateExpression('10/2 + 10/2')
  → { ok, input, normalizedExpression, ast, result: { n: 20n, d: 2n }, steps, error }
```

- **Files**: `types.ts` (AST, `Rational {n: bigint, d: bigint}`, `CalculationRule`,
  `CalculationStep {id, rule, before, after, latex, explanation}`, `MathError`,
  `MathEvaluationResult`), `fractionSolution.ts` (`describeFractionAddSub` —
  presentation-only textbook values for fraction add/subtract: common
  denominator, additional multipliers, scaled numerators, as-written operand
  LaTeX; `null` for every other shape; the step sequence itself is untouched),
  `rational.ts` (exact bigint ops: add/subtract/multiply/
  divide/reduce/compare/equals/isInteger/toMixedNumber; results stay unsimplified),
  `parser.ts` (plain-text `+ - * / × ÷ −`, parens, unary, exact decimals, precedence,
  structured errors `INVALID_EXPRESSION/UNEXPECTED_TOKEN/MISSING_OPERAND/
  MISSING_PARENTHESIS/INVALID_FRACTION/DIVISION_BY_ZERO/UNSUPPORTED_OPERATION`;
  guards `MAX_EXPRESSION_LENGTH=1000`, `MAX_AST_DEPTH=64`), `latexAdapter.ts`
  (legacy LaTeX AST → engine AST, duck-typed, no reverse import), `evaluator.ts`
  (recursive exact evaluation incl. left-assoc chain regroup, never `NaN`),
  `steps.ts` (rules `ADD/SUBTRACT/MULTIPLY/DIVIDE`, `ADD|SUBTRACT|MULTIPLY|
  DIVIDE_FRACTIONS`, `COMMON_DENOMINATOR`, `ADD|SUBTRACT_NUMERATORS`,
  `REDUCE_FRACTION`, `CONVERT_TO_INTEGER`, `CONVERT_TO_MIXED_NUMBER`,
  `NORMALIZE_FRACTION`, `WRITE_AS_FRACTION`; cap `MAX_STEPS=64`), `format.ts` (LaTeX/display strings
  for the existing KaTeX path), `engine.ts` (`evaluateExpression`,
  `evaluateLegacyAst`).
- **Compat layer** (`model/math/` keeps its public API): `evaluator.ts` delegates
  to the core and converts bigint→number at the boundary (safe-integer range,
  else `non-finite`); `stepEvaluator.ts` maps structured steps to the established
  `{latex, phase, rational?, description?}` contract (byte-identical step latex);
  `rationalLatex.ts` accepts both Rational shapes; `index.ts` re-exports
  `evaluateExpression`/`evaluateLegacyAst` plus engine types. `mathAst.ts`,
  `latexParser.ts`, `equalsGate.ts`, `evaluationGate.ts`, `mathEngine.ts`,
  `MathBlock`, `MathResultPanel`, `QuestionComposer` are unchanged.
- **No duplication**: the old inline evaluator/step math was replaced by
  delegation — a single exact evaluator and a single step engine remain.
- **Known spec deviation**: the task text lists `1/2 - 1/3 → -1/6`; the correct
  value is `+1/6` (verified arithmetically), which is what the engine returns
  and tests assert. Unary `+` is accepted (matches `latexParser` convention).
- **Known limitation v1**: 4+-deep division chains (e.g. `1/2/3/4/5`) group
  pairwise left-associatively; legacy accidental grouping for such degenerate
  inputs is not replicated. Huge LaTeX integers are truncated to safe range at
  the legacy boundary only (the core parser itself is bigint-exact).

### `integer × fraction` / `fraction × integer` (`WRITE_AS_FRACTION`)

Both operand orders are taught as ONE order-symmetric algorithm inside
`buildMultiplySteps`: when exactly one operand is a fraction and the other a
bare integer, a `WRITE_AS_FRACTION` step writes the integer as `n/1`, and the
existing fraction × fraction path then produces the school sequence
`3 × 2/9` → `3/1` → `\frac{3\times2}{1\times9}` → `6/9` → `2/3` (and
`2/9 × 3` → `3/1` → `\frac{2\times3}{9\times1}` → `6/9` → `2/3`).
Intermediate values stay exact and unsimplified — `6/9` is reduced only by the
explicit `REDUCE_FRACTION` step.

`×` and `/` share one precedence level, so an unparenthesized `3 × 2/9` parses
as a division with a multiplied numerator and would otherwise be explained as
«multiply by reciprocal» (`(3\times2)\times\frac{1}{9}`). `integerTimesFractionRoot`
therefore rebuilds that ONE shape as `3 × (2/9)` before the divide builder
runs. This is a step-level rewrite, not a parser change: the parser's
precedence is untouched, and the rewrite is value-equivalent. It is
deliberately narrow —

- the first factor must be a bare integer, so `2 × 3 × 4 / 5` and
  `(1 + 2) × 3/4` keep the existing divide path (real grouping decisions);
- the multiplied numerator must NOT be parenthesized, so `(3 × 2)/9` stays the
  division the author asked for;
- `1/2 ÷ 3/4` and every other division keep `DIVIDE_FRACTIONS`.

Computed results, `getMathFinalPayload` (`correctAnswer` path) and the «Использовать
как ответ» value are unchanged — only the teaching steps differ.

### Fraction micro-step cycle (`mathAnswerView.buildStepsExplanationText`)

Fraction add/subtract with different denominators inserts the full school
cycle — `Исходное выражение` → `Находим наименьший общий знаменатель`
(`\text{НОЗ}(3, 2) = 6`) → `Дополнительные множители` (SHORT accent-colored
backslash tick strictly ABOVE the numerator, e.g.
`\frac{\overset{{\color{#4ADE80}\overset{2}{\backslash}}}{2}}{3}` —
the numerator digit is the base of an outer `\overset`, the school-slant
`\backslash` (mirror of `/`) floats over it with the multiplier digit
stacked above the tick, so the mark can never read as a power/index;
KaTeX's overset sizing keeps the tick compact; denominator stays clean;
color = `EXPLANATION_ACCENT_COLOR` = brand `--accent-primary`) →
`Приводим к общему знаменателю` (engine `COMMON_DENOMINATOR` LaTeX) →
`Вычисляем числители` → `Складываем/Вычитаем числители` (single bar) →
engine rest (combined result, reduction, mixed number). Data comes from
`EvaluationState.fractionAddSub` (operand denominators, safe numbers at the
legacy boundary) plus engine step LaTeX addressed by the additive
`StepRepresentation.rule` field. Equal denominators use a separate textbook
cycle: state that denominators match, show the numerator operation, the
resulting fraction, and reduction when present. Reduction displays the
original and simplified stacked fractions with the divisor annotated above
the equality sign (`\stackrel{:n}{=}`). Other operations and
non-fractions use one left-aligned equality chain (`Пошаговое решение:` +
original + each step formula).
Formula blocks in the explanation editor are left-aligned and scroll
horizontally when the expression exceeds the available width. No custom LaTeX
macros — stored strings stay portable across every KaTeX path.

Per-block controls float as a hover overlay (`BLOCK_CONTROLS_SX`), falling
back to a static wrapped line on touch devices (`hover: none`).

### Fraction constructor templates (`mathCommands.ts`)

Category `Сложение и вычитание дробей`: `Общий знаменатель (НОЗ)`,
`Дополнительные множители` (same above-numerator accent mark as the generator,
6 Tab stops),
`Приведение к общему знаменателю`, `Сумма/Разность числителей` (holed
insertions with Tab stops; `command` holds the concrete reference example).
Available through the existing autocomplete + command-reference popover;
previews are KaTeX-verified by the registry test like every other entry.

### Evaluable Expressions (`model/math/`, frontend-only)

Structured compute model, separate from LaTeX rendering:

```text
latex → equalsGate → parse (latexParser) → AST (mathAst) → evaluate (evaluator)
```

- **Explicit-`=` gate** (`equalsGate.ts`, single source of truth): result UI appears
  only when the expression contains `=`; the part before the first `=` is evaluated.
  No `=` → `awaiting-equals` status → `MathResultPanel` renders nothing (formula only).
  `=` gates DISPLAY, never assignment.
- **Separation invariant**: `calculatedResult !== correctAnswer`. The only path from
  result to answer is the explicit «Использовать как ответ» click
  (`handleUseComputedAsAnswer` in `QuestionComposer.tsx`); re-evaluation never overwrites
  an existing answer. Panel shows `storedAnswer` factually: `✓ Ответ назначен: X` on match,
  `Ответ: Y` on divergence.
- Constructor toolbar includes an `=` tool («Равно — показать результат»).
  No backend involvement.
- **Unsimplified rational results** (`evaluator.ts`): evaluation keeps exact
  integer numerator/denominator pairs — `10/2 + 10/2 → 20/2` (same denominators
  add as `(a+c)/b`), `1/2 + 1/3 → 5/6`, `2/3 × 3/4 → 6/12`, `1/2 ÷ 3/4 → 4/6`.
  No reduction is applied (a `Normalizer`, e.g. `20/2 → 10`, is a separate future
  iteration). Decimals are desugared exactly in the parser (`0.5 → 5/10`), so no
  floating-point is involved. `MathAnalysis` carries both `rational {n, d}` and
  numeric `value` (`n/d`).
- **Result display** (`rationalLatex.ts` + `MathResultPanel.tsx`): the visual result
  is derived from the Rational only — `d === 1` renders the integer (`5`),
  otherwise `\frac{n}{d}` through the existing KaTeX wrapper (`renderLatex`),
  so `{20,2}` shows a real fraction, never plain text `20/2` and never the
  numeric `value` (`10`). Text `display` (`"20/2"`) remains the correctAnswer
  payload and the assigned-state comparison key.

### Correct-answer display (CANONICAL VALUE ≠ DISPLAY VALUE)

The composer «Правильный ответ» field (`AnswerPanel` in
`exercises/components/QuestionComposer.tsx`) is a plain `TextField` over the
canonical string, so a stored fraction used to leak into the UI as literal
`7/6` while every other math surface used the renderer. The presentation layer
now derives a view of that string and nothing else:

- `canonicalAnswerToLatex` (`model/math/rationalLatex.ts`) maps the canonical
  answer text to display LaTeX by delegating to the existing `rationalToLatex`
  — integer/decimal as itself, `n/d` → `\frac{n}{d}` (unsimplified, sign
  outside), `w n/d` → the engine's own mixed view (`1\frac{1}{6}`), existing
  LaTeX (`\frac{7}{6}`, `$…$`) passed through verbatim, and `null` for
  anything unrenderable (empty, `7/0`, `Москва`) so plain text remains. All
  arithmetic is `bigint`; a rational is never turned into a JS `number`.
- `MathAnswerDisplay` (`exercises/components/MathAnswerDisplay.tsx`) renders it
  through `renderLatex` — the same single KaTeX path as the editor, the
  computed result and the step solution. No second renderer, no CSS fraction,
  no new dependency.
- EDIT vs DISPLAY are two states of the SAME field: the `TextField` stays
  mounted and keeps owning `correctAnswer`; the KaTeX plate is laid over it
  only while it is not focused, and disappears on focus. Nothing writes back,
  so `correctAnswer`, `getMathFinalPayload` and «Использовать как ответ» keep
  their exact canonical values and the save/reload round-trip is unchanged.
- The gate is the ANSWER FORMAT (`questionType === 'NUMBER'`), never the string
  alone, so `7/6` in a `SHORT_TEXT` answer keeps its plain-text display. Known
  limitation: inside a numeric answer `n/d` is inherently ambiguous, so a
  date-like `12/2024` reads as a fraction — the stored value is never rewritten
  to compensate.

### Where a math question is persisted (`questionPayload.ts`)

The math editor itself is format-agnostic. How a computed `NUMBER` question reaches
the API is decided in one place — `buildQuestionPayloadFields`
(`frontend/src/features/content-studio/exercises/components/questionPayload.ts`),
used by `QuestionComposer.handleSave` for **both** create and update (they differ
only by `exerciseId` / `expectedVersion`):

```text
state.contentBlocks (math) ─→ buildQuestionText ─→ questionText: "$2/5 × 3/7 =$"
state.correctAnswer         ────────────────────→ correctAnswer: "6/35"
state.explanation           ────────────────────→ explanation: "Пример 1: …"   (step solution)
```

- **No `content` for `NUMBER`.** `QuestionContentValidator` rejects a structured
  document for every type except `INPUT` and `FILL_GAPS`; a `NUMBER` question with
  `content != null` returns `400 NUMBER question must not have content. Use
  correctAnswer instead.` The builder therefore never emits `content` for
  `NUMBER` / `SHORT_TEXT` / `SENTENCE_BUILDER` / choice types.
- **The payload shape is never inferred from what the UI renders.** The former
  "renders the block canvas" predicate conflated the two and reintroduced this bug
  (see `docs/ai/known-issues.md` ISSUE-016 / ISSUE-017).
- **Reopen is the round-trip of the same projection**: with no `content` on the
  response, `parseQuestionToState` re-derives the canvas from `questionText` via
  `parseQuestionTextToBlocks` (`$…$` → math block), and `options[].text` restores
  `correctAnswer`.
- **No engine change was needed.** `analyzeLatex` + the equals gate already produce
  the right value; the defect was purely in payload assembly.

## Known Issues

- Text → Math conversion was recently fixed (mergeBefore/mergeAfter parameters added).
- Regression tests exist in editorStore.test.ts for partial conversion scenarios.
- `EXPRESSION` and `FILL_IN_BLANKS` still send a `content` document that
  `QuestionContentValidator` rejects — unresolved product/contract decision, tracked
  in `docs/ai/known-issues.md` ISSUE-016.

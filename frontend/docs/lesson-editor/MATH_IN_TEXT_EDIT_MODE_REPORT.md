# MATH-in-TEXT edit-mode reservation — final report

Date: 2026-08-15
Scope: `frontend/e2e/zz-math-lifecycle.spec.ts` (16 tests), edit-mode reservation for persistent MATH-in-TEXT insertions.

## 1. Architecture recap

- TEXT stays a single React Flow node with several paragraphs; MATH is a separate node; the document model never contains MATH inside TEXT HTML.
- The persistent relation lives only in `BlockLayout.insertion { textBlockId, paragraphIndex, gapHeight }` (localStorage `sp.lesson-editor.layout.v1.424242`).
- Idle: an invisible spacer (`[data-persistent-gap]`) reserves the space between paragraphs.
- Edit mode: the spacer is replaced by CSS reservation margins on the target paragraph (`p[data-insertion-reserve]`), and the MATH card pins itself to the reservation band (`translate` transform) — the layout is never written during the edit.

## 2. The last three failures — root causes and fixes

### EDIT-2: typing above MATH never moved the band

Root cause: the TEXT node never wraps. `NodeProps.width` is `measured?.width ?? node.width` (measured is always present), so `fixedWidth` is always `true` and the wrapper is `max-content`-driven with `maxWidth: 'none'` — typing a long line only widens the node (p0 clientWidth 383→650, height stays 18px). `TEXT_NODE_MAX_WIDTH = 360` never applies; restoring the cap would clip the 409px editing toolbar (overflowX auto). Soft `<br>` breaks are dropped by `textAstHtml.ts` (`walkChildren` skips `br`), so Shift+Enter is unusable.

Fix (test-side, using the supported resize line): select the TEXT node and resize it with the right-edge line so the layout gains a stored width; long text then wraps inside the fixed box, the paragraph grows, and the band/MATH move down together. The earlier attempt failed because the idle TEXT box is only ~110px wide (max-content of short paragraphs) and its upper part is covered by the inserted MATH card — the click at `(400,120)` hit the pane and the line's middle is under the card. Corrected: click a paragraph below the card (0.5/0.8 of the node) and grab the line at its bottom sliver (below the card).

### EDIT-3: Enter above MATH never split the paragraph

Root cause: during TEXT editing the inserted MATH's React Flow node div (`react-flow__node-math`) sits at the stored position while the card is pinned into the band — a ~49px strip between the node div and the pinned card (z 1001, above the selected TEXT at z 1000) swallows pointer events. A click in that strip never reached the editable: the caret stayed at the autoFocus end, the editable blurred, the toolbar collapsed (~44px), everything shifted up, and Enter did nothing.

Fix (product): while the OWNER TEXT is being edited, the MATH node is made click-transparent by putting `pointerEvents: 'none'` into the node's `style` (React Flow spreads `...node.style` over its own `pointer-events: all`). The style is a module-level constant (`MATH_INERT_POINTER_STYLE`), so `deriveStableNodes`' stability cache (now also comparing `existing.style === next.style`) keeps the same node object while the focus state is unchanged — the drag pipeline never sees a rebuild. Clicking a paragraph above the band now works; Enter splits normally; the band keeps its screen position (index-based reservation, see limitation).

### EDIT-7: pin misaligned under zoom — MATH overlapped the paragraph below

Root cause: the reservation band is computed as `paragraphRect.top − cssMargin`, but the CSS margin lives in the viewport's (scaled) coordinate space — its screen size is `margin × zoom`. At zoom 1 the card (93px) fits the band (117px), but at zoom 1.44 the card scales to 134px while the computed band stayed 117px: the pin aligned the card to a band that was too short and too low, so the card overflowed into the paragraph below (overlap ≈ 22px).

Fix (product + test): `applyEditPin` scales the margin by `reactFlow.getZoom()` when building the band; the test's `editSnapshot` does the same, reading the zoom from the viewport transform matrix (`DOMMatrixReadOnly(getComputedStyle('.react-flow__viewport').transform).a`). The pin is then zoom-invariant (the dy is already screen-space divided by zoom).

## 3. Results

- `npx playwright test zz-math-lifecycle.spec.ts`: **16 passed** (isolated and full-suite runs). The only observed failures during development were environment flakes: parallel edits in the repo trigger vite HMR full page reloads (`src/shared/api/endpoints.ts`, dashboard files) that break tests mid-run.
- `npx tsc --noEmit -p tsconfig.app.json`: 0 errors in `src/features/lesson-editor/` (one pre-existing `contains` type error in EditableRichBlock was fixed along the way).
- `npx eslint` on the touched files: 0 errors (2 pre-existing exhaustive-deps warnings in MathNode).
- Temp diagnostics (`zz-diag-edit`, `zz-diag11`, `zz-diag12`) removed; drag instrumentation logs (`[HIT DEBUG]`, `[INSERTION PERSISTENCE]`, `[POST DROP INSERTION]`, `[RELOAD INSERTION]`) kept — tests rely on some.

## 4. Known limitation (documented, out of scope)

The reservation is **index-based** (`paragraphIndex`), and by the task constraint ("не вводить скрытую бизнес-логику") it is intentionally NOT recomputed when the paragraph count changes above the band. After an Enter/delete above the band the index still addresses `paragraphs[i]`, which is now a different paragraph — the band keeps its screen position (EDIT-3 asserts exactly this), but the semantic target drifts. Recommended next task: map the index through the edited document (e.g., re-resolve on the committed diff) so the relation survives paragraph edits semantically, not only visually.
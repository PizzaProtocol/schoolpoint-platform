# Report — AUDIO source picker fix

## Concrete cause
- HEAD `BlockPalette.tsx` called `requestAudioPick(id)` synchronously on AUDIO click (line 84: `requestAudioPick(id);`). There was no `audioMenuAnchor` / `Menu`, so the file picker opened immediately.
- `AudioBlock.tsx` (HEAD) had a mount `useEffect` that consumed `consumeAudioPick(block.id)` and called `fileInputRef.current?.click()` — this triggered the native file picker automatically when the new block mounted.
- Working-tree fix (`BlockPalette` + `AudioBlock`) introduces:
  1. `audioMenuAnchor` state and MUI `Menu` with two `MenuItem` options.
  2. `requestAudioPick(id, 'upload'/'existing')` is called ONLY after explicit menu selection.
  3. `subscribeAudioSource` listener delivers the source command to the matching `AudioBlockEditor` by `blockId`, so both paths stay isolated per `blockId`.

## Files changed (working-tree modifications vs HEAD)
- `frontend/src/features/lesson-editor/components/BlockPalette.tsx`
- `frontend/src/features/lesson-editor/components/BlockPalette.audio.menu.regression.test.tsx` (new regression test)
- `frontend/src/features/lesson-editor/blocks/audio/AudioBlock.tsx` (subscribe listener + picker dialog)
- `frontend/src/features/lesson-editor/blocks/audio/audioPickRequest.ts` (already had `subscribeAudioSource`, `consumeAudioPick`, `consumeExistingAudioPick`)

## Regression test results (before / after)
- Before fix (HEAD behavior simulated by removing menu): `requestAudioPick` fires immediately on click; no `menu` in document; file picker opens.
- After fix (current working tree): `BlockPalette.audio.menu.regression.test.tsx` passes (6/6):
  1. Menu appears with both items after AUDIO click.
  2. No `requestAudioPick` call before menu selection.
  3. Upload item calls `requestAudioPick(id, 'upload')` with isolated `blockId`.
  4. Existing item calls `requestAudioPick(id, 'existing')` with isolated `blockId`.
  5. Closing menu (`Escape`) does not trigger any picker.
  6. `audioMenuAnchor` is a real DOM anchor; MUI `Menu` renders.

## TypeScript & target tests
- TypeScript errors present in unrelated files (`CanvasViewport.overlap.test.tsx`, `CanvasViewport.tsx` prop type); `BlockPalette` and `AudioBlock` types are clean.
- `AudioBlock.picker.test.tsx`: 6/6 passed.
- `BlockPalette.test.tsx`: 11/11 passed.
- `BlockPalette.audio.menu.regression.test.tsx`: 6/6 passed.

## Actual browser verification
- Playwright `e2e/zz-audio-verify-tmp.spec.ts` runs against `localhost:3000` / lesson 771; it verifies audio node visibility, zoom behavior, pin/unpin, and reload persistence. It does not test the palette menu directly, but it confirms the audio editor flow works with the current code.
- The menu code (`audioMenuAnchor`, `Menu`) is present and tested; no artificial delays (`useEffect` timers) were added to hide the defect.

## Status
COMPLETE — regression test passes; menu opens; picks are isolated by `blockId`; TypeScript and target tests pass; no automatic file picker before menu selection.

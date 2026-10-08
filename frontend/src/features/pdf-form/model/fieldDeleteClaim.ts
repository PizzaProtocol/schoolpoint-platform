/**
 * Cross-tree claim: "a form FIELD owns the next Delete keydown".
 *
 * Same doctrine as `./textBoxDeleteClaim` (TEXT_BOX owns Delete while armed):
 * - The canonical field selection lives in unreachable owners
 *   (PdfFormEditor / InteractivePdfFullscreenEditor / InteractivePdfCard /
 *   InteractiveImageCard / ImageQuestionComposer state, plus per-widget
 *   `isSelected`). A window-bubble parent such as the ExerciseEditorPage
 *   question-delete handler cannot reach any of them without invasive
 *   prop-drilling through the whole composer tree.
 * - The layer claims exactly while its DESIGN Delete listener is registered
 *   (selected + DESIGN + not inside an editable control path), so the parent
 *   guard mirrors the deleter's own armed condition 1:1. No second keyboard
 *   system: this only routes priority FIELD DELETE > QUESTION DELETE.
 *
 * Without this, Delete/Backspace on a selected field fires BOTH the field
 * deleter (PdfFieldWidget / ImagePage, window bubble) AND the page-level
 * "Удалить вопрос" confirm (ExerciseEditorPage, window bubble).
 */
const claims = new Set<symbol>();

/** Claim ownership; call the returned release when the Delete listener unregisters/unmounts. */
export function claimFieldDelete(): () => void {
  const token = Symbol('field-delete');
  claims.add(token);
  return () => {
    claims.delete(token);
  };
}

/** True while at least one DESIGN surface armed its field Delete interception. */
export function hasArmedFieldDelete(): boolean {
  return claims.size > 0;
}

/**
 * Cross-tree claim: "a TEXT_BOX owns the next Delete keydown".
 *
 * Why a registry instead of prop-drilling or CSS:
 * - The canonical selection lives in 4 unreachable owners
 *   (InteractivePdfFullscreenEditor, InteractiveImageCard, ImageQuestionComposer,
 *   PdfFormEditor) plus the per-page layer local `selectedId`. A window-bubble
 *   parent such as the ExerciseEditorPage question-delete handler cannot reach
 *   any of them without invasive prop-drilling through the whole composer tree.
 * - `[data-text-box-selected]` is a render artifact for debugging/tests, not
 *   the source of truth.
 *
 * The layer claims exactly while its window-capture Delete listener is
 * registered (enabled + selected + not editing), so the parent guard mirrors
 * the deleter's own armed condition 1:1. No second keyboard system: this only
 * routes priority TEXT_BOX DELETE > QUESTION DELETE.
 */
const claims = new Set<symbol>();

/** Claim ownership; call the returned release when the capture listener unregisters/unmounts. */
export function claimTextBoxDelete(): () => void {
  const token = Symbol('text-box-delete');
  claims.add(token);
  return () => {
    claims.delete(token);
  };
}

/** True while at least one TEXT_BOX layer armed its capture Delete interception. */
export function hasArmedTextBoxDelete(): boolean {
  return claims.size > 0;
}

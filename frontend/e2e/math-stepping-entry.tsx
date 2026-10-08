import { createRoot } from 'react-dom/client';
import { StrictMode } from 'react';
import { MathBlockEditor } from '../src/features/lesson-editor/blocks/math/MathBlock';
import type { MathBlock } from '../src/features/lesson-editor/model/types';
import { useEditorStore } from '../src/features/lesson-editor/model/editorStore';

/**
 * Dev-only browser harness for `=`-stepping (NOT part of the app).
 * Mounts the REAL MathBlockEditor (same shared `useMathStepEvaluation`
 * transition as QuestionComposer) with an empty MATH block, no backend.
 */

useEditorStore.getState().reset();
useEditorStore.getState().setReadOnly(false);
const blockId = useEditorStore.getState().insertBlockAt('MATH', 0);
if (blockId == null) throw new Error('cannot create MATH block');

function Harness() {
  const block = useEditorStore((s) => s.document.blocks.find((b) => b.id === blockId)) as MathBlock;
  return <MathBlockEditor block={block} readOnly={false} autoFocus />;
}

window.addEventListener('load', () => {
  const rootEl = document.getElementById('root');
  if (rootEl == null) throw new Error('#root missing');
  createRoot(rootEl).render(
    <StrictMode>
      <Harness />
    </StrictMode>,
  );
});

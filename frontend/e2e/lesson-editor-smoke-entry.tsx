import { createRoot } from 'react-dom/client';
import { StrictMode } from 'react';
import { Box } from '@mui/material';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CanvasViewport } from '../src/features/lesson-editor/components/CanvasViewport';
import type { LessonEditorContextValue } from '../src/features/lesson-editor/components/LessonEditorContext';
import { LessonEditorContext } from '../src/features/lesson-editor/components/LessonEditorContext';
import { useEditorStore } from '../src/features/lesson-editor/model/editorStore';
import { documentToPayload, payloadToDocument } from '../src/features/lesson-editor/model/adapters';

const queryClient = new QueryClient();

/**
 * Dev-only smoke harness for the canvas editor (NOT part of the app).
 * Mounts the real LessonEditor canvas surface (CanvasViewport) in a real
 * browser. The store document is mirrored to localStorage on every revision
 * change — standing in for the real autosave flush — so a page reload
 * restores text exactly like a server round-trip would.
 */

const LESSON_ID = 424242;
const STORAGE_KEY = 'sp.lesson-editor.smoke.document.v1';

const CONTEXT: LessonEditorContextValue = {
  topicId: 1,
  lessonId: LESSON_ID,
  lessonTitle: 'Smoke lesson',
  readOnly: false,
  disabled: false,
  canEdit: true,
  canPublish: true,
  canArchive: true,
  canRestore: true,
  canUnpublish: true,
};

try {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw != null) {
    const parsed = payloadToDocument(JSON.parse(raw));
    if (parsed != null) {
      useEditorStore.getState().setDocument(parsed);
    }
  }
} catch {
  /* malformed storage → start empty */
}

useEditorStore.subscribe((state, prev) => {
  if (state.revision !== prev.revision) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(documentToPayload(state.document)));
    } catch {
      /* storage unavailable — smoke continues without persistence */
    }
  }
});

window.addEventListener('load', () => {
  const rootEl = document.getElementById('root');
  if (rootEl == null) throw new Error('smoke harness: #root missing');
  createRoot(rootEl).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <LessonEditorContext.Provider value={CONTEXT}>
          <Box sx={{ display: 'flex', flexDirection: 'column', height: '100vh', minHeight: 0 }}>
            <CanvasViewport />
          </Box>
        </LessonEditorContext.Provider>
      </QueryClientProvider>
    </StrictMode>,
  );
});
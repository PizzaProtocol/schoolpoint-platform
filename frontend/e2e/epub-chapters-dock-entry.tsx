import { createRoot } from 'react-dom/client';
import { StrictMode } from 'react';
import { Box } from '@mui/material';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LessonEditor } from '../src/features/lesson-editor/components/LessonEditor';
import type { LessonEditorContextValue } from '../src/features/lesson-editor/components/LessonEditorContext';
import { LessonEditorContext } from '../src/features/lesson-editor/components/LessonEditorContext';
import { useEditorStore } from '../src/features/lesson-editor/model/editorStore';
import { usePdfPanelStore } from '../src/features/lesson-editor/model/pdfPanelStore';
import { documentToPayload, payloadToDocument } from '../src/features/lesson-editor/model/adapters';
import { lessonDocumentApi } from '../src/features/lesson-editor/api/lessonDocumentApi';
import { lessonEditorStateApi } from '../src/features/lesson-editor/api/lessonEditorStateApi';

const queryClient = new QueryClient();

/**
 * Dev-only EPUB chapters dock probe harness (NOT part of the app).
 *
 * Mounts the REAL `LessonEditor` (canvas + unified document dock) with a
 * pre-committed EPUB block opened in the panel. Seams stubbed:
 * - asset download → real `minimal-book.epub` fixture bytes, so the browser
 *   runs the genuine epub.js pipeline (Book → navigation.toc → Rendition);
 * - editor-state transport → canned EPUB-open state (no backend auth).
 * Everything else (panel store, sync hook, host, TOC popover, chapter nav,
 * progress mirror) is production code.
 *
 * Purpose: runtime proof that `book.navigation.toc` reaches a VISIBLE list
 * and chapter jumps work — the canvas-only harnesses cannot show the dock.
 */

const LESSON_ID = 424245;
const EPUB_BLOCK_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const EPUB_ASSET_UUID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

declare global {
  interface Window {
    __epubChaptersUploadCalls?: { name: string; size: number }[];
  }
}

window.__epubChaptersUploadCalls = [];

lessonDocumentApi.downloadAsset = async (): Promise<Blob> => {
  const response = await fetch('/e2e/fixtures/minimal-book.epub');
  if (!response.ok) throw new Error(`epub chapters fixture unavailable: ${response.status}`);
  return response.blob();
};

lessonEditorStateApi.getState = async () => ({
  expandedPdfBlockId: null,
  updatedAt: null,
  expandedBlockKind: 'EPUB' as const,
  expandedEpubBlockId: EPUB_BLOCK_ID,
  epubLocation: null,
});

lessonEditorStateApi.saveState = async (_topicId: number, _lessonId: number, request) => ({
  expandedPdfBlockId: request.expandedPdfBlockId ?? null,
  updatedAt: new Date().toISOString(),
  expandedBlockKind: request.expandedBlockKind ?? null,
  expandedEpubBlockId: request.expandedEpubBlockId ?? null,
  epubLocation: request.epubLocation ?? null,
});

const CONTEXT: LessonEditorContextValue = {
  topicId: 1,
  lessonId: LESSON_ID,
  lessonTitle: 'EPUB chapters probe lesson',
  readOnly: false,
  disabled: false,
  canEdit: true,
  canPublish: true,
  canArchive: true,
  canRestore: true,
  canUnpublish: true,
};

try {
  const parsed = payloadToDocument({
    schemaVersion: 1,
    blocks: [
      {
        id: EPUB_BLOCK_ID,
        type: 'EPUB',
        version: 1,
        position: { x: 0, y: 0 },
        data: { assetId: EPUB_ASSET_UUID, title: 'minimal-book.epub' },
      },
    ],
  });
  if (parsed != null) {
    useEditorStore.getState().setDocument(parsed);
  }
} catch {
  /* malformed seed → start empty */
}

usePdfPanelStore.getState().bindLesson(LESSON_ID);
usePdfPanelStore.getState().open(EPUB_BLOCK_ID, 'EPUB');

useEditorStore.subscribe((state, prev) => {
  if (state.revision !== prev.revision) {
    try {
      localStorage.setItem(
        'sp.lesson-editor.epub-chapters.document.v1',
        JSON.stringify(documentToPayload(state.document)),
      );
    } catch {
      /* storage unavailable — probe continues without persistence */
    }
  }
});

window.addEventListener('load', () => {
  const rootEl = document.getElementById('root');
  if (rootEl == null) throw new Error('epub chapters harness: #root missing');
  createRoot(rootEl).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <LessonEditorContext.Provider value={CONTEXT}>
          <Box sx={{ display: 'flex', flexDirection: 'column', height: '100vh', minHeight: 0 }}>
            <LessonEditor />
          </Box>
        </LessonEditorContext.Provider>
      </QueryClientProvider>
    </StrictMode>,
  );
});

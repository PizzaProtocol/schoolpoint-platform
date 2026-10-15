import { createRoot } from 'react-dom/client';
import { StrictMode } from 'react';
import { Box } from '@mui/material';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CanvasViewport } from '../src/features/lesson-editor/components/CanvasViewport';
import type { LessonEditorContextValue } from '../src/features/lesson-editor/components/LessonEditorContext';
import { LessonEditorContext } from '../src/features/lesson-editor/components/LessonEditorContext';
import { useEditorStore } from '../src/features/lesson-editor/model/editorStore';
import { documentToPayload, payloadToDocument } from '../src/features/lesson-editor/model/adapters';
import { lessonDocumentApi } from '../src/features/lesson-editor/api/lessonDocumentApi';
import type { MediaAssetDto } from '../src/features/lesson-editor/api/lessonDocumentDto';

const queryClient = new QueryClient();

/**
 * Dev-only EPUB tool smoke harness (NOT part of the app).
 *
 * Same shell as `pdf-tool-smoke-entry` (real CanvasViewport, document
 * mirrored to localStorage standing in for the autosave flush), plus a
 * stubbed asset upload: the spec drives the REAL file picker (Playwright
 * file chooser with the real `minimal-book.epub` fixture), the upload
 * "reaches" the stubbed transport which returns a canned FILE asset
 * (`application/epub+zip`), and the editor commits a normal EPUB
 * LessonBlock. No backend is required; the only stubbed seam is the HTTP
 * transport, everything above it (tool, picker, validation, mutation,
 * store, canvas node, persistence) is production code.
 *
 * Panel reading (dock, TOC, progress, reload-restore of the open document)
 * is NOT covered here — the harness mounts CanvasViewport only, like the
 * PDF harness. Those scenarios run against the full LessonEditor by hand
 * (see docs/ai/epub-manual-verification.md) until a LessonEditor-level
 * harness exists.
 */

const LESSON_ID = 424244;
const STORAGE_KEY = 'sp.lesson-editor.epub-smoke.document.v1';

export const EPUB_SMOKE_ASSET_UUID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

declare global {
  interface Window {
    __epubSmokeUploadCalls?: { name: string; size: number }[];
    /** One-shot asset UUID override for the next upload (replace-flow tests). */
    __epubSmokeNextUuid?: string;
    /** Download fixture URL override. */
    __epubSmokeDownloadFixture?: string;
  }
}

window.__epubSmokeUploadCalls = [];

lessonDocumentApi.uploadAsset = async (lessonId: number, file: File): Promise<MediaAssetDto> => {
  window.__epubSmokeUploadCalls?.push({ name: file.name, size: file.size });
  // Small delay keeps the pending (Загрузка…) state observable.
  await new Promise((resolve) => setTimeout(resolve, 150));
  const assetUuid = window.__epubSmokeNextUuid ?? EPUB_SMOKE_ASSET_UUID;
  return {
    id: 999,
    lessonId,
    assetType: 'FILE',
    originalName: file.name,
    mimeType: 'application/epub+zip',
    sizeBytes: file.size,
    sha256: 'smoke',
    createdAt: new Date().toISOString(),
    assetUuid,
  };
};

// Serve REAL fixture bytes for downloads so the browser runs the genuine
// epub.js pipeline. Only the transport is stubbed; loading, rendering and
// lifecycle are production code.
lessonDocumentApi.downloadAsset = async (): Promise<Blob> => {
  // localStorage override survives reloads (models "the same asset bytes are
  // still available after reload"); the window override is same-context only.
  const stored = localStorage.getItem('epub-smoke:fixture');
  const url = window.__epubSmokeDownloadFixture ?? stored ?? '/e2e/fixtures/minimal-book.epub';
  const response = await fetch(url);
  if (!response.ok) throw new Error(`epub smoke fixture unavailable: ${response.status}`);
  return response.blob();
};

const CONTEXT: LessonEditorContextValue = {
  topicId: 1,
  lessonId: LESSON_ID,
  lessonTitle: 'EPUB smoke lesson',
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
  if (rootEl == null) throw new Error('epub smoke harness: #root missing');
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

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
 * Dev-only PDF tool smoke harness (NOT part of the app).
 *
 * Same shell as `lesson-editor-smoke-entry` (real CanvasViewport, document
 * mirrored to localStorage standing in for the autosave flush), plus a
 * stubbed asset upload: the spec drives the REAL file picker (Playwright
 * file chooser with a real .pdf buffer), the upload "reaches" the stubbed
 * transport which returns a canned FILE asset (`application/pdf`), and the
 * editor commits a normal PDF LessonBlock. No backend is required; the only
 * stubbed seam is the HTTP transport, everything above it (tool, picker,
 * validation, mutation, store, canvas node, persistence) is production code.
 */

const LESSON_ID = 424243;
const STORAGE_KEY = 'sp.lesson-editor.pdf-smoke.document.v1';

export const PDF_SMOKE_ASSET_UUID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

declare global {
  interface Window {
    __pdfSmokeUploadCalls?: { name: string; size: number }[];
    /** One-shot asset UUID override for the next upload (replace-flow tests). */
    __pdfSmokeNextUuid?: string;
    /** Download fixture URL override (multi-page tests). */
    __pdfSmokeDownloadFixture?: string;
  }
}

window.__pdfSmokeUploadCalls = [];

lessonDocumentApi.uploadAsset = async (lessonId: number, file: File): Promise<MediaAssetDto> => {
  window.__pdfSmokeUploadCalls?.push({ name: file.name, size: file.size });
  // Small delay keeps the pending (Загрузка…) state observable.
  await new Promise((resolve) => setTimeout(resolve, 150));
  const assetUuid = window.__pdfSmokeNextUuid ?? PDF_SMOKE_ASSET_UUID;
  return {
    id: 999,
    lessonId,
    assetType: 'FILE',
    originalName: file.name,
    mimeType: 'application/pdf',
    sizeBytes: file.size,
    sha256: 'smoke',
    createdAt: new Date().toISOString(),
    assetUuid,
  };
};

// Phase 4: serve REAL fixture bytes for downloads so the browser runs the
// genuine PDF.js pipeline (worker + canvas raster). Only the transport is
// stubbed; loading, rendering and lifecycle are production code.
lessonDocumentApi.downloadAsset = async (): Promise<Blob> => {
  // localStorage override survives reloads (models "the same asset bytes are
  // still available after reload"); the window override is same-context only.
  const stored = localStorage.getItem('pdf-smoke:fixture');
  const url = window.__pdfSmokeDownloadFixture ?? stored ?? '/e2e/fixtures/blank-612x792.pdf';
  const response = await fetch(url);
  if (!response.ok) throw new Error(`pdf smoke fixture unavailable: ${response.status}`);
  return response.blob();
};

const CONTEXT: LessonEditorContextValue = {
  topicId: 1,
  lessonId: LESSON_ID,
  lessonTitle: 'PDF smoke lesson',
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
  if (rootEl == null) throw new Error('pdf smoke harness: #root missing');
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

import { createRoot } from 'react-dom/client';
import { useCallback, useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from 'pdfjs-dist';
import { Box, Button, Typography } from '@mui/material';
import { InteractivePdfFullscreenEditor } from '../src/features/pdf-form/components/InteractivePdfFullscreenEditor';
import {
  pdfExerciseDocumentApi,
  type PdfExerciseDocumentDto,
} from '../src/features/content-studio/exercises/api/pdfExerciseDocument.api';

GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();

const EXERCISE_ID = 1;
const DOCUMENT_ID = 'doc-e6';
const FIXTURE_URL = '/e2e/fixtures/e6-informal-cyrillic.pdf';

declare global {
  interface Window {
    __e6AuthorDoc?: PdfExerciseDocumentDto | null;
    __e6PersistCount?: number;
  }
}

/**
 * E6.1/E6.3 dev-only author harness.
 *
 * Mounts the REAL production `InteractivePdfFullscreenEditor` (PdfEditorCore
 * runtime, PdfToolbar, PdfViewer/PdfPage, PdfSuggestionOverlay, properties
 * sidebar, annotation layers, persistence + export). Only the HTTP transport is
 * intercepted by Playwright routes:
 *  - `/api/detect-fields` (same-origin) is fulfilled from a real detector
 *    response captured for the fixture;
 *  - `/api/v1/exercises/1/pdf-documents/doc-e6/**` emulates the backend
 *    optimistic-locking store (id:null + clientKey -> server UUID, ETag++).
 *
 * After a save the emulated server returns persisted fields/annotations on
 * reload, so the browser goes through the genuine load/restore pipeline.
 */
function E6AuthorHarness(): React.JSX.Element {
  const [doc, setDoc] = useState<PdfExerciseDocumentDto | null>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [needUpload, setNeedUpload] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    localStorage.setItem('sp.auth.access-token.v1', 'e2e-token');
    let cancelled = false;
    (async () => {
      try {
        const dto = await pdfExerciseDocumentApi.getDocument(EXERCISE_ID, DOCUMENT_ID);
        if (cancelled) return;
        setDoc(dto);
        window.__e6AuthorDoc = dto;
        const hasPersistedWork = (dto.fields?.length ?? 0) > 0 || (dto.annotations?.length ?? 0) > 0;
        if (!hasPersistedWork) {
          setNeedUpload(true);
          return;
        }
        const response = await fetch(FIXTURE_URL);
        if (!response.ok) throw new Error(`fixture unavailable: ${response.status}`);
        const bytes = await response.arrayBuffer();
        const loaded = await getDocument({ data: new Uint8Array(bytes) }).promise;
        if (!cancelled) setPdf(loaded);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Не удалось загрузить документ');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleUpload = useCallback(async (file: File | undefined) => {
    if (!file) return;
    try {
      const bytes = await file.arrayBuffer();
      const loaded = await getDocument({ data: new Uint8Array(bytes) }).promise;
      setPdf(loaded);
      setNeedUpload(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось открыть PDF');
    }
  }, []);

  if (error) {
    return <Box data-testid="e6-author-error" sx={{ p: 2 }}>{error}</Box>;
  }
  if (!doc) {
    return <Box data-testid="e6-author-loading" sx={{ p: 2 }}>Загрузка документа…</Box>;
  }
  if (needUpload || !pdf) {
    return (
      <Box data-testid="e6-author-upload" sx={{ p: 4, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Typography variant="h6">Загрузите плоский PDF для E6</Typography>
        <label>
          <input
            data-testid="e6-file-input"
            type="file"
            accept="application/pdf,.pdf"
            onChange={(e) => void handleUpload(e.target.files?.[0])}
          />
        </label>
        <Button
          variant="outlined"
          data-testid="e6-reload-fixture"
          onClick={async () => {
            const response = await fetch(FIXTURE_URL);
            const bytes = await response.arrayBuffer();
            setPdf(await getDocument({ data: new Uint8Array(bytes) }).promise);
            setNeedUpload(false);
          }}
        >
          Открыть фикстуру
        </Button>
      </Box>
    );
  }
  return (
    <InteractivePdfFullscreenEditor
      pdf={pdf}
      pdfDocument={doc}
      exerciseId={EXERCISE_ID}
      onClose={() => {}}
      onPersistSuccess={() => {
        window.__e6PersistCount = (window.__e6PersistCount ?? 0) + 1;
      }}
    />
  );
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <E6AuthorHarness />
    </QueryClientProvider>,
  );
}

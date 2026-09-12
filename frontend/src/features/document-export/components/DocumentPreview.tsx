/**
 * DocumentPreview — Universal preview dialog.
 *
 * Renders ExportDocument as a paginated preview using Paged.js.
 * Used by both Exercise Editor and Lesson Editor via openDocumentPreview().
 *
 * Architecture:
 * - Complete HTML (with inline KaTeX CSS) is written into an iframe
 * - Paged.js is loaded from a local static asset inside the iframe
 * - Pagination runs in the iframe's own window context
 * - Parent application DOM is never touched by Paged.js
 * - Iframe height adjusts dynamically to fit all paginated pages
 * - Fonts and images are fully loaded before Paged.js executes
 */

import { useRef, useEffect, useState, useCallback } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Box,
  Typography,
  CircularProgress,
  Alert,
} from '@mui/material';
import { Close as CloseIcon, Download as DownloadIcon } from '@mui/icons-material';
import type { ExportDocument, ExportAudience } from '../types/ExportDocument';
import { renderToHtml } from '../renderer/htmlRenderer';

/* ── Paged.js type definitions ──────────────────────────────────────────── */

interface PagedPreviewer {
  preview: () => Promise<unknown>;
}

interface PagedApi {
  Previewer: new () => PagedPreviewer;
}

declare global {
  interface Window {
    Paged?: PagedApi;
  }
}

/* ── Component props ────────────────────────────────────────────────────── */

interface DocumentPreviewProps {
  open: boolean;
  onClose: () => void;
  document: ExportDocument | null;
  audience: ExportAudience;
  onAudienceChange: (audience: ExportAudience) => void;
  onExportPdf?: () => void;
  isExporting?: boolean;
}

/* ── Preview state ──────────────────────────────────────────────────────── */

type PreviewState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'paginating' }
  | { status: 'success'; generation: number }
  | { status: 'error'; message: string };

/* ── Constants ──────────────────────────────────────────────────────────── */

const IFRAME_READY_TIMEOUT = 5000;
const PAGINATION_TIMEOUT = 30000;
const PAGED_JS_PATH = '/assets/paged.polyfill.js';

/* ── Helpers ────────────────────────────────────────────────────────────── */

function waitForIframeReady(iframe: HTMLIFrameElement, timeout: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!iframeDoc) {
      reject(new Error('Cannot access iframe document'));
      return;
    }

    // Attach listener FIRST to avoid race with iframeDoc.close()
    const timer = setTimeout(() => {
      iframe.removeEventListener('load', onLoad);
      reject(new Error('Iframe readiness timeout'));
    }, timeout);

    const onLoad = () => {
      clearTimeout(timer);
      iframe.removeEventListener('load', onLoad);
      resolve();
    };

    iframe.addEventListener('load', onLoad);

    // Check readyState after attaching listener — if already complete, resolve immediately
    if (iframeDoc.readyState === 'complete') {
      clearTimeout(timer);
      iframe.removeEventListener('load', onLoad);
      resolve();
    }
  });
}

/**
 * Wait for all fonts in the iframe to be loaded.
 * Falls back to a timeout if fonts.ready is not supported.
 */
function waitForFonts(doc: Document, timeout: number): Promise<void> {
  if (!doc.fonts?.ready) {
    return Promise.resolve();
  }
  return Promise.race([
    doc.fonts.ready.then(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, timeout)),
  ]);
}

/**
 * Decode all images in the iframe to ensure they are fully rendered
 * before Paged.js measures layout.
 * Handles both already-loaded images and images still downloading.
 */
async function decodeAllImages(doc: Document): Promise<void> {
  const images = Array.from(doc.images);
  await Promise.all(
    images.map((img) => {
      if (img.complete) {
        return typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve();
      }
      return new Promise<void>((resolve) => {
        img.onload = () => resolve(typeof img.decode === 'function' ? img.decode().catch(() => {}) : undefined);
        img.onerror = () => resolve();
      });
    })
  );
}

/**
 * Calculate iframe height from Paged.js page elements.
 * Uses .pagedjs_pages container or individual .pagedjs_page elements.
 * Adds 50px buffer to prevent accidental scrollbars.
 */
function calculatePaginatedHeight(doc: Document): number {
  const pagedContainer = doc.querySelector('.pagedjs_pages') as HTMLElement | null;
  if (pagedContainer) {
    return pagedContainer.scrollHeight + 50;
  }

  const pages = doc.querySelectorAll('.pagedjs_page');
  if (pages.length > 0) {
    const lastPage = pages[pages.length - 1] as HTMLElement;
    return lastPage.offsetTop + lastPage.offsetHeight + 50;
  }

  return doc.body?.scrollHeight ?? 0;
}

/**
 * Execute Paged.js inside the iframe by injecting a local script tag.
 *
 * This ensures:
 * - Previewer is instantiated in the iframe's own window
 * - Paged.js pages are appended inside the iframe document
 * - Parent document has zero .pagedjs_page nodes
 */
async function executePagedJsInIframe(
  iframe: HTMLIFrameElement,
  cancelled: () => boolean,
  generation: number,
  generationRef: React.MutableRefObject<number>
): Promise<void> {
  const iframeWindow = iframe.contentWindow;
  const iframeDoc = iframe.contentDocument || iframeWindow?.document;

  if (!iframeWindow || !iframeDoc) {
    throw new Error('Cannot access iframe window/document');
  }

  // CRITICAL: Await fonts and images before pagination
  await waitForFonts(iframeDoc, 5000);
  if (cancelled() || generationRef.current !== generation) return;

  await decodeAllImages(iframeDoc);
  if (cancelled() || generationRef.current !== generation) return;

  // Inject local Paged.js bundle as a <script> tag inside the iframe
  // CRITICAL: Disable auto-run BEFORE loading the script to prevent double pagination.
  // Without this, Paged.js auto-runs on script load AND we call preview() manually.
  (iframeWindow as unknown as Record<string, unknown>).PagedConfig = { auto: false };

  const script = iframeDoc.createElement('script');
  script.src = PAGED_JS_PATH;

  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error('Paged.js script load timeout'));
    }, PAGINATION_TIMEOUT);

    script.onload = async () => {
      clearTimeout(timeout);
      try {
        const Paged = iframeWindow.Paged;
        if (!Paged || !Paged.Previewer) {
          throw new Error('Paged.js API not found on iframe window');
        }

        const previewer = new Paged.Previewer();
        await previewer.preview();

        if (cancelled() || generationRef.current !== generation) {
          resolve();
          return;
        }

        // CRITICAL: Hide source content — Paged.js wraps body content in a
        // <template> tag which should be invisible, but to be safe we also
        // explicitly hide the export-root and any other source elements.
        // Use body > selector to avoid matching .export-root inside Paged.js pages.
        const exportRoot = iframeDoc.querySelector('body > .export-root');
        if (exportRoot) {
          (exportRoot as HTMLElement).style.display = 'none';
        }
        // Hide any template elements that Paged.js may have created
        const templates = iframeDoc.querySelectorAll('template[data-ref]');
        templates.forEach((t) => {
          (t as HTMLElement).style.display = 'none';
        });

        // CRITICAL: Robust height calculation using Paged.js page elements
        iframe.style.height = `${calculatePaginatedHeight(iframeDoc)}px`;

        resolve();
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Pagination failed'));
      }
    };

    script.onerror = () => {
      clearTimeout(timeout);
      reject(new Error('Failed to load local Paged.js'));
    };

    iframeDoc.head.appendChild(script);
  });
}

/* ── Component ──────────────────────────────────────────────────────────── */

export function DocumentPreview({
  open,
  onClose,
  document: doc,
  audience,
  onAudienceChange,
  onExportPdf,
  isExporting = false,
}: DocumentPreviewProps) {
  const previewContainerRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [state, setState] = useState<PreviewState>({ status: 'idle' });
  const generationRef = useRef(0);

  const handleExport = useCallback(() => {
    onExportPdf?.();
  }, [onExportPdf]);

  const cleanupIframe = useCallback(() => {
    const container = previewContainerRef.current;
    const iframe = iframeRef.current;
    if (iframe && container) {
      try {
        container.removeChild(iframe);
      } catch {
        // already removed
      }
    }
    iframeRef.current = null;
  }, []);

  useEffect(() => {
    if (!open) {
      setState({ status: 'idle' });
      cleanupIframe();
      return;
    }

    if (!doc) {
      setState({ status: 'loading' });
      cleanupIframe();
      return;
    }

    const currentGeneration = ++generationRef.current;
    setState({ status: 'loading' });
    let cancelled = false;

    async function render() {
      try {
        const html = renderToHtml(doc!);

        if (cancelled || generationRef.current !== currentGeneration) return;

        cleanupIframe();
        if (cancelled || generationRef.current !== currentGeneration) return;

        const iframe = document.createElement('iframe');
        iframe.style.width = '100%';
        iframe.style.border = 'none';
        iframe.style.backgroundColor = '#fff';
        iframe.setAttribute('sandbox', 'allow-same-origin allow-scripts');
        iframeRef.current = iframe;

        if (cancelled || generationRef.current !== currentGeneration) return;

        const container = previewContainerRef.current;
        if (!container) throw new Error('Preview container not available');
        container.appendChild(iframe);

        if (cancelled || generationRef.current !== currentGeneration) return;

        const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
        if (!iframeDoc) throw new Error('Failed to access iframe document');

        iframeDoc.open();
        iframeDoc.write(html);
        iframeDoc.close();

        await waitForIframeReady(iframe, IFRAME_READY_TIMEOUT);

        if (cancelled || generationRef.current !== currentGeneration) return;

        setState({ status: 'paginating' });

        await executePagedJsInIframe(
          iframe,
          () => cancelled,
          currentGeneration,
          generationRef
        );

        if (cancelled || generationRef.current !== currentGeneration) return;

        setState({ status: 'success', generation: currentGeneration });
      } catch (err) {
        if (!cancelled && generationRef.current === currentGeneration) {
          setState({
            status: 'error',
            message: err instanceof Error ? err.message : 'Render failed',
          });
        }
      }
    }

    render();

    return () => {
      cancelled = true;
      cleanupIframe();
    };
  }, [open, doc, cleanupIframe]);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="lg"
      fullWidth
      PaperProps={{
        sx: {
          height: '85vh',
          display: 'flex',
          flexDirection: 'column',
        },
      }}
    >
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', pr: 2 }}>
        <Stack direction="row" spacing={2} alignItems="center">
          <Typography variant="h6">Предпросмотр</Typography>
          <ToggleButtonGroup
            value={audience}
            exclusive
            onChange={(_, value) => value && onAudienceChange(value)}
            size="small"
          >
            <ToggleButton value="TEACHER">Преподаватель</ToggleButton>
            <ToggleButton value="STUDENT">Ученик</ToggleButton>
          </ToggleButtonGroup>
        </Stack>
        <Button onClick={onClose} size="small" startIcon={<CloseIcon />}>
          Закрыть
        </Button>
      </DialogTitle>

      <DialogContent sx={{ flex: 1, overflow: 'auto', p: 0, bgcolor: '#f5f5f5' }}>
        {(state.status === 'loading' || state.status === 'paginating') && (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
            <CircularProgress size={24} />
            <Typography variant="body2" sx={{ ml: 1 }}>
              {state.status === 'loading' ? 'Загрузка...' : 'Форматирование страниц...'}
            </Typography>
          </Box>
        )}
        {state.status === 'error' && (
          <Alert severity="error" sx={{ m: 2 }}>
            {state.message}
          </Alert>
        )}
        <Box
          ref={previewContainerRef}
          sx={{
            mx: 'auto',
            my: 2,
            width: '210mm',
            minHeight: state.status === 'success' ? undefined : '297mm',
          }}
        />
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 1.5 }}>
        <Button onClick={onClose} startIcon={<CloseIcon />}>
          Закрыть
        </Button>
        {onExportPdf && (
          <Button
            variant="contained"
            onClick={handleExport}
            disabled={isExporting || !doc}
            startIcon={isExporting ? <CircularProgress size={16} /> : <DownloadIcon />}
          >
            {isExporting ? 'Экспорт...' : 'Скачать PDF'}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}

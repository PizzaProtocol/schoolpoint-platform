import { useState, useCallback, useRef, useEffect } from 'react';
import { pdfjs } from 'react-pdf';
import type { PDFDocumentProxy } from 'pdfjs-dist';

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();
import type { PdfExerciseField, PdfImportDiagnostics } from '../model/types';
import { extractAcroFieldsRobust } from '../pdf/acroFormReader';
import { extractPdfPageGeometry, type PdfPageGeometry } from '../model/pdfPageGeometry';

export interface UsePdfDocumentResult {
  pdf: PDFDocumentProxy | null;
  fields: PdfExerciseField[];
  diagnostics: PdfImportDiagnostics | null;
  /** Explicit error from AcroForm extraction (distinguishes parse failure from "no fields"). */
  extractionError: string | null;
  /** Diagnostics of the last successful extraction (null when extraction itself failed). */
  extractionDiagnostics: PdfImportDiagnostics | null;
  isLoading: boolean;
  error: string | null;
  numPages: number;
  fingerprint: string | null;
  pageGeometry: PdfPageGeometry[] | null;
  loadDocument: (buffer: ArrayBuffer | Uint8Array) => Promise<void>;
  resetDocument: () => void;
}

/**
 * Single teardown primitive for every PDF.js resource owned by this hook
 * (loading tasks and loaded documents). Null-safe and sync-safe: `null` /
 * `undefined` is a no-op, a throwing `destroy()`/`cleanup()` never escapes,
 * and a rejected destroy promise is swallowed so it can never surface as an
 * unhandled rejection.
 *
 * `destroy()` wins when present; the legacy `cleanup()` fallback is kept for
 * document-like objects that predate `destroy()`. The structural parameter
 * type matches both `PDFDocumentLoadingTask.destroy(): Promise<void>` and
 * `PDFDocumentProxy.destroy(): void / cleanup(): Promise<unknown>`, so no
 * call-site assertion is needed.
 *
 * NOTE: this helper alone is NOT idempotent — passing the same live resource
 * twice would call `destroy()` twice. Idempotency is ensured by the lifecycle
 * owner: every call site clears its ref (`loadingTaskRef` / `activePdfRef`)
 * immediately after teardown, so a resource is never handed over twice.
 */
type PdfTeardownTarget = {
  destroy?: () => unknown;
  cleanup?: () => unknown;
};

function teardownPdfResource(target: PdfTeardownTarget | null | undefined): void {
  if (target == null) return;
  try {
    const result =
      typeof target.destroy === 'function'
        ? target.destroy()
        : typeof target.cleanup === 'function'
          ? target.cleanup()
          : undefined;
    if (isPromiseLike(result)) {
      result.then(undefined, () => {});
    }
  } catch {
    // Игнорируем синхронные ошибки отмены/очистки
  }
}

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return (
    value != null &&
    (typeof value === 'object' || typeof value === 'function') &&
    typeof (value as { then?: unknown }).then === 'function'
  );
}

/**
 * pdf.js assigns `fingerprint` on the loaded document at runtime, but the
 * installed pdfjs-dist typings only declare `fingerprints`
 * (`Array<string | null>`). Minimal adapter: the untyped legacy field is
 * accepted only after a runtime string check; the typed `fingerprints[0]`
 * is then authoritative per typings ("the first element will always be
 * defined"). Priority is unchanged: `fingerprint` → `fingerprints[0]` →
 * `pdf_<timestamp>` fallback.
 */
type PdfDocumentWithLegacyFingerprint = PDFDocumentProxy & { fingerprint?: unknown };

function resolvePdfFingerprint(doc: PDFDocumentProxy): string {
  const legacy = (doc as PdfDocumentWithLegacyFingerprint).fingerprint;
  if (typeof legacy === 'string') return legacy;
  const first: string | null | undefined = doc.fingerprints?.[0];
  if (typeof first === 'string') return first;
  return `pdf_${Date.now()}`;
}

export function usePdfDocument(): UsePdfDocumentResult {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [fields, setFields] = useState<PdfExerciseField[]>([]);
  const [diagnostics, setDiagnostics] = useState<PdfImportDiagnostics | null>(null);
  const [extractionError, setExtractionError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [fingerprint, setFingerprint] = useState<string | null>(null);
  const [pageGeometry, setPageGeometry] = useState<PdfPageGeometry[] | null>(null);

  const loadingTaskRef = useRef<ReturnType<typeof pdfjs.getDocument> | null>(null);
  const activePdfRef = useRef<PDFDocumentProxy | null>(null);
  // Phase 7 generation guard: every loadDocument()/resetDocument() call bumps
  // the sequence. Async continuations (success, failure, extraction, finally)
  // apply ONLY when their sequence is still the latest — a stale load must
  // neither write state NOR destroy the newer loading task / PDFDocumentProxy.
  const loadSeqRef = useRef(0);

  const cleanupActivePdf = useCallback(() => {
    if (loadingTaskRef.current) {
      teardownPdfResource(loadingTaskRef.current);
      loadingTaskRef.current = null;
    }

    if (activePdfRef.current) {
      teardownPdfResource(activePdfRef.current);
      activePdfRef.current = null;
    }
  }, []);

  const cleanupRef = useRef(cleanupActivePdf);
  useEffect(() => {
    cleanupRef.current = cleanupActivePdf;
  }, [cleanupActivePdf]);

  useEffect(() => {
    return () => {
      cleanupRef.current();
    };
  }, []);

  const resetDocument = useCallback(() => {
    // Invalidate every in-flight load: their continuations become stale and
    // must not touch state or destroy the (next) document.
    loadSeqRef.current += 1;
    cleanupRef.current();
    // Idempotent state reset: each updater returns the previous reference
    // when already at the reset value, so React bails out without a re-render.
    // Without this, every reset fires 7 setStates (×2 under StrictMode just
    // for mounting), amplifying the mount storm into a render loop.
    setPdf((prev) => (prev === null ? prev : null));
    setFields((prev) => (prev.length === 0 ? prev : []));
    setDiagnostics((prev) => (prev === null ? prev : null));
    setExtractionError((prev) => (prev === null ? prev : null));
    setIsLoading((prev) => (prev === false ? prev : false));
    setError((prev) => (prev === null ? prev : null));
    setNumPages((prev) => (prev === 0 ? prev : 0));
    setFingerprint((prev) => (prev === null ? prev : null));
    setPageGeometry((prev) => (prev === null ? prev : null));
  }, []);

  const loadDocument = useCallback(
    async (inputBuffer: ArrayBuffer | Uint8Array) => {
      // Own this generation. Any older load that settles after this point is
      // stale: it must not write state and — critically — must not run the
      // error-path cleanup, which would destroy THIS load's task/document.
      const seq = (loadSeqRef.current += 1);
      const isCurrent = (): boolean => seq === loadSeqRef.current;
      setIsLoading(true);
      setError(null);
      setExtractionError(null);

      cleanupActivePdf();

      // The task created by THIS call (for identity-safe ref cleanup: a stale
      // finally must not clear a newer task from the ref).
      let ownTask: ReturnType<typeof pdfjs.getDocument> | null = null;

      try {
        const rawBytes =
          inputBuffer instanceof Uint8Array
            ? inputBuffer
            : new Uint8Array(inputBuffer);

        if (rawBytes.length < 5) {
          throw new Error('CORRUPTED_PDF: File is too small to be a PDF');
        }
        const headerStr = String.fromCharCode(...rawBytes.slice(0, 5));
        if (!headerStr.startsWith('%PDF-')) {
          throw new Error('CORRUPTED_PDF: File signature is missing %PDF- header');
        }

        const pdfJsBuffer = rawBytes.slice().buffer;
        const loadingTask = pdfjs.getDocument({
          data: new Uint8Array(pdfJsBuffer),
        });
        ownTask = loadingTask;
        if (!isCurrent()) {
          // Superseded before the task was even registered: destroy only the
          // own task, leave the newer generation untouched.
          teardownPdfResource(loadingTask);
          return;
        }
        loadingTaskRef.current = loadingTask;

        const loadedPdf = await loadingTask.promise;
        if (!isCurrent()) {
          // Stale success (a newer load owns the lifecycle now): drop the
          // result WITHOUT touching current state/refs — destroy only the
          // stale document so it can neither leak nor kill the new document.
          teardownPdfResource(loadedPdf);
          return;
        }
        activePdfRef.current = loadedPdf;

        setPdf(loadedPdf);
        setNumPages(loadedPdf.numPages);
        setFingerprint(resolvePdfFingerprint(loadedPdf));

        // E1.2: extract per-page geometry (CropBox/dimensions/rotation) from pdf.js proxy.
        try {
          const geometry = await extractPdfPageGeometry(loadedPdf);
          if (!isCurrent()) return;
          setPageGeometry(geometry);
        } catch {
          if (!isCurrent()) return;
          setPageGeometry(null);
        }

        // Extraction is non-blocking for rendering: run after pdf is displayed
        try {
          const pdfLibBuffer = rawBytes.slice().buffer;
          const extractionResult = await extractAcroFieldsRobust(pdfLibBuffer);
          if (!isCurrent()) return;
          setFields(extractionResult.fields);
          setDiagnostics(extractionResult.diagnostics);
          setExtractionError(null);
        } catch (extractionErr) {
          if (!isCurrent()) return;
          const message = extractionErr instanceof Error
            ? extractionErr.message
            : 'Не удалось разобрать поля AcroForm';
          setFields([]);
          setDiagnostics(null);
          setExtractionError(message || 'Не удалось разобрать поля AcroForm');
        }
      } catch (err) {
        if (!isCurrent()) {
          // Stale failure (e.g. the previous task destroyed by a replace):
          // the newer generation owns error/state — do NOT cleanup here.
          return;
        }
        cleanupRef.current();
        setPdf(null);
        setFields([]);
        setDiagnostics(null);
        setExtractionError(null);
        setNumPages(0);
        setFingerprint(null);
        setPageGeometry(null);

        const message = err instanceof Error ? err.message : 'Unknown PDF loading error';
        if (message.includes('PasswordException') || message.includes('password')) {
          setError('PASSWORD_PROTECTED: Encrypted PDF files are not supported');
        } else {
          setError(message);
        }
      } finally {
        if (ownTask != null && loadingTaskRef.current === ownTask) {
          loadingTaskRef.current = null;
        }
        if (isCurrent()) {
          setIsLoading(false);
        }
      }
    },
    []
  );

  return {
    pdf,
    fields,
    diagnostics,
    extractionError,
    extractionDiagnostics: diagnostics,
    isLoading,
    error,
    numPages,
    fingerprint,
    pageGeometry,
    loadDocument,
    resetDocument,
  };
}

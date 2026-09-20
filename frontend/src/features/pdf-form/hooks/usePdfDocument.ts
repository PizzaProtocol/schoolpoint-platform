import { useState, useCallback, useRef, useEffect } from 'react';
import { pdfjs } from 'react-pdf';
import type { PDFDocumentProxy } from 'pdfjs-dist';

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();
import type { PdfExerciseField, PdfImportDiagnostics } from '../model/types';
import { extractAcroFieldsRobust } from '../pdf/acroFormReader';

export interface UsePdfDocumentResult {
  pdf: PDFDocumentProxy | null;
  fields: PdfExerciseField[];
  diagnostics: PdfImportDiagnostics | null;
  isLoading: boolean;
  error: string | null;
  numPages: number;
  fingerprint: string | null;
  loadDocument: (buffer: ArrayBuffer | Uint8Array) => Promise<void>;
  resetDocument: () => void;
}

export function usePdfDocument(): UsePdfDocumentResult {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [fields, setFields] = useState<PdfExerciseField[]>([]);
  const [diagnostics, setDiagnostics] = useState<PdfImportDiagnostics | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [fingerprint, setFingerprint] = useState<string | null>(null);

  const loadingTaskRef = useRef<ReturnType<typeof pdfjs.getDocument> | null>(null);
  const activePdfRef = useRef<PDFDocumentProxy | null>(null);

  const cleanupActivePdf = useCallback(() => {
    if (loadingTaskRef.current) {
      try {
        if (typeof loadingTaskRef.current.destroy === 'function') {
          const res = loadingTaskRef.current.destroy();
          if (res && typeof (res as Promise<unknown>).catch === 'function') {
            (res as Promise<unknown>).catch(() => {});
          }
        }
      } catch {
        // Игнорируем синхронные ошибки отмены
      }
      loadingTaskRef.current = null;
    }

    if (activePdfRef.current) {
      try {
        const doc = activePdfRef.current as unknown as Record<string, unknown>;
        if (typeof doc.destroy === 'function') {
          const res = (doc.destroy as () => unknown)();
          if (res && typeof (res as Promise<unknown>).catch === 'function') {
            (res as Promise<unknown>).catch(() => {});
          }
        } else if (typeof doc.cleanup === 'function') {
          const res = (doc.cleanup as () => unknown)();
          if (res && typeof (res as Promise<unknown>).catch === 'function') {
            (res as Promise<unknown>).catch(() => {});
          }
        }
      } catch {
        // Игнорируем синхронные ошибки очистки
      }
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
    cleanupRef.current();
    setPdf(null);
    setFields([]);
    setDiagnostics(null);
    setIsLoading(false);
    setError(null);
    setNumPages(0);
    setFingerprint(null);
  }, []);

  const loadDocument = useCallback(
    async (inputBuffer: ArrayBuffer | Uint8Array) => {
      const docTraceId = crypto.randomUUID().slice(0, 8);
      console.log('[PDF DOC TRACE] LOAD START', { traceId: docTraceId, byteLength: (inputBuffer as ArrayBuffer)?.byteLength ?? (inputBuffer as Uint8Array)?.byteLength });
      setIsLoading(true);
      console.log('[PDF DOC TRACE] SET LOADING TRUE', { traceId: docTraceId });
      setError(null);

      cleanupActivePdf();
      console.log('[PDF DOC TRACE] CLEANUP done', { traceId: docTraceId });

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
        loadingTaskRef.current = loadingTask;

        const loadedPdf = await loadingTask.promise;
        console.log('[PDF DOC TRACE] LOAD SUCCESS', { traceId: docTraceId, numPages: loadedPdf.numPages });
        activePdfRef.current = loadedPdf;

        setPdf(loadedPdf);
        setNumPages(loadedPdf.numPages);
        const fp = (loadedPdf as any).fingerprint ?? (loadedPdf as any).fingerprints?.[0] ?? `pdf_${Date.now()}`;
        setFingerprint(fp);
        console.log('[PDF DOC TRACE] SET DOCUMENT', { traceId: docTraceId, numPages: loadedPdf.numPages, fingerprint: fp });

        // Extraction is non-blocking for rendering: run after pdf is displayed
        try {
          const pdfLibBuffer = rawBytes.slice().buffer;
          const extractionResult = await extractAcroFieldsRobust(pdfLibBuffer);
          setFields(extractionResult.fields);
          setDiagnostics(extractionResult.diagnostics);
        } catch (extractErr) {
          setFields([]);
          setDiagnostics(null);
        }
      } catch (err) {
        console.log('[PDF DOC TRACE] ERROR', { traceId: docTraceId, error: err instanceof Error ? err.message : String(err) });
        cleanupRef.current();
        console.log('[PDF DOC TRACE] CLEANUP after error', { traceId: docTraceId });
        setPdf(null);
        setFields([]);
        setDiagnostics(null);
        setNumPages(0);
        setFingerprint(null);

        const message = err instanceof Error ? err.message : 'Unknown PDF loading error';
        if (message.includes('PasswordException') || message.includes('password')) {
          setError('PASSWORD_PROTECTED: Encrypted PDF files are not supported');
        } else {
          setError(message);
        }
      } finally {
        setIsLoading(false);
        console.log('[PDF DOC TRACE] SET LOADING FALSE', { traceId: docTraceId });
        loadingTaskRef.current = null;
      }
    },
    []
  );

  return {
    pdf,
    fields,
    diagnostics,
    isLoading,
    error,
    numPages,
    fingerprint,
    loadDocument,
    resetDocument,
  };
}

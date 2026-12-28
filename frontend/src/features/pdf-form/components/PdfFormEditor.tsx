import type { JSX } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { PdfExerciseField, PdfIdReconciliationRequest } from '../model/types';
import type { PdfAnnotation } from '../model/annotationTypes';
import { PdfEditorCore } from './PdfEditorCore';

interface PdfFormEditorProps {
  pdf: PDFDocumentProxy;
  initialFields: PdfExerciseField[];
  initialAnnotations?: PdfAnnotation[];
  numPages: number;
  initialSourcePageIndices?: number[] | null;
  onChange?: (fields: PdfExerciseField[]) => void;
  onAnnotationsChange?: (annotations: PdfAnnotation[]) => void;
  /** Non-blocking warning from AcroForm extraction (E1.5). */
  extractionError?: string | null;
  onSourcePageIndicesChange?: (indices: number[] | null) => void;
  /** Called when PDF bytes change due to add pages merge. Parent should reload pdf proxy. */
  onPdfBytesChange?: (buffer: ArrayBuffer, pageCount: number) => void | Promise<void>;
  /** One-shot server ID reconciliation after persistence (E1.3). */
  idReconciliation?: PdfIdReconciliationRequest | null;
}

/**
 * Exercise PDF form editor — thin backward-compatible wrapper over the
 * shared `PdfEditorCore` runtime (same reducer, toolbar, viewer, dialogs and
 * exercise actions; identical props and behavior).
 *
 * Lesson embeds `PdfEditorCore` directly through its own thin canvas boundary
 * (no second viewer, page, toolbar, reducer or coordinate system).
 */
export function PdfFormEditor({
  pdf,
  initialFields,
  initialAnnotations = [],
  numPages,
  initialSourcePageIndices = null,
  onChange,
  onAnnotationsChange,
  extractionError = null,
  onSourcePageIndicesChange,
  onPdfBytesChange,
  idReconciliation = null,
}: PdfFormEditorProps): JSX.Element {
  return (
    <PdfEditorCore
      pdf={pdf}
      initialFields={initialFields}
      initialAnnotations={initialAnnotations}
      numPages={numPages}
      initialSourcePageIndices={initialSourcePageIndices}
      enableExerciseActions
      onPdfBytesChange={onPdfBytesChange}
      onFieldsChange={onChange}
      onAnnotationsChange={onAnnotationsChange}
      extractionError={extractionError}
      onSourcePageIndicesChange={onSourcePageIndicesChange}
      idReconciliation={idReconciliation}
    />
  );
}

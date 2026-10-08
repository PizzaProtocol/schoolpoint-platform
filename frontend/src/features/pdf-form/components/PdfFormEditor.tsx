import type { JSX } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { PdfExerciseField } from '../model/types';
import { PdfEditorCore } from './PdfEditorCore';

interface PdfFormEditorProps {
  pdf: PDFDocumentProxy;
  initialFields: PdfExerciseField[];
  numPages: number;
  initialSourcePageIndices?: number[] | null;
  onChange?: (fields: PdfExerciseField[]) => void;
  onSourcePageIndicesChange?: (indices: number[] | null) => void;
  /** Called when PDF bytes change due to add pages merge. Parent should reload pdf proxy. */
  onPdfBytesChange?: (buffer: ArrayBuffer, pageCount: number) => void | Promise<void>;
}

/**
 * Exercise PDF form editor — thin backward-compatible wrapper over the
 * shared `PdfEditorCore` runtime (same reducer, toolbar, viewer, dialogs and
 * exercise actions; identical props and behavior).
 *
 * Lesson embeds `PdfEditorCore` directly through its own thin canvas boundary
 * (no second viewer, page, toolbar, reducer or coordinate system).
 */
export function PdfFormEditor({ pdf, initialFields, numPages, initialSourcePageIndices = null, onChange, onSourcePageIndicesChange, onPdfBytesChange }: PdfFormEditorProps): JSX.Element {
  return (
    <PdfEditorCore
      pdf={pdf}
      initialFields={initialFields}
      numPages={numPages}
      initialSourcePageIndices={initialSourcePageIndices}
      enableExerciseActions
      onPdfBytesChange={onPdfBytesChange}
      onFieldsChange={onChange}
      onSourcePageIndicesChange={onSourcePageIndicesChange}
    />
  );
}

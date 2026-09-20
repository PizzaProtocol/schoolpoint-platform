import { create } from 'zustand';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { PdfExerciseDocumentDto } from '../../content-studio/exercises/api/pdfExerciseDocument.api';

interface PdfFullscreenState {
  isOpen: boolean;
  pdf: PDFDocumentProxy | null;
  pdfDocument: PdfExerciseDocumentDto | null;
  exerciseId: number | null;
  open: (params: { pdf: PDFDocumentProxy; pdfDocument: PdfExerciseDocumentDto; exerciseId: number }) => void;
  close: () => void;
}

export const usePdfFullscreenStore = create<PdfFullscreenState>((set) => ({
  isOpen: false,
  pdf: null,
  pdfDocument: null,
  exerciseId: null,
  open: ({ pdf, pdfDocument, exerciseId }) => set({ isOpen: true, pdf, pdfDocument, exerciseId }),
  close: () => set({ isOpen: false }),
}));

import { create } from 'zustand';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { PdfExerciseDocumentDto } from '../../content-studio/exercises/api/pdfExerciseDocument.api';

interface PdfFullscreenState {
  isOpen: boolean;
  pdf: PDFDocumentProxy | null;
  pdfDocument: PdfExerciseDocumentDto | null;
  exerciseId: number | null;
  /** Audio attached to the interactive card, passed through to the fullscreen viewer. */
  audioAssetId: string | null;
  audioTitle: string | null;
  readOnly: boolean;
  lessonId: number | null;
  /** Called when audio is attached/replaced/removed in the fullscreen viewer (edit mode). */
  onAttachAudio: ((result: { audioAssetId?: string; audioTitle?: string }) => void) | null;
  /** Live-update the audio snapshot so the fullscreen viewer re-renders the player without remount. */
  updateAudio: (params: { audioAssetId?: string | null; audioTitle?: string | null }) => void;
  open: (params: {
    pdf: PDFDocumentProxy;
    pdfDocument: PdfExerciseDocumentDto;
    exerciseId: number;
    audioAssetId?: string | null;
    audioTitle?: string | null;
    readOnly?: boolean;
    lessonId?: number | null;
    onAttachAudio?: (result: { audioAssetId?: string; audioTitle?: string }) => void;
  }) => void;
  close: () => void;
}

export const usePdfFullscreenStore = create<PdfFullscreenState>((set) => ({
  isOpen: false,
  pdf: null,
  pdfDocument: null,
  exerciseId: null,
  audioAssetId: null,
  audioTitle: null,
  readOnly: false,
  lessonId: null,
  onAttachAudio: null,
  updateAudio: ({ audioAssetId = null, audioTitle = null }) => set({ audioAssetId, audioTitle }),
  open: ({
    pdf,
    pdfDocument,
    exerciseId,
    audioAssetId = null,
    audioTitle = null,
    readOnly = false,
    lessonId = null,
    onAttachAudio = null,
  }) =>
    set({
      isOpen: true,
      pdf,
      pdfDocument,
      exerciseId,
      audioAssetId,
      audioTitle,
      readOnly,
      lessonId,
      onAttachAudio,
    }),
  close: () => set({ isOpen: false, pdf: null, pdfDocument: null, exerciseId: null }),
}));

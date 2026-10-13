import type { DocumentPanelKind } from '../model/pdfPanelStore';

/** Backend GET/PUT .../lessons/{lessonId}/editor-state response. */
export interface LessonEditorStateDto {
  /** Id of the PDF block expanded in the caller's panel (null = collapsed). */
  expandedPdfBlockId: string | null;
  updatedAt: string | null;
  /**
   * Active document kind (V195: `PDF` | `EPUB`; `null` = legacy row —
   * readers derive `PDF` from a present `expandedPdfBlockId`).
   */
  expandedBlockKind?: DocumentPanelKind | null;
  /** Id of the EPUB block expanded in the caller's panel (V195). */
  expandedEpubBlockId?: string | null;
  /** Personal EPUB reading progress (V195, opaque epub.js location). */
  epubLocation?: string | null;
}

/** PUT .../editor-state body. */
export interface LessonEditorStateUpdateDto {
  expandedPdfBlockId: string | null;
  /** V195: active document kind. Absent = legacy PDF-only path. */
  expandedBlockKind?: DocumentPanelKind | null;
  /** V195: open EPUB block id. */
  expandedEpubBlockId?: string | null;
  /** V195: personal EPUB reading progress. */
  epubLocation?: string | null;
}

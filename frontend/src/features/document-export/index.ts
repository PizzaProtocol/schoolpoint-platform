/**
 * document-export — Universal Document Preview + PDF Export subsystem.
 *
 * Provides the canonical ExportDocument model, domain mappers,
 * universal HTML renderer, and CSS for both browser preview and
 * server-side Playwright PDF generation.
 */

/* ── Types ──────────────────────────────────────────────────────────────── */

export type {
  ExportDocument,
  ExportExerciseDocument,
  ExportLessonDocument,
  ExportAudience,
  ExportLessonBlock,
  ExportQuestion,
  ExportChoiceQuestion,
  ExportOpenQuestion,
  ExportInputQuestion,
  ExportMatchingQuestion,
  ExportOrderingQuestion,
  ExportBlockChild,
  ExportInlineNode,
  ExportTextNode,
  ExportLinkNode,
  ExportInlineMark,
} from './types/ExportDocument';

/* ── Mappers ────────────────────────────────────────────────────────────── */

export { mapExerciseToExportDocument } from './mappers/exerciseMapper';
export { mapLessonToExportDocument } from './mappers/lessonMapper';

/* ── Renderer ───────────────────────────────────────────────────────────── */

export { renderToHtml } from './renderer/htmlRenderer';

/* ── Asset resolver ─────────────────────────────────────────────────────── */

export { resolveAssetToDataUrl, clearAssetCache } from './assetResolver';

/* ── Styles ─────────────────────────────────────────────────────────────── */

export { DOCUMENT_EXPORT_STYLES } from './styles/documentExport.css';

/* ── API ────────────────────────────────────────────────────────────────── */

export { documentExportApi } from './api/documentExportApi';
export type { DocumentExportApi } from './api/documentExportApi';

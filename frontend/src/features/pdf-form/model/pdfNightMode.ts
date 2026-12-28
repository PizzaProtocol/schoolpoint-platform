import { STORAGE_KEYS } from '../../../shared/utils/storageKeys';
import { createLocalPreference, type LocalPreference } from './localPreference';

/**
 * PDF page night mode (Phase 3 — page content only).
 *
 * Tri-state preference:
 * - `auto` — default: PDF page content is always shown in its original
 *   colours, regardless of the UI (shell) theme. Switching the interface
 *   light/dark must never invert the document.
 * - `on` / `off` — explicit manual choice from the PDF toolbar toggle; kept
 *   as PDF-only preference and never driven by the UI theme.
 *
 * The first manual toggle pins an explicit choice (legacy stored booleans
 * `'true'`/`'false'` migrate to `on`/`off`). PDF presentation state only —
 * UI theme is a separate concern (`data-sp-theme` / MUI palette).
 *
 * Display-only setting like the shell theme: `localStorage`-only, never
 * `PdfBlockData`, `LessonDocument`, fill values, the backend, coordinates
 * or the exported PDF bytes.
 */
export type PdfNightModePreference = 'auto' | 'on' | 'off';

export const DEFAULT_PDF_NIGHT_PREFERENCE: PdfNightModePreference = 'auto';

export const PDF_NIGHT_EVENT = 'sp:pdf-night-change';

function parsePdfNightPreference(raw: string | null): PdfNightModePreference {
  if (raw === 'auto' || raw === 'on' || raw === 'off') return raw;
  // Legacy Phase 3 booleans migrate to explicit choices (user already acted).
  if (raw === 'true') return 'on';
  if (raw === 'false') return 'off';
  return DEFAULT_PDF_NIGHT_PREFERENCE;
}

export const pdfNightPreference: LocalPreference<PdfNightModePreference> = createLocalPreference<PdfNightModePreference>({
  key: STORAGE_KEYS.PDF_NIGHT,
  fallback: DEFAULT_PDF_NIGHT_PREFERENCE,
  parse: parsePdfNightPreference,
  serialize: (value) => value,
  eventName: PDF_NIGHT_EVENT,
});

export function isPdfNightModePreference(value: unknown): value is PdfNightModePreference {
  return value === 'auto' || value === 'on' || value === 'off';
}

/**
 * Resolve the effective presentation. `auto` no longer follows the app theme:
 * PDF pages always render in their original colours regardless of the shell
 * theme. The shell theme (light/dark) only recolors the UI (toolbar, panels,
 * buttons, scrollbars, letterbox background) and must never invert the PDF
 * page raster. `on` / `off` remain explicit manual choices from the toolbar
 * toggle and are still honoured here.
 */
export function resolvePdfNightEnabled(preference: PdfNightModePreference, _appDark: boolean): boolean {
  void _appDark; // app theme intentionally ignored: PDF presentation is independent
  if (preference === 'on') return true;
  if (preference === 'off') return false;
  return false;
}

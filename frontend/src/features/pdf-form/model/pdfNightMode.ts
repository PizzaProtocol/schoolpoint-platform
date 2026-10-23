import { STORAGE_KEYS } from '../../../shared/utils/storageKeys';
import { createLocalPreference, type LocalPreference } from './localPreference';

/**
 * PDF page night mode (Phase 3 — page content only).
 *
 * Tri-state preference:
 * - `auto` — night mode follows the app theme (dark app → night on,
 *   light app → night off). This is the default for users who never toggled
 *   night mode, so a dark shell never ships with a white page out of the box.
 * - `on` / `off` — explicit manual choice from the toolbar toggle; the app
 *   theme no longer affects the page.
 *
 * The first manual toggle pins an explicit choice (legacy stored booleans
 * `'true'`/`'false'` migrate to `on`/`off`). Applies exclusively to the
 * pdf.js page raster (`.react-pdf__Page__canvas` CSS filter) — DOM/SVG layers
 * (text, fields, annotations, highlights, widgets) are never touched.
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
 * Resolve the effective presentation. `auto` delegates to the live app theme,
 * so app-theme switches propagate until the user pins an explicit choice.
 */
export function resolvePdfNightEnabled(preference: PdfNightModePreference, appDark: boolean): boolean {
  if (preference === 'on') return true;
  if (preference === 'off') return false;
  return appDark;
}

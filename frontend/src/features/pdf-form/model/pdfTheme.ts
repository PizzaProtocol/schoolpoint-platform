import { STORAGE_KEYS } from '../../../shared/utils/storageKeys';
import { createLocalPreference, type LocalPreference } from './localPreference';

/**
 * PDF shell theme preference (Phase 1 — viewer chrome only).
 *
 * - `system` — the PDF shell follows the live SchoolPoint app theme
 *   (MUI `palette.mode`, which already tracks `light | dark | system`).
 * - `light` / `dark` — the PDF shell is forced to that appearance
 *   regardless of the app theme.
 *
 * Display-only setting, following the EPUB reader-theme precedent
 * (`EpubThemeMode` in `lesson-editor/model/pdfPanelStore.ts`): it is stored
 * in `localStorage` and NEVER enters `PdfBlockData`, `LessonDocument`,
 * fill values, the backend, or PDF coordinates. The PDF page canvas itself
 * (`react-pdf` / pdf.js raster) is intentionally not themed here.
 */
export type PdfThemePreference = 'system' | 'light' | 'dark';

/** Resolved appearance of the PDF shell. Never `system`. */
export type PdfThemeEffective = 'light' | 'dark';

export const DEFAULT_PDF_THEME_PREFERENCE: PdfThemePreference = 'system';

/** Same-tab broadcast so several mounted PDF runtimes stay in sync. */
export const PDF_THEME_EVENT = 'sp:pdf-theme-change';

export function isPdfThemePreference(value: unknown): value is PdfThemePreference {
  return value === 'system' || value === 'light' || value === 'dark';
}

export function parsePdfThemePreference(value: unknown): PdfThemePreference {
  return isPdfThemePreference(value) ? value : DEFAULT_PDF_THEME_PREFERENCE;
}

export function readPdfThemePreference(): PdfThemePreference {
  return pdfThemePreference.read();
}

export function writePdfThemePreference(preference: PdfThemePreference): void {
  pdfThemePreference.write(preference);
}

/**
 * Shared storage handle (Phase 3 factory — same key, fallback, parsing and
 * event as before; `read`/`write` above delegate to it).
 */
export const pdfThemePreference: LocalPreference<PdfThemePreference> = createLocalPreference<PdfThemePreference>({
  key: STORAGE_KEYS.PDF_THEME,
  fallback: DEFAULT_PDF_THEME_PREFERENCE,
  parse: parsePdfThemePreference,
  serialize: (value) => value,
  eventName: PDF_THEME_EVENT,
});

/**
 * Resolve the effective shell appearance. `system` delegates to the live
 * app mode, so app-theme changes propagate automatically; forced modes are
 * independent of the app theme.
 */
export function resolvePdfThemeEffective(
  preference: PdfThemePreference,
  appMode: PdfThemeEffective,
): PdfThemeEffective {
  return preference === 'system' ? appMode : preference;
}

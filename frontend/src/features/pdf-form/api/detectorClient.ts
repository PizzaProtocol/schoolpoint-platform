import type { PdfDetectedLine, PdfExerciseField, PdfFieldBaseline } from '../model/types';
import { sortDetectedFieldsInReadingOrder, DEFAULT_ROW_TOLERANCE_PT } from '../pdf/fieldOrdering';
import { detectorFetch, toDetectorRequestError, type DetectorRequestOptions } from './detectorHttp';

interface DetectedRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DetectedFieldResponse {
  page: number;
  rect: DetectedRect;
  confidence: number;
  type?: string;
  source?: string;
  candidateType?: string | null;
  baseline?: PdfFieldBaseline | null;
}

export interface DetectedLineResponse {
  page: number;
  x0: number;
  x1: number;
  y: number;
  thickness?: number | null;
  source: string;
  classifiedAsField?: boolean;
}

export interface DetectionApiResponse {
  fields: DetectedFieldResponse[];
  diagnostics: {
    total_candidates: number;
    processing_time_ms: number;
    [key: string]: unknown;
  };
  /** Optional in older detector responses (backward compatible). */
  lines?: DetectedLineResponse[];
}

export interface PdfDetectionResult {
  fields: PdfExerciseField[];
  lines: PdfDetectedLine[];
  diagnostics: DetectionApiResponse['diagnostics'];
}

/** Array of fields with non-enumerable metadata attached for backward compat. */
export type PdfDetectedFieldList = PdfExerciseField[] & {
  readonly lines?: PdfDetectedLine[];
};

function normalizeDetectedLines(rawLines: DetectedLineResponse[] | undefined | null): PdfDetectedLine[] {
  if (!Array.isArray(rawLines)) return [];
  return rawLines
    .filter((line): line is DetectedLineResponse => {
      if (!line || typeof line !== 'object') return false;
      return (
        Number.isFinite(line.page)
        && Number.isFinite(line.x0)
        && Number.isFinite(line.x1)
        && Number.isFinite(line.y)
      );
    })
    .map((line) => ({
      page: Number(line.page),
      x0: Number(line.x0),
      x1: Number(line.x1),
      y: Number(line.y),
      ...(Number.isFinite(line.thickness) ? { thickness: Number(line.thickness) } : {}),
      source: typeof line.source === 'string' ? line.source : 'UNKNOWN',
      classifiedAsField: Boolean(line.classifiedAsField),
    }));
}

function attachLines(fields: PdfExerciseField[], lines: PdfDetectedLine[]): PdfDetectedFieldList {
  const result = fields as PdfDetectedFieldList;
  try {
    Object.defineProperty(result, 'lines', {
      value: lines,
      enumerable: false,
      configurable: true,
      writable: false,
    });
  } catch {
    // Non-extensible arrays still return fields; lines are available via the
    // richer detectFieldsWithMetaFromPdfBytes result.
  }
  return result;
}

const DETECTOR_ENDPOINT_PATH = '/api/detect-fields';
const LEGACY_PDF_ENDPOINT_PATH = '/api/pdf/detect-fields';
const DETECT_TEXT_ENDPOINT_PATH = '/api/detect-text';

export interface DetectorUrlEnv {
  /** Raw value of VITE_PDF_DETECTOR_URL (full endpoint URL or base URL). */
  url?: string;
  /** @deprecated kept for backward compatibility; no longer changes the default. */
  isDev?: boolean;
}

export interface DetectorUrls {
  detectFieldsUrl: string;
  legacyPdfUrl: string;
  detectTextUrl: string;
}

function normalizeDetectorEndpoint(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (trimmed.endsWith(DETECTOR_ENDPOINT_PATH)) return trimmed;
  if (trimmed.endsWith('/api')) return `${trimmed}/detect-fields`;
  return `${trimmed}${DETECTOR_ENDPOINT_PATH}`;
}

/**
 * Resolve detector endpoints from VITE_PDF_DETECTOR_URL.
 *
 * - Configured URL may be a full endpoint (`.../api/detect-fields`), an API
 *   prefix ending in `/api`, or an origin; every derived URL keeps its origin
 *   (explicit opt-in override only).
 * - Without configuration, always use same-origin backend proxy paths
 *   (`/api/detect-fields`, `/api/pdf/detect-fields`, `/api/detect-text`).
 *   The browser never talks to localhost:8000 directly: in dev Vite proxies
 *   `/api` to the backend, in production the reverse proxy does the same.
 */
export function resolveDetectorUrls(env: DetectorUrlEnv = {}): DetectorUrls {
  const configured = normalizeDetectorEndpoint(
    env.url ?? import.meta.env.VITE_PDF_DETECTOR_URL ?? '',
  );
  const detectFieldsUrl = configured || DETECTOR_ENDPOINT_PATH;
  const base = detectFieldsUrl.slice(0, -DETECTOR_ENDPOINT_PATH.length);
  return {
    detectFieldsUrl,
    legacyPdfUrl: `${base}${LEGACY_PDF_ENDPOINT_PATH}`,
    detectTextUrl: `${base}${DETECT_TEXT_ENDPOINT_PATH}`,
  };
}

const DETECTOR_URLS = resolveDetectorUrls();
const DETECTOR_API_URL = DETECTOR_URLS.detectFieldsUrl;
const LEGACY_PDF_URL = DETECTOR_URLS.legacyPdfUrl;

export function mapDetectedFieldsToExerciseFields(
  rawFields: DetectedFieldResponse[],
  /** 'top' for top-left origins (IMAGE); default 'bottom' keeps the PDF ordering. */
  opts?: { yOrigin?: 'bottom' | 'top' },
): PdfExerciseField[] {
  // Document reading order: page → top→bottom → left→right.
  // PDF rects use a bottom origin, IMAGE rects a top-left origin (see yOrigin).
  const sortedRaw = sortDetectedFieldsInReadingOrder(rawFields, DEFAULT_ROW_TOLERANCE_PT, opts?.yOrigin ?? 'bottom');

  return sortedRaw
    .map((f, index) => {
      const rect = {
        x: Number(f.rect.x.toFixed(1)),
        y: Number(f.rect.y.toFixed(1)),
        width: Number(f.rect.width.toFixed(1)),
        height: Number(f.rect.height.toFixed(1)),
      };
      // Central validation — never emit non-finite or non-positive rects
      if (!Number.isFinite(rect.x) || !Number.isFinite(rect.y) || !Number.isFinite(rect.width) || !Number.isFinite(rect.height) || rect.width <= 0 || rect.height <= 0) {
        if (import.meta.env.DEV) {
          console.warn('[pdf-detector] dropped invalid rect', f);
        }
        return null;
      }
      if (!Number.isInteger(f.page) || f.page < 0) {
        if (import.meta.env.DEV) console.warn('[pdf-detector] dropped invalid page', f);
        return null;
      }
      // Determine field type — backend now emits CHECKBOX as distinct semantic type
      const rawType = (f as DetectedFieldResponse).type ?? (f as DetectedFieldResponse).candidateType ?? (f as DetectedFieldResponse).source ?? 'TEXT';
      const isCheckbox = String(rawType).toUpperCase() === 'CHECKBOX';
      const fieldType = isCheckbox ? ('CHECKBOX' as const) : ('TEXT' as const);
      // Provenance passthrough for diagnostics (tooltips, source badges).
      // Prefer `source` (detector identity), fall back to geometry kind.
      const rawSource = (f as DetectedFieldResponse).source ?? (f as DetectedFieldResponse).candidateType ?? (f as DetectedFieldResponse).type;
      const detectionSource = rawSource != null ? String(rawSource).toUpperCase() : undefined;
      const detectionConfidence = Number.isFinite(f.confidence) ? Number(f.confidence) : undefined;
      const detectionCandidateType = typeof f.candidateType === 'string' && f.candidateType.trim()
        ? f.candidateType.toUpperCase()
        : undefined;
      const bas = f.baseline;
      const detectionBaseline = bas
        && Number.isFinite(bas.x0)
        && Number.isFinite(bas.x1)
        && Number.isFinite(bas.y)
        ? { x0: Number(bas.x0), x1: Number(bas.x1), y: Number(bas.y) }
        : undefined;
      return {
        id: crypto.randomUUID(),
        name: `field_${index + 1}`,
        type: fieldType,
        pageIndex: f.page,
        rect,
        readOnly: false,
        required: false,
        value: isCheckbox ? false : '',
        ...(detectionSource != null ? { detectionSource } : {}),
        ...(detectionConfidence !== undefined ? { detectionConfidence } : {}),
        ...(detectionCandidateType !== undefined ? { detectionCandidateType } : {}),
        ...(detectionBaseline !== undefined ? { detectionBaseline } : {}),
      } as PdfExerciseField;
    })
    .filter((v): v is PdfExerciseField => v !== null);
}

export async function detectFieldsWithMetaFromPdfBytes(
  pdfBytes: Uint8Array,
  requestOptions?: DetectorRequestOptions,
): Promise<PdfDetectionResult> {
  const formData = new FormData();
  const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
  formData.append('file', blob, 'document.pdf');

  // Try unified backend proxy endpoint first, fallback to legacy alias on 404.
  let response = await detectorFetch(DETECTOR_API_URL, { method: 'POST', body: formData }, requestOptions);
  if (response.status === 404) {
    response = await detectorFetch(LEGACY_PDF_URL, { method: 'POST', body: formData }, requestOptions);
  }

  if (!response.ok) {
    throw await toDetectorRequestError(response);
  }

  const data: DetectionApiResponse = await response.json();
  return {
    fields: mapDetectedFieldsToExerciseFields(data.fields),
    lines: normalizeDetectedLines(data.lines),
    diagnostics: data.diagnostics,
  };
}

export async function detectFieldsFromPdfBytes(
  pdfBytes: Uint8Array,
  requestOptions?: DetectorRequestOptions,
): Promise<PdfDetectedFieldList> {
  const result = await detectFieldsWithMetaFromPdfBytes(pdfBytes, requestOptions);
  return attachLines(result.fields, result.lines);
}

export interface ImageDetectionResult {
  fields: PdfExerciseField[];
  imageWidth: number;
  imageHeight: number;
  sourceType: string;
}

/**
 * Intersect a rect with the image bounds (canonical top-left pixels).
 * Oversized drags/detections are trimmed to the visible intersection instead of
 * collapsing onto the full image (an anchor-style `min(x, W - w)` clamp breaks
 * down when `w > W`, which window-level drags outside the image can produce).
 */
export function clampImageRect(
  rect: { x: number; y: number; width: number; height: number },
  imageWidth: number,
  imageHeight: number,
): { x: number; y: number; width: number; height: number } {
  const x1 = Math.max(0, Math.min(rect.x, imageWidth));
  const y1 = Math.max(0, Math.min(rect.y, imageHeight));
  const x2 = Math.max(0, Math.min(rect.x + rect.width, imageWidth));
  const y2 = Math.max(0, Math.min(rect.y + rect.height, imageHeight));
  return { x: x1, y: y1, width: Math.max(0, x2 - x1), height: Math.max(0, y2 - y1) };
}

const IMAGE_MIME_MAP: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  tiff: 'image/tiff',
  tif: 'image/tiff',
};

function mimeForFilename(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  return IMAGE_MIME_MAP[ext] ?? 'application/octet-stream';
}

export async function detectFieldsFromImageBytes(
  imageBytes: Uint8Array,
  filename: string,
  requestOptions?: DetectorRequestOptions,
): Promise<ImageDetectionResult> {
  const mime = mimeForFilename(filename);
  const formData = new FormData();
  const blob = new Blob([new Uint8Array(imageBytes)], { type: mime });
  formData.append('file', blob, filename);

  const response = await detectorFetch(DETECTOR_API_URL, { method: 'POST', body: formData }, requestOptions);

  if (!response.ok) {
    throw await toDetectorRequestError(response);
  }

  const data = (await response.json()) as DetectionApiResponse & {
    diagnostics: { sourceType?: string; pages?: Array<{ pageIndex: number; width: number; height: number }>; image_dimensions?: { width: number; height: number } };
  };
  // TEMP-DIAG (runtime checkbox audit, remove after root-cause is fixed):
  // raw API counts before any frontend mapping. No PII — types/coords only.
  const fields = mapDetectedFieldsToExerciseFields(data.fields, { yOrigin: 'top' });
  const pages = data.diagnostics.pages ?? [];
  const imgDims = data.diagnostics.image_dimensions;
  const width = pages[0]?.width ?? imgDims?.width ?? 0;
  const height = pages[0]?.height ?? imgDims?.height ?? 0;
  return {
    fields,
    imageWidth: width,
    imageHeight: height,
    sourceType: data.diagnostics.sourceType ?? 'IMAGE',
  };
}

export async function detectFieldsFromDocumentBytes(
  bytes: Uint8Array,
  filename: string,
  requestOptions?: DetectorRequestOptions,
): Promise<{ fields: PdfExerciseField[]; lines: PdfDetectedLine[]; width?: number; height?: number; sourceType: string }> {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.pdf')) {
    const result = await detectFieldsWithMetaFromPdfBytes(bytes, requestOptions);
    return { fields: result.fields, lines: result.lines, sourceType: 'PDF' };
  }
  const res = await detectFieldsFromImageBytes(bytes, filename, requestOptions);
  return { fields: res.fields, lines: [], width: res.imageWidth, height: res.imageHeight, sourceType: res.sourceType };
}

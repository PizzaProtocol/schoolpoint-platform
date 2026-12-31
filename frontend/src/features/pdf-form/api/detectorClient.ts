import type { PdfDetectedLine, PdfExerciseField, PdfFieldBaseline } from '../model/types';
import { sortDetectedFieldsInReadingOrder, DEFAULT_ROW_TOLERANCE_PT } from '../pdf/fieldOrdering';
import { detectorFetch, toDetectorRequestError, type DetectorRequestOptions } from './detectorHttp';
import { detectFallbackImageFieldsFromBytes } from './fallbackImageLineDetector';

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

// IMAGE-only raster candidate validation. The raster detectors sometimes
// return page-wide frames over headers/instructions or tall multi-line
// regions instead of blank input lines; keep only field-like geometry and
// normalize/clamp it to the image bounds.
//
// Geometry is expressed in the image's original pixel space (the same space
// as naturalWidth/naturalHeight); IMAGE rects are top-left pixels. The
// detector service emits line fields with a standard 15pt height (~31px at
// 150dpi), so a wide instruction/text row is typically only ~30px tall and
// must be rejected by a fixed/capped row-height rule rather than by a
// height ratio that grows with very tall images.
const IMAGE_FILTER_MIN_TEXT_WIDTH_PX = 20;
const IMAGE_FILTER_MIN_TEXT_HEIGHT_PX = 8;
const IMAGE_FILTER_MIN_CHECKBOX_SIDE_PX = 8;
const IMAGE_FILTER_MAX_TEXT_WIDTH_RATIO = 0.72;
const IMAGE_FILTER_MAX_TEXT_HEIGHT_RATIO = 0.12;
const IMAGE_FILTER_MAX_TEXT_AREA_RATIO = 0.08;
const IMAGE_FILTER_MAX_TEXT_ASPECT = 26;
const IMAGE_FILTER_MIN_TEXT_ASPECT = 0.6;
const IMAGE_FILTER_HEADER_WIDTH_RATIO = 0.45;
const IMAGE_FILTER_HEADER_MIN_HEIGHT_PX = 22;
const IMAGE_FILTER_HEADER_HEIGHT_RATIO = 0.02;
const IMAGE_FILTER_HEADER_MAX_HEIGHT_PX = 28;
const IMAGE_FILTER_LARGE_FRAME_WIDTH_RATIO = 0.35;
const IMAGE_FILTER_LARGE_FRAME_HEIGHT_RATIO = 0.04;
const IMAGE_FILTER_LARGE_FRAME_MAX_HEIGHT_PX = 48;
const IMAGE_FILTER_MIN_VISIBLE_RATIO = 0.35;
const IMAGE_FILTER_MIN_CHECKBOX_MAX_SIDE_PX = 48;
const IMAGE_FILTER_MAX_CHECKBOX_MAX_SIDE_PX = 128;
const IMAGE_FILTER_MAX_CHECKBOX_SIDE_RATIO = 0.12;
const IMAGE_FILTER_MAX_CHECKBOX_ASPECT = 1.8;

export interface ImageDetectionBounds {
  width: number;
  height: number;
}

export interface ImageFieldDetectionOptions {
  /** 'top' for top-left origins (IMAGE); default 'bottom' keeps the PDF ordering. */
  yOrigin?: 'bottom' | 'top';
  /** IMAGE bounds in pixels — enables raster geometry validation/clamping. */
  imageWidth?: number;
  imageHeight?: number;
}

function roundRect(rect: { x: number; y: number; width: number; height: number }) {
  return {
    x: Number(rect.x.toFixed(1)),
    y: Number(rect.y.toFixed(1)),
    width: Number(rect.width.toFixed(1)),
    height: Number(rect.height.toFixed(1)),
  };
}

/** Validate/clamp one IMAGE candidate rect; returns null when it is not a field. */
export function validateImageDetectedRect(
  rect: { x: number; y: number; width: number; height: number },
  type: 'TEXT' | 'CHECKBOX',
  bounds: ImageDetectionBounds,
): { x: number; y: number; width: number; height: number } | null {
  const { width: W, height: H } = bounds;
  if (!(W > 0) || !(H > 0)) return null;
  if (
    !Number.isFinite(rect.x) || !Number.isFinite(rect.y)
    || !Number.isFinite(rect.width) || !Number.isFinite(rect.height)
  ) {
    return null;
  }
  if (rect.width <= 0 || rect.height <= 0) return null;

  const clamped = clampImageRect(rect, W, H);
  // Reject shifted/off-canvas detections instead of silently clamping a
  // mostly-outside box into a plausible-looking field.
  const rawArea = rect.width * rect.height;
  const visibleRatio = rawArea > 0 ? (clamped.width * clamped.height) / rawArea : 0;
  if (visibleRatio < IMAGE_FILTER_MIN_VISIBLE_RATIO) return null;

  const normalized = roundRect(clamped);
  if (normalized.width <= 0 || normalized.height <= 0) return null;

  const widthRatio = normalized.width / W;
  const heightRatio = normalized.height / H;
  const areaRatio = (normalized.width * normalized.height) / (W * H);
  const aspect = normalized.width / normalized.height;

  if (type === 'CHECKBOX') {
    if (
      normalized.width < IMAGE_FILTER_MIN_CHECKBOX_SIDE_PX
      || normalized.height < IMAGE_FILTER_MIN_CHECKBOX_SIDE_PX
    ) {
      return null;
    }
    // Checkboxes are compact near-squares, never huge page frames.
    const maxSide = Math.min(
      IMAGE_FILTER_MAX_CHECKBOX_MAX_SIDE_PX,
      Math.max(IMAGE_FILTER_MIN_CHECKBOX_MAX_SIDE_PX, Math.min(W, H) * IMAGE_FILTER_MAX_CHECKBOX_SIDE_RATIO),
    );
    if (normalized.width > maxSide || normalized.height > maxSide) return null;
    if (aspect < 1 / IMAGE_FILTER_MAX_CHECKBOX_ASPECT || aspect > IMAGE_FILTER_MAX_CHECKBOX_ASPECT) {
      return null;
    }
    return normalized;
  }

  // TEXT line / blank candidates
  if (
    normalized.width < IMAGE_FILTER_MIN_TEXT_WIDTH_PX
    || normalized.height < IMAGE_FILTER_MIN_TEXT_HEIGHT_PX
  ) {
    return null;
  }
  if (widthRatio > IMAGE_FILTER_MAX_TEXT_WIDTH_RATIO) return null;
  if (heightRatio > IMAGE_FILTER_MAX_TEXT_HEIGHT_RATIO) return null;
  if (areaRatio > IMAGE_FILTER_MAX_TEXT_AREA_RATIO) return null;
  if (aspect > IMAGE_FILTER_MAX_TEXT_ASPECT || aspect < IMAGE_FILTER_MIN_TEXT_ASPECT) return null;
  // Large container-like rectangles (wide and taller than a single text row)
  // swallow instructions/whole answer areas rather than a single blank.
  const largeFrameHeight = Math.max(
    IMAGE_FILTER_HEADER_MIN_HEIGHT_PX,
    Math.min(IMAGE_FILTER_LARGE_FRAME_MAX_HEIGHT_PX, H * IMAGE_FILTER_LARGE_FRAME_HEIGHT_RATIO),
  );
  if (
    widthRatio >= IMAGE_FILTER_LARGE_FRAME_WIDTH_RATIO
    && normalized.height >= largeFrameHeight
  ) {
    return null;
  }
  // Wide + tall enough to be a full instruction/header text row, not a
  // single-line input blank (long answer lines stay thin and pass). The
  // row-height reference is capped so very tall images do not keep raising
  // the threshold and letting ~30px text rows through.
  const headerRowHeight = Math.min(
    IMAGE_FILTER_HEADER_MAX_HEIGHT_PX,
    Math.max(IMAGE_FILTER_HEADER_MIN_HEIGHT_PX, H * IMAGE_FILTER_HEADER_HEIGHT_RATIO),
  );
  if (
    widthRatio >= IMAGE_FILTER_HEADER_WIDTH_RATIO
    && normalized.height >= headerRowHeight
  ) {
    return null;
  }
  return normalized;
}

function containmentRatio(
  inner: { x: number; y: number; width: number; height: number },
  outer: { x: number; y: number; width: number; height: number },
): number {
  const ix1 = Math.max(inner.x, outer.x);
  const iy1 = Math.max(inner.y, outer.y);
  const ix2 = Math.min(inner.x + inner.width, outer.x + outer.width);
  const iy2 = Math.min(inner.y + inner.height, outer.y + outer.height);
  if (ix2 <= ix1 || iy2 <= iy1) return 0;
  const inter = (ix2 - ix1) * (iy2 - iy1);
  const area = inner.width * inner.height;
  return area > 0 ? inter / area : 0;
}

/**
 * IMAGE candidate sanitizer (idempotent). Drops invalid/oversized/header-like
 * frames and large container rects that swallow a smaller valid field inside
 * them, clamps survivors to the image bounds and rounds coordinates.
 */
export function sanitizeImageDetectedFields(
  fields: PdfExerciseField[],
  imageWidth: number,
  imageHeight: number,
): PdfExerciseField[] {
  if (!(imageWidth > 0) || !(imageHeight > 0)) return fields;
  const bounds = { width: imageWidth, height: imageHeight };
  const normalized: PdfExerciseField[] = [];
  for (const field of fields) {
    const rect = validateImageDetectedRect(
      field.rect,
      field.type === 'CHECKBOX' ? 'CHECKBOX' : 'TEXT',
      bounds,
    );
    if (!rect) continue;
    normalized.push({ ...field, rect });
  }
  if (normalized.length <= 1) return normalized;
  return normalized.filter((candidate, idx) => {
    const area = candidate.rect.width * candidate.rect.height;
    return !normalized.some((other, j) => {
      if (j === idx) return false;
      const otherArea = other.rect.width * other.rect.height;
      // Only a meaningfully smaller inner candidate proves that this rect is
      // a container/swallowed frame; keep equal-size duplicates untouched.
      if (otherArea >= area * 0.9) return false;
      const containsSmaller =
        candidate.rect.width > other.rect.width * 1.1
        || candidate.rect.height > other.rect.height * 1.1;
      return containsSmaller && containmentRatio(other.rect, candidate.rect) >= 0.85;
    });
  });
}

export function mapDetectedFieldsToExerciseFields(
  rawFields: DetectedFieldResponse[],
  opts?: ImageFieldDetectionOptions,
): PdfExerciseField[] {
  // Document reading order: page → top→bottom → left→right.
  // PDF rects use a bottom origin, IMAGE rects a top-left origin (see yOrigin).
  const sortedRaw = sortDetectedFieldsInReadingOrder(rawFields, DEFAULT_ROW_TOLERANCE_PT, opts?.yOrigin ?? 'bottom');
  const bounds = opts?.imageWidth != null && opts?.imageHeight != null
    && opts.imageWidth > 0 && opts.imageHeight > 0
    ? { width: opts.imageWidth, height: opts.imageHeight }
    : null;

  const mapped = sortedRaw
    .map((f, index) => {
      const rect = roundRect({
        x: f.rect.x,
        y: f.rect.y,
        width: f.rect.width,
        height: f.rect.height,
      });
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
      const validatedRect = bounds
        ? validateImageDetectedRect(rect, fieldType, bounds)
        : rect;
      if (!validatedRect) {
        if (import.meta.env.DEV) {
          console.warn('[pdf-detector] dropped non-field image rect', f);
        }
        return null;
      }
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
        rect: validatedRect,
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

  return bounds ? sanitizeImageDetectedFields(mapped, bounds.width, bounds.height) : mapped;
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
  knownDimensions?: ImageDetectionBounds,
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
  const pages = data.diagnostics.pages ?? [];
  const imgDims = data.diagnostics.image_dimensions;
  const positive = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
  // Dimensions are needed BEFORE mapping so raster candidates can be clamped
  // and filtered against the true image bounds. Server diagnostics are
  // authoritative; caller-known dimensions are a fallback when absent.
  const width = positive(pages[0]?.width) || positive(imgDims?.width) || positive(knownDimensions?.width);
  const height = positive(pages[0]?.height) || positive(imgDims?.height) || positive(knownDimensions?.height);
  let fields = mapDetectedFieldsToExerciseFields(data.fields ?? [], {
    yOrigin: 'top',
    imageWidth: width > 0 ? width : undefined,
    imageHeight: height > 0 ? height : undefined,
  });
  if (fields.length === 0) {
    // Primary detector returned nothing usable (empty response or only noisy
    // instruction/whole-line frames that were filtered out): fall back to a
    // local underline scan so real fill-in blanks are still found.
    fields = await detectFallbackImageFieldsFromBytes(
      imageBytes,
      width || knownDimensions?.width || 0,
      height || knownDimensions?.height || 0,
    );
  }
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

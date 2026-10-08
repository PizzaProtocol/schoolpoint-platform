import type { PdfExerciseField } from '../model/types';
import { sortDetectedFieldsInReadingOrder, DEFAULT_ROW_TOLERANCE_PT } from '../pdf/fieldOrdering';

interface DetectedRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface DetectedFieldResponse {
  page: number;
  rect: DetectedRect;
  confidence: number;
  type?: string;
  source?: string;
  candidateType?: string;
}

interface DetectionApiResponse {
  fields: DetectedFieldResponse[];
  diagnostics: {
    total_candidates: number;
    processing_time_ms: number;
  };
}

const DETECTOR_API_URL =
  import.meta.env.VITE_PDF_DETECTOR_URL ||
  'http://localhost:8000/api/detect-fields';

const LEGACY_PDF_URL = 'http://localhost:8000/api/pdf/detect-fields';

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
      } as PdfExerciseField;
    })
    .filter((v): v is PdfExerciseField => v !== null);
}

export async function detectFieldsFromPdfBytes(
  pdfBytes: Uint8Array
): Promise<PdfExerciseField[]> {
  const formData = new FormData();
  const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
  formData.append('file', blob, 'document.pdf');

  // Try unified endpoint first, fallback to legacy for backward compat
  let response = await fetch(DETECTOR_API_URL, {
    method: 'POST',
    body: formData,
  });
  if (response.status === 404) {
    response = await fetch(LEGACY_PDF_URL, { method: 'POST', body: formData });
  }

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Detector error (${response.status}): ${errorText}`);
  }

  const data: DetectionApiResponse = await response.json();
  return mapDetectedFieldsToExerciseFields(data.fields);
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
  filename: string
): Promise<ImageDetectionResult> {
  const mime = mimeForFilename(filename);
  const formData = new FormData();
  const blob = new Blob([new Uint8Array(imageBytes)], { type: mime });
  formData.append('file', blob, filename);

  const response = await fetch(DETECTOR_API_URL, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Detector error (${response.status}): ${errorText}`);
  }

  const data = (await response.json()) as DetectionApiResponse & {
    diagnostics: { sourceType?: string; pages?: Array<{ pageIndex: number; width: number; height: number }>; image_dimensions?: { width: number; height: number } };
  };
  // TEMP-DIAG (runtime checkbox audit, remove after root-cause is fixed):
  // raw API counts before any frontend mapping. No PII — types/coords only.
  if (import.meta.env.DEV || import.meta.env.VITE_DETECT_DIAG === '1') {
    const rawByType = new Map<string, number>();
    for (const f of data.fields) {
      const t = String(f.type ?? f.candidateType ?? f.source ?? 'UNKNOWN').toUpperCase();
      rawByType.set(t, (rawByType.get(t) ?? 0) + 1);
    }
    console.debug('[diag-detect] raw API response', {
      total: data.fields.length,
      byType: Object.fromEntries(rawByType),
      checkboxes: data.fields
        .filter((f) => String(f.type ?? '').toUpperCase() === 'CHECKBOX')
        .map((f, i) => ({ index: i, rect: f.rect, confidence: f.confidence })),
    });
  }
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
  filename: string
): Promise<{ fields: PdfExerciseField[]; width?: number; height?: number; sourceType: string }> {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.pdf')) {
    const fields = await detectFieldsFromPdfBytes(bytes);
    return { fields, sourceType: 'PDF' };
  }
  const res = await detectFieldsFromImageBytes(bytes, filename);
  return { fields: res.fields, width: res.imageWidth, height: res.imageHeight, sourceType: res.sourceType };
}

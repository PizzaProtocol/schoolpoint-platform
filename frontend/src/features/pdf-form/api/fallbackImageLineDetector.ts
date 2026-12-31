import type { PdfExerciseField, PdfRect } from '../model/types';

/**
 * Local fallback detector for IMAGE worksheets: finds isolated, dark,
 * low-chroma horizontal underline segments (fill-in blanks) directly in the
 * raster pixels. Used only when the remote detector returns no usable fields,
 * so it never competes with the primary detector and never resurrects noisy
 * whole-line/instruction frames.
 */
const FALLBACK_MAX_WORK_SIDE = 1600;
const FALLBACK_MIN_IMAGE_BYTES = 512;
const FALLBACK_MAX_CHROMA = 45;
const FALLBACK_MIN_RUN_WIDTH_RATIO = 0.08;
const FALLBACK_MAX_RUN_WIDTH_RATIO = 0.45;
const FALLBACK_MIN_RUN_DENSITY = 0.8;
const FALLBACK_MAX_LINE_THICKNESS_RATIO = 0.008;
const FALLBACK_MAX_CLEARANCE_DENSITY = 0.04;

function mimeForImageBytes(bytes: Uint8Array): string {
  if (
    bytes.length >= 8
    && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
  ) {
    return 'image/png';
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes.length >= 12
    && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return 'application/octet-stream';
}

interface HorizontalLine {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

function buildInkMask(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
): Uint8Array | null {
  const pixels = width * height;
  if (pixels <= 0 || rgba.length < pixels * 4) return null;
  const lum = new Uint8Array(pixels);
  const hist = new Uint32Array(256);
  for (let i = 0, p = 0; i < pixels; i += 1, p += 4) {
    const r = rgba[p];
    const g = rgba[p + 1];
    const b = rgba[p + 2];
    const l = Math.max(0, Math.min(255, Math.round(0.299 * r + 0.587 * g + 0.114 * b)));
    lum[i] = l;
    hist[l] += 1;
  }
  const target = pixels * 0.9;
  let acc = 0;
  let p90 = 255;
  for (let v = 0; v < 256; v += 1) {
    acc += hist[v];
    if (acc >= target) {
      p90 = v;
      break;
    }
  }
  const threshold = p90 - Math.max(22, 0.12 * p90);
  const ink = new Uint8Array(pixels);
  for (let i = 0, p = 0; i < pixels; i += 1, p += 4) {
    const r = rgba[p];
    const g = rgba[p + 1];
    const b = rgba[p + 2];
    const chroma = Math.max(r, g, b) - Math.min(r, g, b);
    if (lum[i] <= threshold && chroma <= FALLBACK_MAX_CHROMA) ink[i] = 1;
  }
  return ink;
}

/** Returns thin isolated underline rectangles in the same coordinate space as rgba. */
export function detectUnderlineRectsFromRgba(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
): PdfRect[] {
  if (!(width > 0) || !(height > 0)) return [];
  const ink = buildInkMask(rgba, width, height);
  if (!ink) return [];

  const minLen = Math.max(20, Math.round(width * FALLBACK_MIN_RUN_WIDTH_RATIO));
  const maxLen = Math.round(width * FALLBACK_MAX_RUN_WIDTH_RATIO);
  const gapTolerance = Math.max(1, Math.round(width * 0.002));
  const rawRuns: HorizontalLine[] = [];

  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * width;
    let runStart = -1;
    let lastInk = -1;
    let inkCount = 0;
    for (let x = 0; x <= width; x += 1) {
      const isInk = x < width && ink[rowOffset + x] === 1;
      if (isInk) {
        if (runStart < 0) {
          runStart = x;
          inkCount = 0;
        }
        lastInk = x;
        inkCount += 1;
      } else if (runStart >= 0 && (x === width || x - lastInk > gapTolerance)) {
        const end = lastInk + 1;
        const runWidth = end - runStart;
        if (runWidth >= minLen && runWidth <= maxLen && inkCount / runWidth >= FALLBACK_MIN_RUN_DENSITY) {
          rawRuns.push({ x0: runStart, x1: end, y0: y, y1: y });
        }
        runStart = -1;
        lastInk = -1;
        inkCount = 0;
      }
    }
  }

  const xTolerance = Math.max(2, width * 0.015);
  const grouped: HorizontalLine[] = [];
  for (const run of rawRuns) {
    let target: HorizontalLine | null = null;
    for (let i = grouped.length - 1; i >= 0; i -= 1) {
      const line = grouped[i];
      if (run.y0 - line.y1 > 1) continue;
      if (Math.abs(run.x0 - line.x0) > xTolerance || Math.abs(run.x1 - line.x1) > xTolerance) continue;
      const runW = run.x1 - run.x0;
      const lineW = line.x1 - line.x0;
      const overlap = Math.min(run.x1, line.x1) - Math.max(run.x0, line.x0);
      if (overlap / Math.max(1, Math.min(runW, lineW)) < 0.85) continue;
      target = line;
      break;
    }
    if (target) {
      target.y1 = Math.max(target.y1, run.y1);
      target.x0 = Math.min(target.x0, run.x0);
      target.x1 = Math.max(target.x1, run.x1);
    } else {
      grouped.push({ ...run });
    }
  }

  const maxThickness = Math.max(4, Math.round(height * FALLBACK_MAX_LINE_THICKNESS_RATIO));
  const result: PdfRect[] = [];
  for (const line of grouped) {
    const lineWidth = line.x1 - line.x0;
    const lineHeight = line.y1 - line.y0 + 1;
    if (lineHeight > maxThickness) continue;
    if (lineWidth < width * FALLBACK_MIN_RUN_WIDTH_RATIO) continue;
    if (lineWidth > width * FALLBACK_MAX_RUN_WIDTH_RATIO) continue;
    if (lineWidth / Math.max(1, lineHeight) < 8) continue;

    const pad = Math.max(2, Math.round(width * 0.004));
    const x0 = Math.max(0, line.x0 + pad);
    const x1 = Math.min(width, line.x1 - pad);
    if (x1 - x0 < width * 0.06) continue;
    const band = Math.max(4, lineHeight * 2 + 3);
    const aboveStart = Math.max(0, line.y0 - band);
    const belowEnd = Math.min(height, line.y1 + 1 + band);
    let aboveInk = 0;
    let aboveTotal = 0;
    for (let y = aboveStart; y < line.y0; y += 1) {
      const rowOffset = y * width;
      for (let x = x0; x < x1; x += 1) {
        aboveInk += ink[rowOffset + x];
        aboveTotal += 1;
      }
    }
    if (aboveTotal > 0 && aboveInk / aboveTotal > FALLBACK_MAX_CLEARANCE_DENSITY) continue;
    let belowInk = 0;
    let belowTotal = 0;
    for (let y = line.y1 + 1; y < belowEnd; y += 1) {
      const rowOffset = y * width;
      for (let x = x0; x < x1; x += 1) {
        belowInk += ink[rowOffset + x];
        belowTotal += 1;
      }
    }
    if (belowTotal > 0 && belowInk / belowTotal > FALLBACK_MAX_CLEARANCE_DENSITY) continue;

    result.push({
      x: line.x0,
      y: line.y0,
      width: lineWidth,
      height: lineHeight,
    });
  }
  return result;
}

function buildFieldsFromUnderlines(
  lines: PdfRect[],
  sourceWidth: number,
  sourceHeight: number,
  targetWidth: number,
  targetHeight: number,
): PdfExerciseField[] {
  if (lines.length === 0 || !(sourceWidth > 0) || !(sourceHeight > 0)) return [];
  const scaleX = targetWidth / sourceWidth;
  const scaleY = targetHeight / sourceHeight;
  // Keep the fallback field box proportional to the image itself. The remote
  // detector emits a fixed ~31px dot-space height, which looks enormous on
  // low-resolution worksheets (e.g. ~400px-wide PNGs) when upscaled in UI.
  const fieldHeight = Math.max(10, Math.min(56, Math.round(targetWidth * 0.022)));

  const fields = lines.map((line) => {
    const naturalX = Math.round(line.x * scaleX);
    const naturalLineY = Math.round(line.y * scaleY);
    const naturalWidth = Math.max(20, Math.round(line.width * scaleX));
    const naturalLineHeight = Math.max(1, Math.round(line.height * scaleY));
    const x = Math.max(0, Math.min(naturalX, Math.max(0, targetWidth - 20)));
    const width = Math.max(20, Math.min(naturalWidth, targetWidth - x));
    // Sit the input box on the underline: the line must be near the bottom
    // edge, not straddle the middle of the field.
    const bottomPadding = Math.max(1, Math.round(fieldHeight * 0.18));
    const desiredY = naturalLineY - fieldHeight + naturalLineHeight + bottomPadding;
    const y = Math.max(0, Math.min(desiredY, Math.max(0, targetHeight - fieldHeight)));
    const height = Math.max(1, Math.min(fieldHeight, targetHeight - y));
    return { x, y, width, height };
  });

  fields.sort((a, b) => a.y - b.y || a.x - b.x);
  return fields.map((rect, index) => ({
    id: crypto.randomUUID(),
    name: `field_${index + 1}`,
    type: 'TEXT',
    pageIndex: 0,
    rect,
    value: '',
    required: false,
    readOnly: false,
    detectionSource: 'LOCAL_LINE',
    detectionCandidateType: 'UNDERLINE',
    detectionConfidence: 0.6,
  }));
}

export function detectFallbackFieldsFromRgba(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
): PdfExerciseField[] {
  const lines = detectUnderlineRectsFromRgba(rgba, width, height);
  return buildFieldsFromUnderlines(lines, width, height, width, height);
}

/**
 * Decode the uploaded image in-browser, downscale for scanning speed, and
 * convert detected underlines back to original image pixels.
 */
export async function detectFallbackImageFieldsFromBytes(
  bytes: Uint8Array,
  imageWidth: number,
  imageHeight: number,
): Promise<PdfExerciseField[]> {
  if (bytes.length < FALLBACK_MIN_IMAGE_BYTES) return [];
  if (
    typeof document === 'undefined'
    || typeof Image === 'undefined'
    || typeof URL === 'undefined'
    || typeof URL.createObjectURL !== 'function'
    || typeof document.createElement !== 'function'
  ) {
    return [];
  }
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: mimeForImageBytes(bytes) }));
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('IMAGE_DECODE_FAILED'));
      element.src = url;
    });
    const naturalWidth = img.naturalWidth || imageWidth;
    const naturalHeight = img.naturalHeight || imageHeight;
    if (!(naturalWidth > 0) || !(naturalHeight > 0)) return [];
    const scale = Math.min(1, FALLBACK_MAX_WORK_SIDE / Math.max(naturalWidth, naturalHeight));
    const workWidth = Math.max(1, Math.round(naturalWidth * scale));
    const workHeight = Math.max(1, Math.round(naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = workWidth;
    canvas.height = workHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return [];
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, workWidth, workHeight);
    ctx.drawImage(img, 0, 0, workWidth, workHeight);
    const imageData = ctx.getImageData(0, 0, workWidth, workHeight);
    const lines = detectUnderlineRectsFromRgba(imageData.data, workWidth, workHeight);
    const targetWidth = imageWidth > 0 ? imageWidth : naturalWidth;
    const targetHeight = imageHeight > 0 ? imageHeight : naturalHeight;
    return buildFieldsFromUnderlines(lines, workWidth, workHeight, targetWidth, targetHeight);
  } catch {
    return [];
  } finally {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  }
}

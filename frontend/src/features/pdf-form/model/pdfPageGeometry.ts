import { PDFDocument } from 'pdf-lib';

/**
 * Per-source-page PDF geometry sent to the backend for validation (E1.2).
 * Coordinates are unrotated PDF user-space points (CropBox from pdf.js `page.view`).
 */
export interface PdfPageGeometry {
  pageIndex: number;
  widthPt: number;
  heightPt: number;
  rotation: number;
  cropBoxX: number;
  cropBoxY: number;
  cropBoxWidth: number;
  cropBoxHeight: number;
}

export interface PdfJsPageLike {
  view?: number[];
  rotate?: number;
}

export interface PdfJsDocumentLike {
  numPages: number;
  getPage(pageNumber: number): Promise<PdfJsPageLike>;
}

const ALLOWED_ROTATIONS = new Set([0, 90, 180, 270]);

function normalizeRotation(raw: unknown): number {
  const value = Number(raw ?? 0);
  if (!Number.isFinite(value)) return 0;
  const normalized = ((Math.round(value / 90) * 90) % 360 + 360) % 360;
  return ALLOWED_ROTATIONS.has(normalized) ? normalized : 0;
}

/**
 * Extracts page geometry from a loaded pdf.js document proxy:
 * `page.view` = CropBox intersect MediaBox ([xMin,yMin,xMax,yMax]),
 * `page.rotate` = page /Rotate.
 */
export async function extractPdfPageGeometry(pdf: PdfJsDocumentLike): Promise<PdfPageGeometry[]> {
  const result: PdfPageGeometry[] = [];
  for (let i = 0; i < pdf.numPages; i++) {
    const page = await pdf.getPage(i + 1);
    const view = page.view;
    if (!Array.isArray(view) || view.length !== 4) {
      throw new Error(`Invalid PDF page view for page ${i}`);
    }
    const [x0, y0, x1, y1] = view.map(Number);
    if (![x0, y0, x1, y1].every(Number.isFinite) || x1 <= x0 || y1 <= y0) {
      throw new Error(`Invalid PDF page bounds for page ${i}: ${JSON.stringify(view)}`);
    }
    const width = x1 - x0;
    const height = y1 - y0;
    result.push({
      pageIndex: i,
      widthPt: width,
      heightPt: height,
      rotation: normalizeRotation(page.rotate),
      cropBoxX: x0,
      cropBoxY: y0,
      cropBoxWidth: width,
      cropBoxHeight: height,
    });
  }
  return result;
}

/**
 * Fallback extraction from raw PDF bytes (used after client-side add-pages merge,
 * where no freshly loaded PDFDocumentProxy exists yet).
 */
export async function extractPdfPageGeometryFromBytes(
  bytes: ArrayBuffer | Uint8Array,
): Promise<PdfPageGeometry[]> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  return doc.getPages().map((page, pageIndex) => {
    const crop = page.getCropBox();
    const rotation = normalizeRotation(page.getRotation().angle);
    const width = crop.width;
    const height = crop.height;
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      throw new Error(`Invalid PDF page size for page ${pageIndex}`);
    }
    return {
      pageIndex,
      widthPt: width,
      heightPt: height,
      rotation,
      cropBoxX: crop.x,
      cropBoxY: crop.y,
      cropBoxWidth: width,
      cropBoxHeight: height,
    };
  });
}

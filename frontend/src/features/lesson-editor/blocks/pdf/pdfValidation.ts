/**
 * Client-side validation for lesson PDF uploads.
 *
 * Mirrors the backend contract:
 * - extension allowlist: only `.pdf` (FileTypePolicy maps `pdf` to
 *   AssetType.FILE, `application/pdf` verified server-side via magic bytes);
 * - magic-bytes verification happens server-side (verifyMagicBytes) — the
 *   client only performs the cheap synchronous metadata check, exactly like
 *   the AUDIO/FILE blocks do;
 * - size limit mirrors MediaProperties.fileMaxBytes default (50 MB).
 */

export const PDF_ACCEPTED_EXTENSIONS = ['pdf'] as const;

export type PdfAcceptedExtension = (typeof PDF_ACCEPTED_EXTENSIONS)[number];

/** Extensions accepted by the lesson PDF tool (lowercase, no dot). */
const EXTENSION_SET: ReadonlySet<string> = new Set<string>(PDF_ACCEPTED_EXTENSIONS);

/** Value for the `<input type="file" accept>` attribute. */
export const PDF_FILE_ACCEPT = '.pdf,application/pdf';

/** Max file size: 50 MB (mirrors backend MediaProperties.fileMaxBytes default). */
export const MAX_PDF_BYTES = 50 * 1024 * 1024;

export interface PdfFileMeta {
  readonly name: string;
  readonly type: string;
  readonly size: number;
}

export type PdfValidationError =
  | { kind: 'unsupported-type' }
  | { kind: 'oversize'; maxBytes: number };

/** Human-readable message for a {@link PdfValidationError}. */
export function pdfValidationMessage(error: PdfValidationError): string {
  switch (error.kind) {
    case 'unsupported-type':
      return 'Файл должен быть PDF-документом в формате .pdf.';
    case 'oversize':
      return `Размер PDF-файла не должен превышать ${Math.round(error.maxBytes / (1024 * 1024))} МБ.`;
  }
}

function extensionOf(filename: string): string | null {
  const dot = filename.lastIndexOf('.');
  if (dot < 0 || dot === filename.length - 1) return null;
  return filename.slice(dot + 1).toLowerCase();
}

/**
 * Synchronous metadata check: extension + size. Returns `null` when the file
 * may be uploaded. MIME is intentionally NOT checked: the backend verifies
 * magic bytes, and the `accept` attribute already narrows the picker.
 */
export function validatePdfFileMeta(file: PdfFileMeta): PdfValidationError | null {
  const extension = extensionOf(file.name);
  if (extension == null || !EXTENSION_SET.has(extension)) {
    return { kind: 'unsupported-type' };
  }
  if (file.size > MAX_PDF_BYTES) {
    return { kind: 'oversize', maxBytes: MAX_PDF_BYTES };
  }
  return null;
}

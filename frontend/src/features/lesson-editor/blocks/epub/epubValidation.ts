/**
 * Client-side validation for lesson EPUB uploads.
 *
 * Mirrors the backend contract:
 * - extension allowlist: only `.epub` (FileTypePolicy maps `epub` to
 *   AssetType.FILE, `application/epub+zip` verified server-side via magic
 *   bytes + full OCF structure check in EpubStructureValidator);
 * - magic-bytes / structure verification happens server-side — the client
 *   only performs the cheap synchronous metadata check, exactly like the
 *   PDF/AUDIO/FILE blocks do. Server validation is authoritative: a corrupt
 *   or non-book ZIP passing this check is still rejected on upload;
 * - size limit mirrors MediaProperties.fileMaxBytes default (50 MB, shared
 *   FILE budget — no independent EPUB limit).
 */

export const EPUB_ACCEPTED_EXTENSIONS = ['epub'] as const;

export type EpubAcceptedExtension = (typeof EPUB_ACCEPTED_EXTENSIONS)[number];

/** Extensions accepted by the lesson EPUB tool (lowercase, no dot). */
const EXTENSION_SET: ReadonlySet<string> = new Set<string>(EPUB_ACCEPTED_EXTENSIONS);

/** Value for the `<input type="file" accept>` attribute. */
export const EPUB_FILE_ACCEPT = '.epub,application/epub+zip';

/** Max file size: 50 MB (mirrors backend MediaProperties.fileMaxBytes default). */
export const MAX_EPUB_BYTES = 50 * 1024 * 1024;

export interface EpubFileMeta {
  readonly name: string;
  readonly type: string;
  readonly size: number;
}

export type EpubValidationError =
  | { kind: 'unsupported-type' }
  | { kind: 'oversize'; maxBytes: number };

/** Human-readable message for an {@link EpubValidationError}. */
export function epubValidationMessage(error: EpubValidationError): string {
  switch (error.kind) {
    case 'unsupported-type':
      return 'Файл должен быть электронной книгой в формате .epub.';
    case 'oversize':
      return `Размер EPUB-файла не должен превышать ${Math.round(error.maxBytes / (1024 * 1024))} МБ.`;
  }
}

function extensionOf(filename: string): string | null {
  const dot = filename.lastIndexOf('.');
  if (dot <= 0 || dot === filename.length - 1) return null;
  return filename.slice(dot + 1).toLowerCase();
}

/**
 * Synchronous metadata check: extension + size. Returns `null` when the file
 * may be uploaded. MIME and ZIP/OCF structure are intentionally NOT checked:
 * the backend verifies magic bytes and the full container, and the `accept`
 * attribute already narrows the picker.
 */
export function validateEpubFileMeta(file: EpubFileMeta): EpubValidationError | null {
  const extension = extensionOf(file.name);
  if (extension == null || !EXTENSION_SET.has(extension)) {
    return { kind: 'unsupported-type' };
  }
  if (file.size > MAX_EPUB_BYTES) {
    return { kind: 'oversize', maxBytes: MAX_EPUB_BYTES };
  }
  return null;
}

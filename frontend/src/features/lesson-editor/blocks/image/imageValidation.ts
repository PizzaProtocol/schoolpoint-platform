/**
 * Client-side validation for lesson IMAGE uploads (ordinary lesson images,
 * NOT Interactive Image exercise documents).
 *
 * Mirrors the backend contract:
 * - extension allowlist (FileTypePolicy) restricted to PNG/JPEG/WebP;
 * - magic-bytes verification happens server-side (verifyMagicBytes) — the
 *   client additionally requires the browser to actually decode the bytes,
 *   so a renamed `.txt` never creates an IMAGE node;
 * - size limit mirrors MediaProperties.imageMaxBytes default (10 MB).
 */

export const IMAGE_ACCEPTED_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp'] as const;

export type ImageAcceptedExtension = (typeof IMAGE_ACCEPTED_EXTENSIONS)[number];

/** Extensions accepted by the lesson IMAGE tool (lowercase, no dot). */
const EXTENSION_SET: ReadonlySet<string> = new Set<string>(IMAGE_ACCEPTED_EXTENSIONS);

/** MIME types accepted by the lesson IMAGE tool. */
const MIME_SET: ReadonlySet<string> = new Set<string>([
  'image/png',
  'image/jpeg',
  // Some file pickers/OS registries report the non-standard JPEG alias.
  'image/jpg',
  'image/webp',
]);

/** Value for the `<input type="file" accept>` attribute. */
export const IMAGE_FILE_ACCEPT = '.png,.jpg,.jpeg,.webp';

/** Max file size: 10 MB (mirrors backend MediaProperties.imageMaxBytes default). */
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export interface ImageFileMeta {
  readonly name: string;
  readonly type: string;
  readonly size: number;
}

export type ImageValidationError =
  | { kind: 'unsupported-type' }
  | { kind: 'oversize'; maxBytes: number };

/** Human-readable message for an {@link ImageValidationError}. */
export function imageValidationMessage(error: ImageValidationError): string {
  switch (error.kind) {
    case 'unsupported-type':
      return 'Файл должен быть изображением PNG, JPEG или WebP.';
    case 'oversize':
      return `Размер изображения не должен превышать ${Math.round(error.maxBytes / (1024 * 1024))} МБ.`;
  }
}

function extensionOf(filename: string): string | null {
  const dot = filename.lastIndexOf('.');
  if (dot < 0 || dot === filename.length - 1) return null;
  return filename.slice(dot + 1).toLowerCase();
}

/**
 * Synchronous metadata check: extension + MIME type + size.
 * Returns `null` when the file may proceed to the browser decode check.
 */
export function validateImageFileMeta(file: ImageFileMeta): ImageValidationError | null {
  const extension = extensionOf(file.name);
  if (extension == null || !EXTENSION_SET.has(extension)) {
    return { kind: 'unsupported-type' };
  }
  if (file.type !== '' && !MIME_SET.has(file.type.toLowerCase())) {
    return { kind: 'unsupported-type' };
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return { kind: 'oversize', maxBytes: MAX_IMAGE_BYTES };
  }
  return null;
}

export interface ImageDimensions {
  readonly width: number;
  readonly height: number;
}

/**
 * Verifies that the bytes actually decode as an image and returns the
 * natural dimensions. Rejects for corrupt/renamed non-image content.
 */
function decodeWithImageElement(blob: Blob): Promise<ImageDimensions> {
  const url = URL.createObjectURL(blob);
  return new Promise<ImageDimensions>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error('File content is not a decodable image'));
    img.src = url;
  }).finally(() => {
    URL.revokeObjectURL(url);
  });
}

export async function decodeImageDimensions(blob: Blob): Promise<ImageDimensions> {
  if (typeof createImageBitmap === 'function') {
    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await createImageBitmap(blob);
      return { width: bitmap.width, height: bitmap.height };
    } catch {
      // Some browsers expose createImageBitmap but cannot decode a format
      // through it (while <img> can). Fall through to the HTMLImageElement
      // path instead of rejecting a perfectly valid image before upload.
    } finally {
      bitmap?.close();
    }
  }
  return decodeWithImageElement(blob);
}

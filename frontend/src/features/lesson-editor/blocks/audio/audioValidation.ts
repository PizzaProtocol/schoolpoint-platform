/**
 * Client-side validation for lesson AUDIO uploads.
 *
 * Mirrors the backend contract:
 * - extension allowlist (FileTypePolicy EXTENSION_TYPE) restricted to the
 *   audio-only extensions; `webm` intentionally stays VIDEO server-side, so
 *   audio-only WebM must be uploaded as `.weba`;
 * - magic-bytes verification happens server-side (verifyMagicBytes) — the
 *   client only performs the cheap synchronous metadata check, exactly like
 *   the FILE block does;
 * - size limit mirrors MediaProperties.audioMaxBytes default (50 MB).
 */

export const AUDIO_ACCEPTED_EXTENSIONS = ['mp3', 'wav', 'ogg', 'm4a', 'weba'] as const;

export type AudioAcceptedExtension = (typeof AUDIO_ACCEPTED_EXTENSIONS)[number];

/** Extensions accepted by the lesson AUDIO tool (lowercase, no dot). */
const EXTENSION_SET: ReadonlySet<string> = new Set<string>(AUDIO_ACCEPTED_EXTENSIONS);

/** Value for the `<input type="file" accept>` attribute. Derived from the
 *  single allowlist above so picker and validation can never diverge. */
export const AUDIO_FILE_ACCEPT = AUDIO_ACCEPTED_EXTENSIONS.map((extension) => `.${extension}`).join(',');

/** Max file size: 50 MB (mirrors backend MediaProperties.audioMaxBytes default). */
export const MAX_AUDIO_BYTES = 50 * 1024 * 1024;

export interface AudioFileMeta {
  readonly name: string;
  readonly type: string;
  readonly size: number;
}

export type AudioValidationError =
  | { kind: 'unsupported-type' }
  | { kind: 'oversize'; maxBytes: number };

/** Human-readable message for an {@link AudioValidationError}. Format names
 *  come from the same allowlist so the message can never list a format the
 *  picker/validation do not accept. */
export function audioValidationMessage(error: AudioValidationError): string {
  switch (error.kind) {
    case 'unsupported-type':
      return `Файл должен быть аудио в формате ${formatAudioList()}.`;
    case 'oversize':
      return `Размер аудиофайла не должен превышать ${Math.round(error.maxBytes / (1024 * 1024))} МБ.`;
  }
}

/** "MP3, WAV, OGG, M4A или WEBA" — built from the allowlist (Russian list style). */
function formatAudioList(): string {
  const names = AUDIO_ACCEPTED_EXTENSIONS.map((extension) => extension.toUpperCase());
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(', ')} или ${names[names.length - 1]}`;
}

function extensionOf(filename: string): string | null {
  const dot = filename.lastIndexOf('.');
  if (dot < 0 || dot === filename.length - 1) return null;
  return filename.slice(dot + 1).toLowerCase();
}

/**
 * Synchronous metadata check: extension + size. Returns `null` when the file
 * may be uploaded. MIME is intentionally NOT checked: browsers report
 * inconsistent types for `.m4a`/`.weba`, and the backend verifies magic bytes.
 */
export function validateAudioFileMeta(file: AudioFileMeta): AudioValidationError | null {
  const extension = extensionOf(file.name);
  if (extension == null || !EXTENSION_SET.has(extension)) {
    return { kind: 'unsupported-type' };
  }
  if (file.size > MAX_AUDIO_BYTES) {
    return { kind: 'oversize', maxBytes: MAX_AUDIO_BYTES };
  }
  return null;
}
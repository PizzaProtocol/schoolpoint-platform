/**
 * RFC 6266 / RFC 5987 Content-Disposition header builder.
 *
 * Produces a header value with:
 *  - an ASCII-safe `filename` fallback (non-ASCII stripped, sanitized)
 *  - a `filename*=UTF-8''...` parameter for Unicode names (RFC 5987)
 */

const FALLBACK_NAME = 'document';
const PDF_EXT = '.pdf';

/** Characters that must not appear in the filename (RFC 2616 §2.2 + CR/LF). */
const UNSAFE_RE = /[\x00-\x1f\x7f";\\]/g;

/** Control characters and CR/LF that must be stripped entirely. */
const CONTROL_RE = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\r\n]/g;

/**
 * Strip the file extension (if any) from a filename.
 * Returns [base, extension] where extension includes the dot.
 */
export function splitExtension(filename: string): [string, string] {
  const idx = filename.lastIndexOf('.');
  if (idx <= 0) return [filename, ''];
  return [filename.slice(0, idx), filename.slice(idx)];
}

/**
 * Sanitize a raw filename for use in HTTP headers.
 *
 * 1. Strip control characters (including CR/LF to prevent header injection).
 * 2. Trim leading/trailing whitespace and dots.
 * 3. Fall back to "document" if nothing remains.
 */
export function sanitizeFilename(raw: string | undefined | null): string {
  if (!raw || typeof raw !== 'string') return FALLBACK_NAME;

  let name = raw.replace(CONTROL_RE, '').trim();

  // Remove leading/trailing dots and spaces
  name = name.replace(/^[. ]+|[. ]+$/g, '');

  return name.length > 0 ? name : FALLBACK_NAME;
}

/**
 * Build an ASCII-safe fallback filename.
 *
 * Non-ASCII characters are removed. The result is guaranteed to contain
 * only printable ASCII characters safe for HTTP headers.
 */
export function asciiFallback(rawName: string): string {
  // Remove non-ASCII, strip unsafe chars, collapse whitespace
  let ascii = rawName
    .replace(/[^\x20-\x7e]/g, '')   // remove non-ASCII
    .replace(UNSAFE_RE, '')          // remove RFC-unsafe chars
    .replace(/\s+/g, ' ')            // collapse whitespace
    .trim();

  if (ascii.length === 0) ascii = FALLBACK_NAME;
  return ascii;
}

/**
 * RFC 5987 encode a UTF-8 string for use in `filename*=UTF-8''...`.
 *
 * Uses `encodeURIComponent` which produces percent-encoded UTF-8,
 * then lowercases the hex digits per convention.
 */
export function rfc5987encode(value: string): string {
  return encodeURIComponent(value)
    .replace(/[!'()]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
    .replace(/\*/g, '%2A')
    .toLowerCase();
}

/**
 * Build a standards-compliant Content-Disposition header value.
 *
 * @example
 *   buildContentDisposition('Повторение Present Simple.pdf')
 *   // => 'attachment; filename="Present Simple.pdf"; filename*=UTF-8\'\'%D0%9F%D0%BE%D0%B2...'
 *
 * @param rawFilename - The user-provided filename (may contain Unicode, spaces, etc.)
 * @returns The full header value string (without the `Content-Disposition:` prefix).
 */
export function buildContentDisposition(rawFilename: string | undefined | null): string {
  const sanitized = sanitizeFilename(rawFilename);
  const [base, ext] = splitExtension(sanitized);
  const extension = ext.length > 0 ? ext : PDF_EXT;

  const fallback = asciiFallback(base) + extension;
  const encoded = rfc5987encode(base + extension);

  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

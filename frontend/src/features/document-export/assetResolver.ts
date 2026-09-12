/**
 * Asset resolver — converts asset references to data: URIs for
 * self-contained document export.
 *
 * Two asset categories:
 *
 * 1. **Static assets** — public PNG icons served from the frontend `public/`
 *    directory (`/assets/third-party/fluent-emoji/...`). No authentication.
 *    Restricted to an explicit path allowlist (regex).
 *
 * 2. **Authenticated assets** — lesson media (images uploaded by teachers).
 *    Identified by UUID v4 strings (`storageKey` from the backend
 *    `media_asset` table). Fetched via the backend asset download endpoint
 *    with the user's Bearer token.
 *
 *    Known backend issue: `MediaAssetController.download()` binds
 *    `@PathVariable Long assetId`, but the frontend sends UUID strings.
 *    This will cause Spring `MethodArgumentTypeMismatchException` (400).
 *    The repository has `findByStorageKeyAndIsDeletedFalse()` but it is not
 *    wired into the download path. Until the backend is updated to accept
 *    UUID strings (or the frontend stores numeric IDs), authenticated asset
 *    downloads will fail at runtime.
 *
 * Security invariant: this resolver NEVER fetches arbitrary external URLs.
 * Only trusted static paths and the backend asset API are accessed.
 *
 * Cache invariant: the data URL cache is safe for both categories:
 *   - Static assets are immutable (bundled in `public/`)
 *   - Authenticated assets are content-addressed by UUID (the binary never
 *     changes for a given UUID). The same UUID always means the same file.
 *     Authorization is lesson-scoped, not user-scoped — any user with
 *     LESSON_VIEW permission can access any asset of that lesson.
 */

import { authStorageService } from '../../shared/services/auth';

/* ── Constants ──────────────────────────────────────────────────────────── */

/**
 * Maximum asset size in bytes (10 MB).
 *
 * Matches backend `MediaProperties.imageMaxBytes`. This is defense-in-depth:
 * the backend enforces 10 MB at upload time but has NO response-side size
 * limit on the download path (`LocalFileStorage.open()` returns an unbounded
 * `InputStream`). If a file were somehow stored larger than 10 MB (e.g., via
 * direct DB manipulation), the backend would stream it in its entirety.
 * The client-side blob.size check is the only defense against memory
 * exhaustion in that scenario.
 */
const MAX_ASSET_BYTES = 10 * 1024 * 1024;

/** Allowed MIME types for document-export assets. */
const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
]);

/**
 * Allowlist pattern for static asset paths.
 *
 * Only these paths are fetched directly (no auth required):
 *   /assets/third-party/fluent-emoji/<variant>/<file>.png
 *
 * All 10 callout/inline icon variants use this exact structure.
 * Arbitrary HTTP/HTTPS URLs are NEVER accepted.
 */
const TRUSTED_STATIC_PATH_RE = /^\/assets\/third-party\/fluent-emoji\/[a-z0-9-]+\/[a-z0-9._-]+\.png$/i;

/** Backend asset download endpoint (relative to same origin). */
const ASSET_DOWNLOAD_PATH = '/api/v1/assets/';

/**
 * UUID v4 regex (lowercase, with hyphens).
 *
 * Used for lesson media asset IDs. The lesson editor stores `assetId` as a
 * UUID string (the `storageKey` from `media_asset.storage_key` column).
 * Both frontend adapters (`isUuid()`) and backend validators
 * (`SimpleBlockValidators`) enforce this format on lesson block data.
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* ── Caches ─────────────────────────────────────────────────────────────── */

/**
 * Completed data URL cache (ref → data: URI).
 *
 * Safe for static assets: paths are immutable (bundled in `public/`).
 * Safe for authenticated assets: UUIDs are content-addressed — the same
 * UUID always refers to the same binary. Authorization is lesson-scoped,
 * not user-scoped (LESSON_VIEW permission grants access to all assets of
 * that lesson). The export runs within a single session, so the cache is
 * valid for the duration of the export.
 */
const dataUrlCache = new Map<string, string>();

/* ── Public API ─────────────────────────────────────────────────────────── */

/**
 * Resolve an asset reference to a data: URI.
 *
 * Accepted references:
 *   - Static path matching TRUSTED_STATIC_PATH_RE (fetched directly)
 *   - UUID v4 string (fetched via authenticated backend endpoint)
 *
 * Returns empty string on any failure (graceful degradation — the renderer
 * handles missing assets with fallback content).
 */
export async function resolveAssetToDataUrl(
  assetRef: string,
): Promise<string> {
  if (!assetRef) return '';

  // Return cached result if available
  const cached = dataUrlCache.get(assetRef);
  if (cached) return cached;

  const result = await doResolve(assetRef);
  if (result) {
    dataUrlCache.set(assetRef, result);
  }
  return result;
}

/**
 * Clear all caches (for testing or memory pressure).
 */
export function clearAssetCache(): void {
  dataUrlCache.clear();
}

/* ── Internal ───────────────────────────────────────────────────────────── */

async function doResolve(assetRef: string): Promise<string> {
  try {
    if (TRUSTED_STATIC_PATH_RE.test(assetRef)) {
      return await fetchStaticAsset(assetRef);
    }

    if (UUID_RE.test(assetRef)) {
      return await fetchAuthenticatedAsset(assetRef);
    }

    // Unknown reference type — reject
    console.warn(`[assetResolver] Rejected unknown asset reference: "${assetRef}"`);
    return '';
  } catch {
    return '';
  }
}

/**
 * Fetch a trusted static asset (no auth required).
 * Only paths matching TRUSTED_STATIC_PATH_RE reach here.
 */
async function fetchStaticAsset(path: string): Promise<string> {
  const response = await fetch(path);
  if (!response.ok) return '';

  if (!isAllowedMimeType(response.headers.get('content-type'))) return '';
  if (!enforceSizeLimit(response.headers.get('content-length'))) return '';

  const blob = await response.blob();
  if (!enforceSizeLimit(null, blob.size)) return '';

  return toDataUrl(blob);
}

/**
 * Fetch an authenticated lesson media asset via the backend API.
 * Requires a valid access token.
 *
 * Note: the backend controller currently binds `@PathVariable Long assetId`,
 * but we send a UUID string (the `storageKey`). This will result in a 400
 * error until the backend is updated. The resolver handles this gracefully
 * by returning empty string on non-2xx responses.
 */
async function fetchAuthenticatedAsset(assetId: string): Promise<string> {
  const token = authStorageService.getAccessToken();
  if (!token) {
    console.warn('[assetResolver] No access token — cannot fetch authenticated asset');
    return '';
  }

  const response = await fetch(`${ASSET_DOWNLOAD_PATH}${assetId}/download`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) return '';

  if (!isAllowedMimeType(response.headers.get('content-type'))) return '';
  if (!enforceSizeLimit(response.headers.get('content-length'))) return '';

  const blob = await response.blob();
  if (!enforceSizeLimit(null, blob.size)) return '';

  return toDataUrl(blob);
}

/* ── Validation helpers ─────────────────────────────────────────────────── */

/**
 * Check Content-Type against the allowlist.
 * Returns true for allowed types; false (and logs) for disallowed or missing.
 *
 * Rejecting missing Content-Type is strict-by-default: the backend always
 * sets Content-Type via `MediaType.parseMediaType(asset.getMimeType())`, so
 * an absent header indicates a misconfigured or compromised response.
 */
function isAllowedMimeType(contentType: string | null): boolean {
  if (!contentType) return false;
  // Strip parameters (e.g. "; charset=utf-8")
  const mime = contentType.split(';')[0].trim().toLowerCase();
  if (ALLOWED_MIME_TYPES.has(mime)) return true;
  console.warn(`[assetResolver] Rejected MIME type: "${mime}"`);
  return false;
}

/**
 * Enforce maximum asset size.
 * Checks Content-Length header first (fast rejection), then actual blob size.
 * Returns true if within limit; false (and logs) if exceeded.
 */
function enforceSizeLimit(
  contentLength: string | null,
  blobSize?: number,
): boolean {
  if (contentLength != null) {
    const declared = Number(contentLength);
    if (Number.isFinite(declared) && declared > MAX_ASSET_BYTES) {
      console.warn(
        `[assetResolver] Asset too large (Content-Length: ${declared} bytes, limit: ${MAX_ASSET_BYTES})`,
      );
      return false;
    }
  }
  if (blobSize != null && blobSize > MAX_ASSET_BYTES) {
    console.warn(
      `[assetResolver] Asset too large (blob: ${blobSize} bytes, limit: ${MAX_ASSET_BYTES})`,
    );
    return false;
  }
  return true;
}

/* ── Conversion ─────────────────────────────────────────────────────────── */

/**
 * Convert a Blob to a data: URI via FileReader.
 * Validates the result starts with "data:" for safety.
 */
function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      // Verify the result is a valid data URI
      if (typeof result === 'string' && result.startsWith('data:')) {
        resolve(result);
      } else {
        reject(new Error('Invalid data URI produced'));
      }
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

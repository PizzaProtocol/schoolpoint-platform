import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { ApiError } from '../../../shared/api/errors/ApiError';
import { lessonDocumentApi } from '../api/lessonDocumentApi';
import type { MediaAssetDto } from '../api/lessonDocumentDto';

/**
 * Asset media helpers: upload to the lesson-scoped endpoint and private
 * download (auth-gated blob URL) for previews. Binary data never lives in the
 * editor state — only `assetId` + metadata (+ a short-lived blob URL).
 */

const blobUrlCache = new Map<string, string>();
/**
 * In-flight object-URL downloads, keyed by asset UUID. A canvas may mount the
 * same IMAGE in several components at once (node, editor, renderer, StrictMode
 * replay). Without single-flight dedup each mount issued its own download and
 * created a separate object URL for the same bytes; later mounts overwrote the
 * cache while earlier components kept the orphaned URL. One download per UUID
 * also makes a passive re-render / remount reuse the exact cached URL.
 */
const blobUrlInflight = new Map<string, Promise<string>>();
/** Number of mounted consumers currently reading a cached object URL. */
const blobUrlRefCount = new Map<string, number>();
/** Explicit release requested while consumers were still using the URL. */
const blobUrlPendingRelease = new Set<string>();

/**
 * Shared asset-bytes cache (lesson PDF pipeline).
 *
 * `LessonPdfHost` mounts once per canvas node lifecycle: every remount
 * (StrictMode replay, HMR module reload, guard flip, lesson switch back and
 * forth) re-ran `downloadAsset` + `pdfjs.getDocument` for the SAME assetId,
 * so a remounting subtree produced an unbounded `{lesson GET, asset
 * download, worker boot}` group per cycle. An asset UUID is content-addressed
 * (replace/upload always mints a new UUID), therefore cached bytes can never
 * go stale — same key ⇒ same bytes. Concurrent mounts share one in-flight
 * download (single-flight); every caller receives its OWN ArrayBuffer copy
 * (`slice`), so PDF.js buffer detachment can never poison the cache.
 * Mirrors the existing `blobUrlCache` / `InteractivePdfCard.pdfCache` pattern.
 */
const assetBufferCache = new Map<string, ArrayBuffer>();
const assetBufferInflight = new Map<string, Promise<ArrayBuffer>>();

/** Download asset bytes with cross-mount dedup (one network fetch per UUID). */
export async function downloadAssetBufferShared(assetUuid: string): Promise<ArrayBuffer> {
  const cached = assetBufferCache.get(assetUuid);
  if (cached) return cached.slice(0);
  const inflight = assetBufferInflight.get(assetUuid);
  if (inflight) return inflight.then((buffer) => buffer.slice(0));
  const promise = lessonDocumentApi
    .downloadAsset(assetUuid)
    .then((blob) => blob.arrayBuffer())
    .then((buffer) => {
      // Store a private copy: the caller's slice below stays independent.
      const stored = buffer.slice(0);
      assetBufferCache.set(assetUuid, stored);
      return stored;
    })
    .finally(() => {
      assetBufferInflight.delete(assetUuid);
    });
  assetBufferInflight.set(assetUuid, promise);
  return promise.then((buffer) => buffer.slice(0));
}

function revokeEntry(assetUuid: string): void {
  const existing = blobUrlCache.get(assetUuid);
  if (existing) {
    URL.revokeObjectURL(existing);
    blobUrlCache.delete(assetUuid);
  }
}

function retainBlobUrl(assetUuid: string): void {
  blobUrlRefCount.set(assetUuid, (blobUrlRefCount.get(assetUuid) ?? 0) + 1);
  // A fresh consumer supersedes a deferred release: the URL is in use again.
  blobUrlPendingRelease.delete(assetUuid);
}

function releaseBlobUrlUse(assetUuid: string): void {
  const remaining = (blobUrlRefCount.get(assetUuid) ?? 1) - 1;
  if (remaining > 0) {
    blobUrlRefCount.set(assetUuid, remaining);
    return;
  }
  blobUrlRefCount.delete(assetUuid);
  // Do NOT revoke on unmount by default: the cache is shared and the same
  // asset may be mounted again immediately (React Flow remeasure, StrictMode,
  // SPA re-entry). Revoke only when an explicit release was requested while
  // the URL was still in use.
  if (blobUrlPendingRelease.delete(assetUuid)) {
    revokeEntry(assetUuid);
  }
}

/**
 * Resolve the object URL for an asset, coalescing concurrent callers onto one
 * authenticated download. The cache is checked again after the download
 * resolves so a URL primed from local upload bytes always wins.
 */
function loadAssetObjectUrl(assetUuid: string): Promise<string> {
  const cached = blobUrlCache.get(assetUuid);
  if (cached) return Promise.resolve(cached);
  const inflight = blobUrlInflight.get(assetUuid);
  if (inflight) return inflight;

  const promise = lessonDocumentApi
    .downloadAsset(assetUuid)
    .then((blob) => {
      // `primeAssetObjectUrl` may have populated the cache while the download
      // was in flight (e.g. the user re-picked the same file). Reuse it rather
      // than minting a second object URL.
      const primed = blobUrlCache.get(assetUuid);
      if (primed) return primed;
      const objectUrl = URL.createObjectURL(blob);
      blobUrlCache.set(assetUuid, objectUrl);
      return objectUrl;
    })
    .finally(() => {
      blobUrlInflight.delete(assetUuid);
    });

  blobUrlInflight.set(assetUuid, promise);
  return promise;
}

/**
 * Cache an object URL produced from bytes the client already holds (an
 * uploaded File). This lets the editor display the selected picture
 * immediately, without waiting for (or depending on) the authenticated
 * download round-trip. The UUID is content-addressed server-side, so a cached
 * preview for the same assetUuid is always the same bytes.
 */
export function primeAssetObjectUrl(assetUuid: string, blob: Blob): string | null {
  if (!assetUuid || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return null;
  }
  const existing = blobUrlCache.get(assetUuid);
  if (existing) {
    blobUrlPendingRelease.delete(assetUuid);
    return existing;
  }
  const objectUrl = URL.createObjectURL(blob);
  blobUrlCache.set(assetUuid, objectUrl);
  blobUrlPendingRelease.delete(assetUuid);
  return objectUrl;
}

/** Upload a file to the lesson (POST /lessons/{lessonId}/assets). */
export function useLessonAssetUpload(lessonId: number) {
  return useMutation<MediaAssetDto, ApiError, File>({
    mutationFn: (file) => lessonDocumentApi.uploadAsset(lessonId, file),
  });
}

/**
 * Auth-gated asset blob URL. The download endpoint requires Authorization,
 * so `<img src>` cannot address it directly — we fetch bytes and expose an
 * object URL. Cache lives in module scope, shared between editor + renderer.
 */
export function useAssetObjectUrl(assetUuid: string | null | undefined): string | null {
  const normalized = assetUuid == null || assetUuid === '' ? null : assetUuid;
  // Read the shared cache synchronously on first render (and when the asset
  // changes): a primed URL or a URL downloaded by another mount must be
  // visible without an empty first frame. The stored key prevents showing a
  // previous asset's URL while the next one is resolving.
  const [state, setState] = useState<{ assetUuid: string | null; url: string | null }>(() => ({
    assetUuid: normalized,
    url: normalized != null ? blobUrlCache.get(normalized) ?? null : null,
  }));

  const url =
    state.assetUuid === normalized
      ? state.url
      : normalized != null
        ? blobUrlCache.get(normalized) ?? null
        : null;

  useEffect(() => {
    if (normalized == null) {
      setState((prev) => (prev.assetUuid === null && prev.url === null ? prev : { assetUuid: null, url: null }));
      return;
    }

    // Mark this consumer as an active reader before the async work starts so
    // an explicit release cannot revoke an object URL that is on screen.
    retainBlobUrl(normalized);
    let cancelled = false;

    const cached = blobUrlCache.get(normalized);
    if (cached) {
      setState((prev) =>
        prev.assetUuid === normalized && prev.url === cached
          ? prev
          : { assetUuid: normalized, url: cached },
      );
    } else {
      setState((prev) =>
        prev.assetUuid === normalized && prev.url === null
          ? prev
          : { assetUuid: normalized, url: null },
      );
      void loadAssetObjectUrl(normalized)
        .then((objectUrl) => {
          if (cancelled) return;
          setState({ assetUuid: normalized, url: objectUrl });
        })
        .catch(() => {
          // Keep a previously resolved URL for the same asset (transient
          // retry failure must not blank the picture). For a fresh reload
          // this leaves null so the node renders a spinner/placeholder.
          if (cancelled) return;
          setState((prev) =>
            prev.assetUuid === normalized && prev.url != null
              ? prev
              : { assetUuid: normalized, url: null },
          );
        });
    }

    return () => {
      cancelled = true;
      releaseBlobUrlUse(normalized);
    };
  }, [normalized]);

  return url;
}

/**
 * Trigger an attachment download (auth via Authorization header, blob).
 *
 * `filename` is the original file name when the caller knows it (the block
 * stores it as `data.title`). Without it the browser would save the file under
 * the storage UUID — the server's `Content-Disposition` filename is lost here,
 * because the bytes are fetched through axios and re-exposed as an object URL.
 */
export async function downloadAssetUsingAuth(assetUuid: string, filename?: string): Promise<void> {
  const blob = await lessonDocumentApi.downloadAsset(assetUuid);
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename ?? assetUuid;
  link.click();
  URL.revokeObjectURL(objectUrl);
}

/**
 * Dispose of a cached object URL (call when the block is deleted).
 *
 * The cache is shared between the canvas node, the editor card and the
 * renderer, so a URL still referenced by a mounted component is never revoked
 * eagerly: the release is deferred until the last reader unmounts.
 */
export function releaseAssetObjectUrl(assetUuid: string): void {
  if ((blobUrlRefCount.get(assetUuid) ?? 0) > 0) {
    blobUrlPendingRelease.add(assetUuid);
    return;
  }
  revokeEntry(assetUuid);
}

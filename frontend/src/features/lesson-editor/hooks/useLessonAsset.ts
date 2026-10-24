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
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (assetUuid == null) {
      setUrl(null);
      return;
    }
    const cached = blobUrlCache.get(assetUuid);
    if (cached) {
      setUrl(cached);
      return;
    }
    let cancelled = false;
    lessonDocumentApi
      .downloadAsset(assetUuid)
      .then((blob) => {
        if (cancelled) return;
        const objectUrl = URL.createObjectURL(blob);
        blobUrlCache.set(assetUuid, objectUrl);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [assetUuid]);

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

/** Dispose of a cached object URL (call when the block is deleted). */
export function releaseAssetObjectUrl(assetUuid: string): void {
  revokeEntry(assetUuid);
}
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

/** Trigger an attachment download (auth via Authorization header, blob). */
export async function downloadAssetUsingAuth(assetUuid: string): Promise<void> {
  const blob = await lessonDocumentApi.downloadAsset(assetUuid);
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = assetUuid;
  link.click();
  URL.revokeObjectURL(objectUrl);
}

/** Dispose of a cached object URL (call when the block is deleted). */
export function releaseAssetObjectUrl(assetUuid: string): void {
  revokeEntry(assetUuid);
}
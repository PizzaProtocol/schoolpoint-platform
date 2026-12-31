/**
 * YT-4 — unified resolve pipeline: parseYouTubeUrl → GET /api/youtube/verify
 *
 * Shared between sidebar "Add" button and CanvasViewport drop handler.
 * Includes simple in-memory cache + debounce to avoid duplicate requests.
 */

import { parseYoutubeUrl as parseYouTubeUrl, type ParsedYoutubeUrl } from './youtubeUrl';
import { apiClient } from '@/shared/api/client/ApiClient';
import { API_ENDPOINTS } from '@/shared/api/endpoints';
import type { YoutubeVerifyResponse } from '@/features/lesson-editor/api/lessonDocumentDto';
import {
  type YouTubeBlockPayload,
  YT_MIME,
  type YtErrorCode,
  mapVerifyStatusToErrorCode,
} from './errorMessages';

interface VerifyCacheEntry {
  response: YoutubeVerifyResponse;
  timestamp: number;
}

/** In-memory cache for verify responses (5 min TTL for success, 1 min for errors). */
export const verifyCache = new Map<string, VerifyCacheEntry>();
export const CACHE_TTL_SUCCESS = 5 * 60 * 1000; // 5 minutes
export const CACHE_TTL_ERROR = 1 * 60 * 1000; // 1 minute

/** Pending requests deduplication map. */
export const pendingVerifies = new Map<string, Promise<YoutubeVerifyResponse>>();

interface PendingVerifyMeta {
  controller: AbortController;
  waiters: number;
}

const pendingVerifyMeta = new Map<string, PendingVerifyMeta>();

function createAbortError(): Error {
  if (typeof DOMException !== 'undefined') {
    return new DOMException('The operation was aborted.', 'AbortError');
  }
  const error = new Error('The operation was aborted.');
  error.name = 'AbortError';
  return error;
}

export function isAbortError(error: unknown): boolean {
  if (error == null || typeof error !== 'object') return false;
  const candidate = error as { name?: unknown; code?: unknown };
  return (
    candidate.name === 'AbortError' ||
    candidate.name === 'CanceledError' ||
    candidate.code === 'ERR_CANCELED'
  );
}

/**
 * Attach a caller signal to a shared in-flight verify request.
 *
 * Each caller gets its own rejection on abort. The underlying request is
 * aborted only when every waiter has aborted, so cancelling one caller does
 * not break another caller that is still waiting for the same videoId.
 */
function waitForPendingVerify(
  sharedPromise: Promise<YoutubeVerifyResponse>,
  meta: PendingVerifyMeta,
  videoId: string,
  signal?: AbortSignal,
): Promise<YoutubeVerifyResponse> {
  if (signal?.aborted) {
    return Promise.reject(createAbortError());
  }

  meta.waiters += 1;

  if (!signal) {
    return sharedPromise;
  }

  return new Promise<YoutubeVerifyResponse>((resolve, reject) => {
    let settled = false;

    const onAbort = (): void => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', onAbort);
      meta.waiters -= 1;

      if (meta.waiters <= 0) {
        if (pendingVerifies.get(videoId) === sharedPromise) {
          pendingVerifies.delete(videoId);
        }
        if (pendingVerifyMeta.get(videoId) === meta) {
          pendingVerifyMeta.delete(videoId);
        }
        if (!meta.controller.signal.aborted) {
          meta.controller.abort();
        }
      }

      reject(createAbortError());
    };

    signal.addEventListener('abort', onAbort, { once: true });

    sharedPromise.then(
      (value) => {
        if (settled) return;
        settled = true;
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error: unknown) => {
        if (settled) return;
        settled = true;
        signal.removeEventListener('abort', onAbort);
        reject(error);
      },
    );
  });
}

/**
 * Result of the full resolve pipeline.
 */
export interface ResolveResult {
  /** Parsed URL data (videoId, startTime, aspectRatio). */
  parsed: ParsedYoutubeUrl;
  /** Verified payload for block creation / drag transfer. */
  payload: YouTubeBlockPayload;
  /** Backend verify response (for title, embeddable flag). */
  verifyResponse: YoutubeVerifyResponse;
}

/**
 * Error thrown when resolution fails.
 */
export class ResolveError extends Error {
  public readonly code: YtErrorCode;
  public readonly verifyResponse?: YoutubeVerifyResponse;

  constructor(code: YtErrorCode, message: string, verifyResponse?: YoutubeVerifyResponse) {
    super(message);
    this.name = 'ResolveError';
    this.code = code;
    this.verifyResponse = verifyResponse;
  }
}

/**
 * Call the backend verify endpoint with caching and request deduplication.
 */
export async function verifyVideoId(
  videoId: string,
  opts?: { signal?: AbortSignal },
): Promise<YoutubeVerifyResponse> {
  const { signal } = opts ?? {};

  if (signal?.aborted) {
    throw createAbortError();
  }

  const now = Date.now();

  // Check cache
  const cached = verifyCache.get(videoId);
  if (cached) {
    const ttl = cached.response.status === 'OK' ? CACHE_TTL_SUCCESS : CACHE_TTL_ERROR;
    if (now - cached.timestamp < ttl) {
      return cached.response;
    }
    verifyCache.delete(videoId);
  }

  // Deduplicate in-flight requests
  const pending = pendingVerifies.get(videoId);
  if (pending) {
    const meta = pendingVerifyMeta.get(videoId);
    if (meta) {
      return waitForPendingVerify(pending, meta, videoId, signal);
    }
    return pending;
  }

  const controller = new AbortController();
  const meta: PendingVerifyMeta = { controller, waiters: 0 };

  const promise = apiClient
    .get<YoutubeVerifyResponse>(API_ENDPOINTS.content.youtubeVerify(videoId), {
      signal: controller.signal,
    })
    .then((response) => {
      // Never cache a response that arrived after the request was aborted.
      if (!controller.signal.aborted) {
        verifyCache.set(videoId, { response, timestamp: Date.now() });
      }
      return response;
    })
    .catch((error: unknown) => {
      if (controller.signal.aborted || isAbortError(error)) {
        throw createAbortError();
      }
      throw error;
    })
    .finally(() => {
      if (pendingVerifies.get(videoId) === promise) {
        pendingVerifies.delete(videoId);
      }
      if (pendingVerifyMeta.get(videoId) === meta) {
        pendingVerifyMeta.delete(videoId);
      }
    });

  pendingVerifies.set(videoId, promise);
  pendingVerifyMeta.set(videoId, meta);
  return waitForPendingVerify(promise, meta, videoId, signal);
}

/**
 * Full pipeline: parse URL → verify via backend → return block payload.
 *
 * @param rawUrl Raw YouTube URL from user input or drag data.
 * @param signal Optional AbortSignal to cancel the request.
 * @throws {ResolveError} With code and user-friendly message on any failure.
 */
export async function resolveYouTubeBlock(rawUrl: string, options?: { signal?: AbortSignal }): Promise<ResolveResult> {
  const { signal } = options ?? {};
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new ResolveError('INVALID_URL', 'Введите ссылку на видео YouTube');
  }

  // Step 1: Parse URL (shared YT-2 logic)
  const parsed = parseYouTubeUrl(trimmed);
  if (!parsed) {
    throw new ResolveError('INVALID_URL', 'Введите корректную ссылку на видео YouTube (watch, shorts, youtu.be)');
  }

  // Step 2: Verify via backend proxy (YT-3)
  let verifyResponse: YoutubeVerifyResponse;
  try {
    verifyResponse = await verifyVideoId(parsed.videoId, { signal });
  } catch (error) {
    // Handle abort — propagate AbortError so callers can ignore cancelled requests.
    if (signal?.aborted || isAbortError(error)) {
      throw createAbortError();
    }
    // Network error / timeout / 429 / etc.
    if (error instanceof Response || (error && typeof error === 'object' && 'status' in error)) {
      const status = (error as { status?: number }).status;
      if (status === 429) {
        throw new ResolveError('RATE_LIMITED', 'Слишком много запросов. Подождите немного и попробуйте снова');
      }
      if (status && status >= 500) {
        throw new ResolveError('NETWORK_ERROR', 'Ошибка сервера. Попробуйте позже');
      }
    }
    throw new ResolveError('NETWORK_ERROR', 'Ошибка сети. Проверьте подключение и попробуйте снова');
  }

  // Step 3: Map verify status to error code
  if (verifyResponse.status !== 'OK') {
    const code = mapVerifyStatusToErrorCode(verifyResponse.status, verifyResponse.errorCode);
    const message = verifyResponse.message ?? 'Ошибка проверки видео';
    throw new ResolveError(code, message, verifyResponse);
  }

  // Success: build payload for block creation / drag transfer
  const payload: YouTubeBlockPayload = {
    videoId: parsed.videoId,
    isShorts: parsed.isShorts,
    title: verifyResponse.title ?? undefined,
    embeddable: verifyResponse.embeddable ?? undefined,
  };

  return { parsed, payload, verifyResponse };
}

/**
 * Validate a drag payload (from dataTransfer) without re-verifying.
 * Used as a fast path before calling verify again in drop handler.
 */
export function validateDragPayload(data: unknown): YouTubeBlockPayload | null {
  if (!data || typeof data !== 'object') return null;
  const obj = data as Record<string, unknown>;
  if (
    typeof obj.videoId === 'string' &&
    obj.videoId.length === 11 &&
    typeof obj.isShorts === 'boolean'
  ) {
    return {
      videoId: obj.videoId,
      isShorts: obj.isShorts,
      title: typeof obj.title === 'string' ? obj.title : undefined,
      embeddable: typeof obj.embeddable === 'boolean' ? obj.embeddable : undefined,
    };
  }
  return null;
}

/**
 * Create a drag transfer object for a verified YouTube block.
 */
export function createDragTransfer(payload: YouTubeBlockPayload): { mime: string; data: string } {
  return {
    mime: YT_MIME,
    data: JSON.stringify(payload),
  };
}

// Re-export types and constants from errorMessages for consumers
export { YT_MIME, type YouTubeBlockPayload, type YtErrorCode, getYtErrorMessage, YT_DEFAULT_DIMENSIONS, YT_ERROR_MESSAGES } from './errorMessages';

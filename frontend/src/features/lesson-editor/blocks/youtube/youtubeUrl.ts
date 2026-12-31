import type { YoutubeAspectRatio } from '../../model/types';
import {
  getEmbedUrl as sharedGetEmbedUrl,
  getPathSegments,
  getThumbnailUrl,
  isYoutubeHost,
  parseYouTubeUrl as sharedParseYouTubeUrl,
  type YoutubeEmbedOptions,
} from '@/shared/youtube/parse';

export interface ParsedYoutubeUrl {
  videoId: string;
  /** Seconds from the beginning of the video. */
  startTime: number;
  aspectRatio: YoutubeAspectRatio;
  /** Whether the URL is a YouTube Shorts URL. */
  isShorts: boolean;
}

/**
 * Detect the persisted YouTube aspect ratio from the source URL.
 *
 * YouTube exposes no reliable dimensions in watch URLs. Shorts URLs are the
 * only URL-level signal for a vertical video, so only `/shorts/{id}` maps to
 * 9:16; every other supported YouTube URL (watch, youtu.be, embed) maps to
 * the default 16:9.
 *
 * Host detection reuses the shared `isYoutubeHost` helper so the supported
 * host set stays in sync with `parseYouTubeUrl` (including
 * `youtube-nocookie.com` / `www.youtube-nocookie.com`).
 */
export function detectYoutubeAspectRatio(url: string): YoutubeAspectRatio {
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.toLowerCase();
    if (!isYoutubeHost(host)) return '16:9';
    const segments = getPathSegments(parsed.pathname);
    if (segments[0] === 'shorts' && segments[1]?.length > 0) {
      return '9:16';
    }
  } catch {
    // Invalid URLs keep the default; parseYoutubeUrl handles validation.
  }
  return '16:9';
}

/**
 * Default dimensions per aspect ratio (YT-1 contract).
 * 16:9 → 640×360, 9:16 → 360×640
 */
export const YT_DEFAULT_DIMENSIONS: Record<'16:9' | '9:16', { width: number; height: number }> = {
  '16:9': { width: 640, height: 360 },
  '9:16': { width: 360, height: 640 },
};

/** Default persisted footprint for the detected video orientation. */
export function youtubeDimensions(aspectRatio: YoutubeAspectRatio): {
  width: number;
  height: number;
} {
  return { ...YT_DEFAULT_DIMENSIONS[aspectRatio] };
}

/**
 * Parse watch/shorts/youtu.be/embed URLs and their start timestamp.
 *
 * Delegates URL validation and videoId extraction to the shared
 * `shared/youtube/parse` module (YT-2), then enriches the result with the
 * persisted `aspectRatio` and a default `startTime` of 0 to preserve the
 * YT-1 `ParsedYoutubeUrl` shape.
 */
export function parseYoutubeUrl(rawUrl: string): ParsedYoutubeUrl | null {
  const parsed = sharedParseYouTubeUrl(rawUrl);
  if (parsed == null) return null;

  return {
    videoId: parsed.videoId,
    startTime: parsed.startTime ?? 0,
    aspectRatio: detectYoutubeAspectRatio(rawUrl),
    isShorts: parsed.isShorts,
  };
}

/**
 * Build the lesson player URL. `startTime` is a number of seconds and maps
 * directly to YouTube's `start` query parameter:
 * https://www.youtube-nocookie.com/embed/{videoId}?start={seconds}
 *
 * Kept separate from the shared `getEmbedUrl` so the YT-1 contract
 * (no `controls`/`fs` unless explicitly disabled) is preserved.
 *
 * Note: `videoId` validation is left to the caller — this function does not
 * throw on malformed ids, matching the existing YT-1 behaviour where callers
 * already validated the id before building the embed URL.
 */
export function buildYoutubeEmbedUrl(
  videoId: string,
  options: YoutubeEmbedOptions = {},
): string {
  const base = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}`;
  const params = new URLSearchParams();
  const start = options.startTime;
  if (start != null && Number.isFinite(start) && start > 0) {
    params.set('start', String(Math.floor(start)));
  }
  if (options.controls === false) {
    params.set('controls', '0');
  }
  if (options.allowFullscreen === false) {
    params.set('fs', '0');
  }
  const query = params.toString();
  return query.length > 0 ? `${base}?${query}` : base;
}

// Re-export shared YT-2 helpers for consumers that need the full surface.
export { getThumbnailUrl, sharedGetEmbedUrl as getEmbedUrl };
export type { YoutubeEmbedOptions } from '@/shared/youtube/parse';

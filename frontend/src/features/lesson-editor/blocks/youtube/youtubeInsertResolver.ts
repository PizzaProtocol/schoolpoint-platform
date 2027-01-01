import type { YoutubeVerifyResponse } from '@/features/lesson-editor/api/lessonDocumentDto';
import {
  ResolveError,
  isAbortError,
  resolveYouTubeBlock,
} from './resolve';
import { parseYoutubeUrl } from './youtubeUrl';
import { getYtErrorMessage, type YtErrorCode } from './errorMessages';

export interface ResolvedYouTubeBlockData {
  url: string;
  videoId: string;
  title: string;
  startTime: number;
  aspectRatio: '16:9' | '9:16';
  controls: boolean;
  allowFullscreen: boolean;
  embeddable?: boolean;
}

export interface ResolveYouTubeInsertionResult {
  data: ResolvedYouTubeBlockData;
  /**
   * true when YouTube reported the video as not embeddable. The caller still
   * creates the block (with embeddable:false) so the author can replace the URL.
   */
  embedDisabled: boolean;
}

export interface ResolveYouTubeInsertionOptions {
  signal?: AbortSignal;
  defaults?: {
    controls?: boolean;
    allowFullscreen?: boolean;
  };
}

function buildData(
  rawUrl: string,
  parsed: NonNullable<ReturnType<typeof parseYoutubeUrl>>,
  verifyResponse: YoutubeVerifyResponse,
  options: ResolveYouTubeInsertionOptions,
  embedDisabled: boolean,
): ResolvedYouTubeBlockData {
  const title = verifyResponse.title?.trim() || parsed.videoId;
  return {
    url: rawUrl.trim(),
    videoId: parsed.videoId,
    title,
    startTime: parsed.startTime,
    aspectRatio: parsed.aspectRatio,
    controls: options.defaults?.controls ?? true,
    allowFullscreen: options.defaults?.allowFullscreen ?? true,
    ...(embedDisabled
      ? { embeddable: false }
      : typeof verifyResponse.embeddable === 'boolean'
        ? { embeddable: verifyResponse.embeddable }
        : {}),
  };
}

/**
 * Question-editor wrapper around the shared YT-4 resolve pipeline:
 * parseYouTubeUrl → GET /api/youtube/verify (with cache/dedupe/abort).
 *
 * Unlike `resolveYouTubeBlock` (which rejects EMBED_DISABLED), this helper
 * returns the resolved block data with `embeddable:false` so the question
 * author can still get a placeholder block and replace the link later — the
 * same behavior chosen for the question composer.
 */
export async function resolveYouTubeInsertion(
  rawUrl: string,
  options: ResolveYouTubeInsertionOptions = {},
): Promise<ResolveYouTubeInsertionResult> {
  const trimmed = rawUrl.trim();
  const parsed = parseYoutubeUrl(trimmed);
  if (!parsed) {
    throw new ResolveError('INVALID_URL', getYtErrorMessage('INVALID_URL'));
  }

  try {
    const result = await resolveYouTubeBlock(trimmed, { signal: options.signal });
    return {
      data: buildData(trimmed, result.parsed, result.verifyResponse, options, false),
      embedDisabled: false,
    };
  } catch (error) {
    if (error instanceof ResolveError) {
      if (error.code === 'EMBED_DISABLED' && error.verifyResponse) {
        return {
          data: buildData(trimmed, parsed, error.verifyResponse, options, true),
          embedDisabled: true,
        };
      }
      throw error;
    }
    if (isAbortError(error)) {
      throw error;
    }
    if (error && typeof error === 'object' && 'status' in error) {
      const status = (error as { status?: number }).status;
      const code: YtErrorCode = status === 429 ? 'RATE_LIMITED' : 'NETWORK_ERROR';
      throw new ResolveError(code, getYtErrorMessage(code));
    }
    throw new ResolveError('NETWORK_ERROR', getYtErrorMessage('NETWORK_ERROR'));
  }
}

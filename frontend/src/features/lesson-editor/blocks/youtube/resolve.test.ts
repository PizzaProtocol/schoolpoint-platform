/**
 * Unit tests for YouTube resolve pipeline (YT-4).
 */

import {
  validateDragPayload,
  createDragTransfer,
  ResolveError,
  verifyCache,
  pendingVerifies,
  verifyVideoId,
} from './resolve';
import { YT_MIME as YT_MIME_ERROR } from './errorMessages';

// Mock the apiClient
vi.mock('@/shared/api/client/ApiClient', () => ({
  apiClient: {
    get: vi.fn(),
  },
}));

// Mock the endpoints
vi.mock('@/shared/api/endpoints', () => ({
  API_ENDPOINTS: {
    content: {
      youtubeVerify: (videoId: string) => `/api/youtube/verify?videoId=${videoId}`,
    },
  },
}));

// Mock the notifier
vi.mock('@/app/providers/NotifierProvider', () => ({
  useOptionalNotifier: () => undefined,
}));

// Mock parseYoutubeUrl
vi.mock('./youtubeUrl', () => ({
  parseYoutubeUrl: vi.fn(),
  detectYoutubeAspectRatio: vi.fn(),
  youtubeDimensions: vi.fn((ar: string) => ar === '9:16' ? { width: 360, height: 640 } : { width: 640, height: 360 }),
  YT_DEFAULT_DIMENSIONS: {
    '16:9': { width: 640, height: 360 },
    '9:16': { width: 360, height: 640 },
  },
  buildYoutubeEmbedUrl: vi.fn(),
}));

import { apiClient } from '@/shared/api/client/ApiClient';
import { parseYoutubeUrl } from './youtubeUrl';
import { resolveYouTubeBlock } from './resolve';

describe('resolveYouTubeBlock', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    verifyCache.clear();
    pendingVerifies.clear();
  });

  it('throws INVALID_URL for empty string', async () => {
    await expect(resolveYouTubeBlock('')).rejects.toThrow(ResolveError);
    await expect(resolveYouTubeBlock('')).rejects.toMatchObject({ code: 'INVALID_URL' });
  });

  it('throws INVALID_URL for invalid YouTube URL', async () => {
    vi.mocked(parseYoutubeUrl).mockReturnValue(null);
    await expect(resolveYouTubeBlock('https://example.com/video')).rejects.toThrow(ResolveError);
    await expect(resolveYouTubeBlock('https://example.com/video')).rejects.toMatchObject({ code: 'INVALID_URL' });
  });

  it('throws INVALID_URL for non-YouTube domain', async () => {
    vi.mocked(parseYoutubeUrl).mockReturnValue(null);
    await expect(resolveYouTubeBlock('https://vimeo.com/123456789')).rejects.toThrow(ResolveError);
    await expect(resolveYouTubeBlock('https://vimeo.com/123456789')).rejects.toMatchObject({ code: 'INVALID_URL' });
  });

  it('parses valid watch URL and calls verify', async () => {
    const mockResponse = {
      status: 'OK',
      embeddable: true,
      title: 'Test Video',
      source: 'data-api',
      embeddableHeuristic: false,
      errorCode: null,
      message: null,
    };
    vi.mocked(apiClient.get).mockResolvedValue(mockResponse);
    vi.mocked(parseYoutubeUrl).mockReturnValue({
      videoId: 'dQw4w9WgXcQ',
      startTime: 0,
      aspectRatio: '16:9' as const,
      isShorts: false,
    });

    const result = await resolveYouTubeBlock('https://www.youtube.com/watch?v=dQw4w9WgXcQ');

    expect(result.parsed.videoId).toBe('dQw4w9WgXcQ');
    expect(result.parsed.aspectRatio).toBe('16:9');
    expect(result.payload.videoId).toBe('dQw4w9WgXcQ');
    expect(result.payload.isShorts).toBe(false);
    expect(result.verifyResponse.title).toBe('Test Video');
  });

  it('parses Shorts URL and detects 9:16 aspect ratio', async () => {
    const mockResponse = {
      status: 'OK',
      embeddable: true,
      title: 'Shorts Video',
      source: 'data-api',
      embeddableHeuristic: false,
      errorCode: null,
      message: null,
    };
    vi.mocked(apiClient.get).mockResolvedValue(mockResponse);
    vi.mocked(parseYoutubeUrl).mockReturnValue({
      videoId: 'dQw4w9WgXcQ',
      startTime: 0,
      aspectRatio: '9:16' as const,
      isShorts: true,
    });

    const result = await resolveYouTubeBlock('https://www.youtube.com/shorts/dQw4w9WgXcQ');

    expect(result.parsed.videoId).toBe('dQw4w9WgXcQ');
    expect(result.parsed.aspectRatio).toBe('9:16');
    expect(result.payload.isShorts).toBe(true);
  });

  it('parses youtu.be URL', async () => {
    const mockResponse = {
      status: 'OK',
      embeddable: true,
      title: 'Short Video',
      source: 'data-api',
      embeddableHeuristic: false,
      errorCode: null,
      message: null,
    };
    vi.mocked(apiClient.get).mockResolvedValue(mockResponse);
    vi.mocked(parseYoutubeUrl).mockReturnValue({
      videoId: 'dQw4w9WgXcQ',
      startTime: 0,
      aspectRatio: '16:9' as const,
      isShorts: false,
    });

    const result = await resolveYouTubeBlock('https://youtu.be/dQw4w9WgXcQ');

    expect(result.parsed.videoId).toBe('dQw4w9WgXcQ');
    expect(result.parsed.aspectRatio).toBe('16:9');
  });

  it('throws EMBED_DISABLED when backend returns EMBED_DISABLED', async () => {
    const mockResponse = {
      status: 'EMBED_DISABLED',
      embeddable: false,
      title: 'Test Video',
      source: 'data-api',
      embeddableHeuristic: false,
      errorCode: 'EMBED_DISABLED',
      message: 'Video is not embeddable',
    };
    vi.mocked(apiClient.get).mockResolvedValue(mockResponse);
    vi.mocked(parseYoutubeUrl).mockReturnValue({
      videoId: 'dQw4w9WgXcQ',
      startTime: 0,
      aspectRatio: '16:9' as const,
      isShorts: false,
    });

    await expect(resolveYouTubeBlock('https://www.youtube.com/watch?v=dQw4w9WgXcQ'))
      .rejects.toMatchObject({ code: 'EMBED_DISABLED', message: 'Video is not embeddable' });
  });

  it('throws PRIVATE_VIDEO when backend returns PRIVATE', async () => {
    const mockResponse = {
      status: 'PRIVATE',
      embeddable: null,
      title: 'Private Video',
      source: 'data-api',
      embeddableHeuristic: false,
      errorCode: 'PRIVATE',
      message: 'Video is private',
    };
    vi.mocked(apiClient.get).mockResolvedValue(mockResponse);
    vi.mocked(parseYoutubeUrl).mockReturnValue({
      videoId: 'dQw4w9WgXcQ',
      startTime: 0,
      aspectRatio: '16:9' as const,
      isShorts: false,
    });

    await expect(resolveYouTubeBlock('https://www.youtube.com/watch?v=dQw4w9WgXcQ'))
      .rejects.toMatchObject({ code: 'PRIVATE_VIDEO', message: 'Video is private' });
  });

  it('throws DELETED when backend returns DELETED', async () => {
    const mockResponse = {
      status: 'DELETED',
      embeddable: null,
      title: null,
      source: 'data-api',
      embeddableHeuristic: false,
      errorCode: 'DELETED',
      message: 'Video not found',
    };
    vi.mocked(apiClient.get).mockResolvedValue(mockResponse);
    vi.mocked(parseYoutubeUrl).mockReturnValue({
      videoId: 'dQw4w9WgXcQ',
      startTime: 0,
      aspectRatio: '16:9' as const,
      isShorts: false,
    });

    await expect(resolveYouTubeBlock('https://www.youtube.com/watch?v=dQw4w9WgXcQ'))
      .rejects.toMatchObject({ code: 'DELETED', message: 'Video not found' });
  });

  it('throws NETWORK_ERROR on network failure', async () => {
    vi.mocked(apiClient.get).mockRejectedValue(new Error('Network error'));
    vi.mocked(parseYoutubeUrl).mockReturnValue({
      videoId: 'dQw4w9WgXcQ',
      startTime: 0,
      aspectRatio: '16:9' as const,
      isShorts: false,
    });

    await expect(resolveYouTubeBlock('https://www.youtube.com/watch?v=dQw4w9WgXcQ'))
      .rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  });

  it('throws RATE_LIMITED on 429 response', async () => {
    const error = Object.assign(new Error('Rate limited'), { status: 429 });
    vi.mocked(apiClient.get).mockRejectedValue(error);
    vi.mocked(parseYoutubeUrl).mockReturnValue({
      videoId: 'dQw4w9WgXcQ',
      startTime: 0,
      aspectRatio: '16:9' as const,
      isShorts: false,
    });

    await expect(resolveYouTubeBlock('https://www.youtube.com/watch?v=dQw4w9WgXcQ'))
      .rejects.toMatchObject({ code: 'RATE_LIMITED' });
  });

  it('caches successful responses', async () => {
    const mockResponse = {
      status: 'OK',
      embeddable: true,
      title: 'Cached Video',
      source: 'data-api',
      embeddableHeuristic: false,
      errorCode: null,
      message: null,
    };
    vi.mocked(apiClient.get).mockResolvedValue(mockResponse);
    vi.mocked(parseYoutubeUrl).mockReturnValue({
      videoId: 'dQw4w9WgXcQ',
      startTime: 0,
      aspectRatio: '16:9' as const,
      isShorts: false,
    });

    await resolveYouTubeBlock('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    await resolveYouTubeBlock('https://www.youtube.com/watch?v=dQw4w9WgXcQ');

    // Should only call API once due to cache
    expect(apiClient.get).toHaveBeenCalledTimes(1);
  });

  it('passes AbortSignal to apiClient.get and rejects with AbortError', async () => {
    const controller = new AbortController();
    vi.mocked(parseYoutubeUrl).mockReturnValue({
      videoId: 'dQw4w9WgXcQ',
      startTime: 0,
      aspectRatio: '16:9' as const,
      isShorts: false,
    });
    vi.mocked(apiClient.get).mockImplementation((_url: string, options?: { signal?: AbortSignal }) => {
      return new Promise((_resolve, reject) => {
        options?.signal?.addEventListener('abort', () => {
          reject(new DOMException('The operation was aborted.', 'AbortError'));
        });
      });
    });

    const promise = resolveYouTubeBlock('https://www.youtube.com/watch?v=dQw4w9WgXcQ', {
      signal: controller.signal,
    });
    expect(apiClient.get).toHaveBeenCalledWith(
      expect.stringContaining('/api/youtube/verify?videoId=dQw4w9WgXcQ'),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );

    controller.abort();

    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
    expect(verifyCache.has('dQw4w9WgXcQ')).toBe(false);
    expect(pendingVerifies.has('dQw4w9WgXcQ')).toBe(false);
  });

  it('does not cache or keep a pending request when verifyVideoId is aborted', async () => {
    const controller = new AbortController();
    vi.mocked(apiClient.get).mockImplementation((_url: string, options?: { signal?: AbortSignal }) => {
      return new Promise((_resolve, reject) => {
        options?.signal?.addEventListener('abort', () => {
          reject(new DOMException('The operation was aborted.', 'AbortError'));
        });
      });
    });

    const promise = verifyVideoId('dQw4w9WgXcQ', { signal: controller.signal });
    controller.abort();

    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
    expect(verifyCache.has('dQw4w9WgXcQ')).toBe(false);
    expect(pendingVerifies.has('dQw4w9WgXcQ')).toBe(false);
  });

  it('keeps a shared pending verify alive for another caller when one signal aborts', async () => {
    const firstController = new AbortController();
    const secondController = new AbortController();
    let resolveRequest: ((value: unknown) => void) | undefined;
    vi.mocked(apiClient.get).mockImplementation(() => {
      return new Promise((resolve) => {
        resolveRequest = resolve;
      });
    });

    const first = verifyVideoId('dQw4w9WgXcQ', { signal: firstController.signal });
    const second = verifyVideoId('dQw4w9WgXcQ', { signal: secondController.signal });

    firstController.abort();
    await expect(first).rejects.toMatchObject({ name: 'AbortError' });

    const response = {
      status: 'OK',
      embeddable: true,
      title: 'Test Video',
      source: 'data-api',
      embeddableHeuristic: false,
      errorCode: null,
      message: null,
    };
    resolveRequest?.(response);

    await expect(second).resolves.toEqual(response);
    expect(verifyCache.get('dQw4w9WgXcQ')?.response).toEqual(response);
    expect(apiClient.get).toHaveBeenCalledTimes(1);
  });
});

describe('validateDragPayload', () => {
  it('returns payload for valid drag data', () => {
    const data = {
      videoId: 'dQw4w9WgXcQ',
      isShorts: false,
      title: 'Test',
      embeddable: true,
    };
    const result = validateDragPayload(data);
    expect(result).toEqual(data);
  });

  it('returns null for missing videoId', () => {
    const data = { isShorts: false };
    expect(validateDragPayload(data)).toBeNull();
  });

  it('returns null for invalid videoId length', () => {
    const data = { videoId: 'short', isShorts: false };
    expect(validateDragPayload(data)).toBeNull();
  });

  it('returns null for non-object', () => {
    expect(validateDragPayload('string')).toBeNull();
    expect(validateDragPayload(null)).toBeNull();
    expect(validateDragPayload(undefined)).toBeNull();
  });

  it('returns null for non-boolean isShorts', () => {
    const data = { videoId: 'dQw4w9WgXcQ', isShorts: 'true' };
    expect(validateDragPayload(data)).toBeNull();
  });
});

describe('createDragTransfer', () => {
  it('creates correct transfer object', () => {
    const payload = {
      videoId: 'dQw4w9WgXcQ',
      isShorts: false,
      title: 'Test',
    };
    const result = createDragTransfer(payload);
    expect(result.mime).toBe('application/x-youtube-block');
    expect(result.mime).toBe(YT_MIME_ERROR);
    expect(JSON.parse(result.data)).toEqual(payload);
  });
});

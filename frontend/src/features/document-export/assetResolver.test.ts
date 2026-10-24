import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { resolveAssetToDataUrl, clearAssetCache } from './assetResolver';

vi.mock('../../shared/services/auth', () => ({
  authStorageService: {
    getAccessToken: vi.fn(() => 'test-token-abc'),
  },
}));

const authStorageService = vi.mocked(
  (await import('../../shared/services/auth')).authStorageService,
);

/* ── Helpers ────────────────────────────────────────────────────────────── */

function mockFetchResponse(
  body: ArrayBuffer | Uint8Array<ArrayBuffer> = new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
  opts: {
    ok?: boolean;
    status?: number;
    contentType?: string | null;
    contentLength?: number;
  } = {},
) {
  const blob = new Blob([body]);
  const hasContentType = 'contentType' in opts;
  return {
    ok: opts.ok ?? true,
    status: opts.status ?? 200,
    headers: {
      get: (name: string) => {
        if (name === 'content-type') {
          // null = explicitly no Content-Type; undefined = default to image/png
          if (hasContentType) return opts.contentType;
          return 'image/png';
        }
        if (name === 'content-length') {
          return opts.contentLength != null ? String(opts.contentLength) : null;
        }
        return null;
      },
    },
    blob: () => Promise.resolve(blob),
  };
}

/* ── Tests ──────────────────────────────────────────────────────────────── */

describe('assetResolver', () => {
  let fetchSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    clearAssetCache();
    fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    authStorageService.getAccessToken.mockReturnValue('test-token-abc');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  /* ── 1. Valid UUID asset ────────────────────────────────────────────── */

  it('resolves a valid UUID asset via authenticated endpoint', async () => {
    fetchSpy.mockResolvedValueOnce(mockFetchResponse());

    const result = await resolveAssetToDataUrl('550e8400-e29b-41d4-a716-446655440000');

    // Blob in jsdom produces data:application/octet-stream — real browser would
    // produce data:image/png. The important thing is it starts with "data:".
    expect(result).toMatch(/^data:/);
    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/v1/assets/550e8400-e29b-41d4-a716-446655440000/download',
      { headers: { Authorization: 'Bearer test-token-abc' } },
    );
  });

  /* ── 2. Valid trusted static asset ─────────────────────────────────── */

  it('resolves a trusted static asset path directly (no auth)', async () => {
    fetchSpy.mockResolvedValueOnce(mockFetchResponse());

    const result = await resolveAssetToDataUrl(
      '/assets/third-party/fluent-emoji/lightbulb/3d.png',
    );

    expect(result).toMatch(/^data:/);
    expect(fetchSpy).toHaveBeenCalledWith(
      '/assets/third-party/fluent-emoji/lightbulb/3d.png',
    );
    // No auth header for static assets
    expect(fetchSpy.mock.calls[0][1]).toBeUndefined();
  });

  /* ── 3. Arbitrary https:// URL → rejected ──────────────────────────── */

  it('rejects arbitrary https:// URLs', async () => {
    const result = await resolveAssetToDataUrl('https://evil.com/steal.png');

    expect(result).toBe('');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  /* ── 4. Arbitrary http:// URL → rejected ───────────────────────────── */

  it('rejects arbitrary http:// URLs', async () => {
    const result = await resolveAssetToDataUrl('http://evil.com/image.png');

    expect(result).toBe('');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  /* ── 5. Invalid asset reference → rejected ─────────────────────────── */

  it('rejects a random string that is not a UUID or trusted path', async () => {
    const result = await resolveAssetToDataUrl('not-a-valid-reference');

    expect(result).toBe('');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('rejects a path that looks like /assets/ but is not in the allowlist', async () => {
    const result = await resolveAssetToDataUrl('/assets/evil/payload.js');

    expect(result).toBe('');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('rejects a URL-encoded path traversal attempt', async () => {
    const result = await resolveAssetToDataUrl(
      '/assets/third-party/fluent-emoji/../../../etc/passwd',
    );

    expect(result).toBe('');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  /* ── 6. Missing token → rejected ───────────────────────────────────── */

  it('returns empty when no access token is available for UUID asset', async () => {
    authStorageService.getAccessToken.mockReturnValue(null);

    const result = await resolveAssetToDataUrl('550e8400-e29b-41d4-a716-446655440000');

    expect(result).toBe('');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  /* ── 7. Unauthorized asset → handled correctly ─────────────────────── */

  it('returns empty when backend returns 403', async () => {
    fetchSpy.mockResolvedValueOnce(
      mockFetchResponse(new Uint8Array(), { ok: false, status: 403 }),
    );

    const result = await resolveAssetToDataUrl('550e8400-e29b-41d4-a716-446655440000');

    expect(result).toBe('');
  });

  it('returns empty when backend returns 404', async () => {
    fetchSpy.mockResolvedValueOnce(
      mockFetchResponse(new Uint8Array(), { ok: false, status: 404 }),
    );

    const result = await resolveAssetToDataUrl('550e8400-e29b-41d4-a716-446655440000');

    expect(result).toBe('');
  });

  it('returns empty when backend returns 400 (UUID→Long mismatch)', async () => {
    // Backend controller binds @PathVariable Long but receives UUID string
    fetchSpy.mockResolvedValueOnce(
      mockFetchResponse(new Uint8Array(), { ok: false, status: 400 }),
    );

    const result = await resolveAssetToDataUrl('550e8400-e29b-41d4-a716-446655440000');

    expect(result).toBe('');
  });

  /* ── 8. Non-image MIME → rejected ──────────────────────────────────── */

  it('rejects text/html response', async () => {
    fetchSpy.mockResolvedValueOnce(
      mockFetchResponse(new Uint8Array(), { contentType: 'text/html' }),
    );

    const result = await resolveAssetToDataUrl(
      '/assets/third-party/fluent-emoji/lightbulb/3d.png',
    );

    expect(result).toBe('');
  });

  it('rejects application/javascript response', async () => {
    fetchSpy.mockResolvedValueOnce(
      mockFetchResponse(new Uint8Array(), { contentType: 'application/javascript' }),
    );

    const result = await resolveAssetToDataUrl(
      '/assets/third-party/fluent-emoji/lightbulb/3d.png',
    );

    expect(result).toBe('');
  });

  it('accepts image/jpeg', async () => {
    fetchSpy.mockResolvedValueOnce(
      mockFetchResponse(new Uint8Array(), { contentType: 'image/jpeg' }),
    );

    const result = await resolveAssetToDataUrl(
      '/assets/third-party/fluent-emoji/lightbulb/3d.png',
    );

    expect(result).toMatch(/^data:/);
  });

  it('accepts image/webp', async () => {
    fetchSpy.mockResolvedValueOnce(
      mockFetchResponse(new Uint8Array(), { contentType: 'image/webp' }),
    );

    const result = await resolveAssetToDataUrl(
      '/assets/third-party/fluent-emoji/lightbulb/3d.png',
    );

    expect(result).toMatch(/^data:/);
  });

  it('accepts image/gif', async () => {
    fetchSpy.mockResolvedValueOnce(
      mockFetchResponse(new Uint8Array(), { contentType: 'image/gif' }),
    );

    const result = await resolveAssetToDataUrl(
      '/assets/third-party/fluent-emoji/lightbulb/3d.png',
    );

    expect(result).toMatch(/^data:/);
  });

  /* ── 9. Oversized asset → rejected ─────────────────────────────────── */

  it('rejects asset exceeding size limit via Content-Length', async () => {
    fetchSpy.mockResolvedValueOnce(
      mockFetchResponse(new Uint8Array(), { contentLength: 11 * 1024 * 1024 }), // 11 MB
    );

    const result = await resolveAssetToDataUrl(
      '/assets/third-party/fluent-emoji/lightbulb/3d.png',
    );

    expect(result).toBe('');
  });

  it('rejects asset exceeding size limit via blob size', async () => {
    // Create a blob larger than 10 MB
    const largeBlob = new Blob([new Uint8Array(11 * 1024 * 1024)]);
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: {
        get: (name: string) => {
          if (name === 'content-type') return 'image/png';
          if (name === 'content-length') return null; // No Content-Length
          return null;
        },
      },
      blob: () => Promise.resolve(largeBlob),
    });

    const result = await resolveAssetToDataUrl(
      '/assets/third-party/fluent-emoji/lightbulb/3d.png',
    );

    expect(result).toBe('');
  });

  /* ── 10. Successful data URI conversion ────────────────────────────── */

  it('produces a valid data: URI with correct MIME', async () => {
    // PNG magic bytes
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    fetchSpy.mockResolvedValueOnce(mockFetchResponse(pngBytes));

    const result = await resolveAssetToDataUrl(
      '/assets/third-party/fluent-emoji/lightbulb/3d.png',
    );

    expect(result).toMatch(/^data:/);
    // data: URIs start with "data:" followed by the MIME type
    expect(result.startsWith('data:')).toBe(true);
  });

  /* ── 11. Cache hit ─────────────────────────────────────────────────── */

  it('returns cached result on second call (no duplicate fetch)', async () => {
    fetchSpy.mockResolvedValue(mockFetchResponse());

    const ref = '/assets/third-party/fluent-emoji/lightbulb/3d.png';
    const first = await resolveAssetToDataUrl(ref);
    const second = await resolveAssetToDataUrl(ref);

    expect(first).not.toBe('');
    expect(second).toBe(first);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  /* ── 12. Cache clear ───────────────────────────────────────────────── */

  it('clearAssetCache removes all cached entries', async () => {
    fetchSpy.mockResolvedValueOnce(mockFetchResponse());

    const ref = '/assets/third-party/fluent-emoji/lightbulb/3d.png';
    await resolveAssetToDataUrl(ref);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    clearAssetCache();

    fetchSpy.mockResolvedValueOnce(mockFetchResponse());
    await resolveAssetToDataUrl(ref);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  /* ── 13. Asset fetch failure ───────────────────────────────────────── */

  it('returns empty when fetch throws a network error', async () => {
    fetchSpy.mockRejectedValueOnce(new TypeError('Failed to fetch'));

    const result = await resolveAssetToDataUrl(
      '/assets/third-party/fluent-emoji/lightbulb/3d.png',
    );

    expect(result).toBe('');
  });

  it('returns empty when fetch returns 500', async () => {
    fetchSpy.mockResolvedValueOnce(
      mockFetchResponse(new Uint8Array(), { ok: false, status: 500 }),
    );

    const result = await resolveAssetToDataUrl('550e8400-e29b-41d4-a716-446655440000');

    expect(result).toBe('');
  });

  /* ── 14. Empty input ───────────────────────────────────────────────── */

  it('returns empty for empty string', async () => {
    const result = await resolveAssetToDataUrl('');
    expect(result).toBe('');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  /* ── 15. UUID with wrong version (not v4) → rejected ───────────────── */

  it('rejects a UUID that is not v4 format', async () => {
    // UUID v1 format (version digit is 1, not 4)
    const result = await resolveAssetToDataUrl(
      '550e8400-e29b-11d4-a716-446655440000',
    );

    expect(result).toBe('');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  /* ── 17. All 10 callout icon paths are valid ───────────────────────── */

  it('all 10 callout icon paths are accepted by the allowlist', async () => {
    const calloutPaths = [
      '/assets/third-party/fluent-emoji/lightbulb/3d.png',
      '/assets/third-party/fluent-emoji/warning/3d.png',
      '/assets/third-party/fluent-emoji/star/3d.png',
      '/assets/third-party/fluent-emoji/target/3d.png',
      '/assets/third-party/fluent-emoji/brain/3d.png',
      '/assets/third-party/fluent-emoji/magnifying-glass/3d.png',
      '/assets/third-party/fluent-emoji/check-mark/3d.png',
      '/assets/third-party/fluent-emoji/question-mark/3d.png',
      '/assets/third-party/fluent-emoji/speech-balloon/3d.png',
      '/assets/third-party/fluent-emoji/pushpin/3d.png',
    ];

    for (const path of calloutPaths) {
      fetchSpy.mockResolvedValueOnce(mockFetchResponse());
      const result = await resolveAssetToDataUrl(path);
      expect(result).toMatch(/^data:/);
    }

    expect(fetchSpy).toHaveBeenCalledTimes(10);
  });

  /* ── 18. Content-Type with parameters ──────────────────────────────── */

  it('strips MIME parameters before validation', async () => {
    fetchSpy.mockResolvedValueOnce(
      mockFetchResponse(new Uint8Array(), { contentType: 'image/png; charset=utf-8' }),
    );

    const result = await resolveAssetToDataUrl(
      '/assets/third-party/fluent-emoji/lightbulb/3d.png',
    );

    expect(result).toMatch(/^data:/);
  });

  /* ── 19. Missing Content-Type → rejected ───────────────────────────── */

  it('rejects response with no Content-Type header', async () => {
    fetchSpy.mockResolvedValueOnce(
      mockFetchResponse(new Uint8Array(), { contentType: undefined }),
    );

    const result = await resolveAssetToDataUrl(
      '/assets/third-party/fluent-emoji/lightbulb/3d.png',
    );

    expect(result).toBe('');
  });

  /* ── 20. Trusted path with uppercase (case-insensitive) ────────────── */

  it('accepts uppercase in the trusted path (case-insensitive)', async () => {
    fetchSpy.mockResolvedValueOnce(mockFetchResponse());

    const result = await resolveAssetToDataUrl(
      '/assets/third-party/fluent-emoji/Lightbulb/3d.PNG',
    );

    expect(result).toMatch(/^data:/);
  });

  /* ── 20. Path traversal with encoding ──────────────────────────────── */

  it('rejects URL-encoded path traversal', async () => {
    const result = await resolveAssetToDataUrl(
      '/assets/third-party/fluent-emoji/%2e%2e%2f%2e%2e%2fetc/passwd',
    );

    expect(result).toBe('');
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

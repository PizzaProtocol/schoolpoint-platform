import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { NotFoundError } from '../api/errors/NotFoundError';
import { clearPeaksCache, clientSidePeaksProvider } from './clientSidePeaksProvider';

const HERE = dirname(fileURLToPath(import.meta.url));
const MP3_BYTES = new Uint8Array(readFileSync(join(HERE, 'test-fixtures', 'probe-tone.mp3')));

/**
 * Regression tests for the client-side peaks provider.
 *
 * Root-cause coverage: concurrent players for the SAME asset used to share one
 * in-flight download bound to the first player's AbortSignal. Unmounting that
 * player (StrictMode remount in dev, closing a preview while the canvas player
 * stays mounted) aborted the shared fetch, so every surviving player lost its
 * waveform AND its peaks-derived duration. Each consumer now only races the
 * shared work against its own signal.
 */

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function streamOf(bytes: Uint8Array): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
}

function okResponse(bytes: Uint8Array): Response {
  return new Response(streamOf(bytes), {
    status: 200,
    headers: { 'content-type': 'audio/mpeg', 'content-length': String(bytes.length) },
  });
}

interface DecodeControl {
  calls: number;
  gate: ReturnType<typeof deferred<AudioBuffer>> | null;
}

function installAudioStubs(decode: DecodeControl): void {
  decode.calls = 0;
  decode.gate = null;
  class FakeOfflineAudioContext {
    readonly channels: number;
    readonly length: number;
    readonly sampleRate: number;
    constructor(channels: number, length: number, sampleRate: number) {
      this.channels = channels;
      this.length = length;
      this.sampleRate = sampleRate;
    }

    async decodeAudioData(): Promise<AudioBuffer> {
      decode.calls += 1;
      decode.gate = deferred<AudioBuffer>();
      return decode.gate.promise;
    }

    async close(): Promise<void> {
      /* released immediately after decoding */
    }
  }
  vi.stubGlobal('OfflineAudioContext', FakeOfflineAudioContext);
}

function fakeDecoded(durationSeconds: number): AudioBuffer {
  const length = 8000;
  const data = new Float32Array(length).fill(0.25);
  return {
    duration: durationSeconds,
    length,
    numberOfChannels: 1,
    getChannelData: () => data,
  } as unknown as AudioBuffer;
}

describe('clientSidePeaksProvider', () => {
  beforeEach(() => {
    clearPeaksCache();
    localStorage.clear();
    localStorage.setItem('sp.auth.access-token.v1', 'test-token');
    vi.unstubAllGlobals();
  });

  it('shares one download between players and survives the first player unmounting', async () => {
    const fetchMock = vi.fn(async () => okResponse(MP3_BYTES));
    vi.stubGlobal('fetch', fetchMock);
    const decode: DecodeControl = { calls: 0, gate: null };
    installAudioStubs(decode);

    const first = new AbortController();
    const second = new AbortController();
    const firstRequest = clientSidePeaksProvider.fetchPeaks({
      url: '/api/v1/assets/shared/stream',
      signal: first.signal,
      bucketCount: 2000,
    });
    const secondRequest = clientSidePeaksProvider.fetchPeaks({
      url: '/api/v1/assets/shared/stream',
      signal: second.signal,
      bucketCount: 2000,
    });
    // Let both consumers attach to the shared in-flight work.
    await Promise.resolve();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // The first player unmounts (StrictMode remount / preview closed).
    first.abort();
    await expect(firstRequest).rejects.toSatisfy(
      (error: unknown) => error instanceof DOMException && error.name === 'AbortError',
    );

    // The surviving player still gets real peaks from the SAME download.
    expect(decode.calls).toBe(1);
    await vi.waitFor(() => expect(decode.gate).not.toBeNull());
    decode.gate?.resolve(fakeDecoded(3.03));
    const result = await secondRequest;
    expect(result.durationSeconds).toBeCloseTo(3.03, 2);
    expect(result.degraded).toBe(false);
    expect(result.peaks[0]?.length).toBe(2000);
  });

  it('serves remounts from the cache without a second download', async () => {
    const fetchMock = vi.fn(async () => okResponse(MP3_BYTES));
    vi.stubGlobal('fetch', fetchMock);
    const decode: DecodeControl = { calls: 0, gate: null };
    installAudioStubs(decode);

    const first = clientSidePeaksProvider.fetchPeaks({
      url: '/api/v1/assets/cached/stream',
      signal: new AbortController().signal,
      bucketCount: 2000,
    });
    await Promise.resolve();
    await vi.waitFor(() => expect(decode.gate).not.toBeNull());
    decode.gate?.resolve(fakeDecoded(3.03));
    await first;

    const second = await clientSidePeaksProvider.fetchPeaks({
      url: '/api/v1/assets/cached/stream',
      signal: new AbortController().signal,
      bucketCount: 2000,
    });
    expect(second.durationSeconds).toBeCloseTo(3.03, 2);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(decode.calls).toBe(1);
  });

  it('returns flat peaks without duration when the asset exceeds the decode budget', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(streamOf(new Uint8Array([1, 2, 3])), {
          status: 200,
          headers: { 'content-type': 'audio/mpeg', 'content-length': String(30 * 1024 * 1024) },
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const decode: DecodeControl = { calls: 0, gate: null };
    installAudioStubs(decode);

    const result = await clientSidePeaksProvider.fetchPeaks({
      url: '/api/v1/assets/huge/stream',
      signal: new AbortController().signal,
      bucketCount: 2000,
    });
    expect(result.degraded).toBe(true);
    expect(result.durationSeconds).toBe(0);
    expect(decode.calls).toBe(0);
  });

  it('propagates stream HTTP failures to every waiting player', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(null, { status: 404, statusText: 'Not Found', headers: { 'content-type': 'audio/mpeg' } }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const decode: DecodeControl = { calls: 0, gate: null };
    installAudioStubs(decode);

    await expect(
      clientSidePeaksProvider.fetchPeaks({
        url: '/api/v1/assets/missing/stream',
        signal: new AbortController().signal,
        bucketCount: 2000,
      }),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(decode.calls).toBe(0);
  });
});

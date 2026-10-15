import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ForbiddenError } from '../api/errors/ForbiddenError';
import { NotFoundError } from '../api/errors/NotFoundError';
import { ServerError } from '../api/errors/ServerError';
import { UnauthorizedError } from '../api/errors/UnauthorizedError';
import { ApiError } from '../api/errors/ApiError';
import { AudioMediaStream } from './mediaStreamSource';

/**
 * Regression tests for the MSE transport (mediaStreamSource.ts).
 *
 * Root-cause coverage: Chromium rejects `SourceBuffer.mode = 'segments'` for
 * MP3 (byte-stream with generated timestamps) with a TypeError; without the
 * `sequence` fallback every MP3 failed with an unclassified error and the
 * player reported playback failure at 0:00/0:00.
 */

interface FakeSourceBuffer {
  mode: string;
  updating: boolean;
  appendBuffer: (chunk: BufferSource) => void;
  addEventListener: (type: string, listener: () => void) => void;
  removeEventListener: (type: string, listener: () => void) => void;
  remove: (from: number, to: number) => void;
}

interface FakeMediaSource {
  readyState: string;
  duration: number;
  listeners: Map<string, Array<() => void>>;
  sourceBuffer: FakeSourceBuffer | null;
  rejectSegmentsMode: boolean;
  appended: BufferSource[];
  endOfStreamCalled: boolean;
  addEventListener: (type: string, listener: () => void) => void;
  removeEventListener: (type: string, listener: () => void) => void;
  addSourceBuffer: (mime: string) => FakeSourceBuffer;
  endOfStream: () => void;
  emit: (type: string) => void;
}

const createdSources: FakeMediaSource[] = [];

function makeSourceBuffer(host: FakeMediaSource): FakeSourceBuffer {
  let currentMode = 'sequence';
  return {
    updating: false,
    appended: [],
    appendBuffer(chunk: BufferSource) {
      host.appended.push(chunk);
    },
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    remove: () => undefined,
    get mode() {
      return currentMode;
    },
    set mode(value: string) {
      // Mirrors Chromium for audio/mpeg: only 'sequence' is accepted.
      if (value === 'segments' && host.rejectSegmentsMode) {
        throw new TypeError(
          "Failed to set the 'mode' property on 'SourceBuffer': "
            + 'The mode value provided (segments) is invalid for a byte stream format '
            + 'that uses generated timestamps.',
        );
      }
      currentMode = value;
    },
  } as unknown as FakeSourceBuffer & { appended: BufferSource[] };
}

function installMediaSourceStub(): void {
  const instances = createdSources;
  class FakeMS {
    static isTypeSupported(mime: string): boolean {
      return mime === 'audio/mpeg';
    }

    readonly listeners = new Map<string, Array<() => void>>();

    readyState = 'open';

    duration = Infinity;

    sourceBuffer: FakeSourceBuffer | null = null;

    rejectSegmentsMode = true;

    appended: BufferSource[] = [];

    endOfStreamCalled = false;

    constructor() {
      instances.push(this as unknown as FakeMediaSource);
    }

    addEventListener(type: string, listener: () => void): void {
      const list = this.listeners.get(type) ?? [];
      list.push(listener);
      this.listeners.set(type, list);
    }

    removeEventListener(type: string, listener: () => void): void {
      const list = this.listeners.get(type) ?? [];
      this.listeners.set(
        type,
        list.filter((entry) => entry !== listener),
      );
    }

    addSourceBuffer(): FakeSourceBuffer {
      const buffer = makeSourceBuffer(this as unknown as FakeMediaSource);
      this.sourceBuffer = buffer;
      return buffer;
    }

    endOfStream(): void {
      this.endOfStreamCalled = true;
      this.readyState = 'ended';
    }

    emit(type: string): void {
      for (const listener of this.listeners.get(type) ?? []) listener();
    }
  }
  vi.stubGlobal('MediaSource', FakeMS);
}

function mp3Response(status: number, body: Uint8Array): Response {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      // Two chunks: proves the pump appends incrementally, not in one blob.
      const half = Math.max(1, Math.floor(body.length / 2));
      controller.enqueue(body.slice(0, half));
      controller.enqueue(body.slice(half));
      controller.close();
    },
  });
  return new Response(status === 200 ? stream : null, {
    status,
    statusText: status === 200 ? 'OK' : `Error ${status}`,
    headers: { 'content-type': 'audio/mpeg', 'content-length': String(body.length) },
  });
}

const MP3_BYTES = new Uint8Array([0xff, 0xfb, 0x90, 0x64, 0x01, 0x02, 0x03, 0x04]);

describe('AudioMediaStream', () => {
  beforeEach(() => {
    createdSources.length = 0;
    localStorage.clear();
    localStorage.setItem('sp.auth.access-token.v1', 'test-token');
    vi.unstubAllGlobals();
    installMediaSourceStub();
    vi.stubGlobal('URL', {
      createObjectURL: () => 'blob:fake-mediasource',
      revokeObjectURL: () => undefined,
    });
    vi.spyOn(window.HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
    vi.spyOn(window.HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  });

  async function startOk(stream: AudioMediaStream): Promise<void> {
    const pending = stream.start();
    // Let start() reach the sourceopen wait, then open the MediaSource.
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
    for (const source of createdSources) source.emit('sourceopen');
    await pending;
  }

  it('falls back to sequence mode when the browser rejects segments (MP3 root cause)', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => mp3Response(200, MP3_BYTES));
    vi.stubGlobal('fetch', fetchMock);

    let buffered = false;
    const failures: unknown[] = [];
    const stream = new AudioMediaStream({
      url: '/api/v1/assets/uuid/stream',
      onBuffered: () => {
        buffered = true;
      },
      onFailure: (failure) => failures.push(failure),
    });

    await startOk(stream);
    // The background pump keeps appending; give it a macrotask.
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(createdSources).toHaveLength(1);
    expect(createdSources[0]?.sourceBuffer?.mode).toBe('sequence');
    expect(createdSources[0]?.appended.length).toBeGreaterThan(0);
    expect(buffered).toBe(true);
    expect(failures).toEqual([]);
    // The request carries auth but never a Range header.
    const [, init] = fetchMock.mock.calls[0];
    if (init == null) throw new Error('expected fetch init with auth headers');
    const headers = init.headers as Record<string, string>;
    expect(headers['Authorization']).toBe('Bearer test-token');
    expect(headers['Range']).toBeUndefined();

    stream.destroy();
    stream.destroy();
  });

  it('reports unsupported containers instead of failing silently', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => mp3Response(200, MP3_BYTES)));
    // Nothing is playable: response type, caller hint and fallback all fail.
    (globalThis.MediaSource as unknown as { isTypeSupported: () => boolean }).isTypeSupported = () => false;

    const stream = new AudioMediaStream({ url: '/api/v1/assets/uuid/stream' });
    const pending = stream.start();
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
    for (const source of createdSources) source.emit('sourceopen');
    await expect(pending).rejects.toThrow('Unsupported audio container');
    stream.destroy();
  });

  it.each([
    [404, NotFoundError],
    [403, ForbiddenError],
    [401, UnauthorizedError],
    [500, ServerError],
  ])('maps HTTP %i to %s', async (status, errorClass) => {
    vi.stubGlobal('fetch', vi.fn(async () => mp3Response(status, MP3_BYTES)));
    const stream = new AudioMediaStream({ url: '/api/v1/assets/uuid/stream' });
    const pending = stream.start();
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
    for (const source of createdSources) source.emit('sourceopen');
    await expect(pending).rejects.toBeInstanceOf(errorClass);
    stream.destroy();
  });

  it('keeps exotic statuses typed (HTTP 400 stays a 400 ApiError for the adapter)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => mp3Response(400, MP3_BYTES)));
    const stream = new AudioMediaStream({ url: '/api/v1/assets/uuid/stream' });
    const pending = stream.start();
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
    for (const source of createdSources) source.emit('sourceopen');
    const error = await pending.catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(400);
    stream.destroy();
  });

  it('refuses to stream without a token instead of earning an opaque 401', async () => {
    localStorage.clear();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const stream = new AudioMediaStream({ url: '/api/v1/assets/uuid/stream' });
    const pending = stream.start();
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
    for (const source of createdSources) source.emit('sourceopen');
    await expect(pending).rejects.toBeInstanceOf(UnauthorizedError);
    expect(fetchMock).not.toHaveBeenCalled();
    stream.destroy();
  });
});

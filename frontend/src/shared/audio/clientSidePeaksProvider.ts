/**
 * Client-side waveform peak computation (Phase 3).
 *
 * Peaks are produced in the browser from the asset bytes: one authenticated
 * deferred fetch, decoded with an `OfflineAudioContext` at a low sample rate and
 * downsampled to fixed buckets. Decoding at 8 kHz instead of the source rate
 * keeps the transient decoded buffer small, and the buffer plus the audio
 * context are released immediately afterwards — peak data is the only thing
 * that survives.
 *
 * Two guards keep long recordings safe:
 * - the download aborts as soon as it exceeds {@link MAX_SOURCE_BYTES}, so a
 *   huge asset can never balloon memory;
 * - results are cached per asset so remounting a player does not re-decode.
 *
 * The result is a waveform DISPLAY aid only: it is computed independently of
 * the playback transport and never blocks play/pause or seeking.
 */

import { buildStreamHeaders, toStreamHttpError } from './streamAuth';
import type { PeaksProvider, PeaksRequest, PeaksResult } from './peaksProvider';

/** Decode budget per asset; larger payloads skip client-side peaks. */
const MAX_SOURCE_BYTES = 24 * 1024 * 1024;
/** Decoding resample rate — 8 kHz is the WebAudio floor and plenty for a waveform. */
const DECODE_SAMPLE_RATE = 8000;
/** Cached waveform datasets; a handful of open players is the realistic bound. */
const MAX_CACHE_ENTRIES = 8;

const cache = new Map<string, PeaksResult>();
const inFlight = new Map<string, Promise<PeaksResult>>();

/** Path of an absolute or root-relative URL — the form error handlers expect. */
function requestPath(url: string): string {
  try {
    return new URL(url, window.location.origin).pathname;
  } catch {
    return url;
  }
}

function remember(key: string, value: PeaksResult): PeaksResult {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next();
    if (!oldest.done) cache.delete(oldest.value);
  }
  cache.set(key, value);
  return value;
}

/** Flat waveform used when real peaks are unavailable but the duration is known. */
function flatPeaks(bucketCount: number, durationSeconds: number): PeaksResult {
  const count = Math.max(1, bucketCount);
  return {
    peaks: [new Float32Array(count).fill(0.18)],
    durationSeconds,
    degraded: true,
  };
}

/** Reads the whole asset, aborting as soon as the decode budget is exceeded. */
async function readAssetBytes(url: string, signal: AbortSignal): Promise<ArrayBuffer | null> {
  const response = await fetch(url, {
    headers: buildStreamHeaders(),
    signal,
    credentials: 'omit',
    cache: 'no-store',
  });
  if (!response.ok) {
    throw toStreamHttpError(requestPath(url), response.status, response.statusText);
  }

  const declaredLength = Number(response.headers.get('content-length') ?? '0');
  if (Number.isFinite(declaredLength) && declaredLength > MAX_SOURCE_BYTES) {
    return null;
  }

  const body = response.body;
  if (!body) {
    const buffer = await response.arrayBuffer();
    return buffer.byteLength > MAX_SOURCE_BYTES ? null : buffer;
  }

  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;

      total += value.byteLength;
      if (total > MAX_SOURCE_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  chunks.length = 0;
  return merged.buffer;
}

/** Reduces the decoded buffer to `bucketCount` magnitudes, merging channels. */
function downsample(buffer: AudioBuffer, bucketCount: number): Float32Array {
  const buckets = Math.max(1, bucketCount);
  const result = new Float32Array(buckets);
  const length = buffer.length;
  const channels = Math.min(buffer.numberOfChannels, 2);

  for (let channelIndex = 0; channelIndex < channels; channelIndex += 1) {
    const data = buffer.getChannelData(channelIndex);
    for (let bucket = 0; bucket < buckets; bucket += 1) {
      const from = Math.floor((bucket * length) / buckets);
      const to = Math.min(length, Math.max(from + 1, Math.floor(((bucket + 1) * length) / buckets)));

      let peak = 0;
      for (let index = from; index < to; index += 1) {
        const value = data[index] ?? 0;
        const magnitude = value < 0 ? -value : value;
        if (magnitude > peak) peak = magnitude;
      }
      if (peak > (result[bucket] ?? 0)) result[bucket] = peak;
    }
  }

  return result;
}

class ClientSidePeaksProvider implements PeaksProvider {
  readonly id = 'client-side';

  fetchPeaks({ url, signal, bucketCount }: PeaksRequest): Promise<PeaksResult> {
    const cached = cache.get(url);
    if (cached) return Promise.resolve(cached);

    let pending = inFlight.get(url);
    if (!pending) {
      // The shared download is owned by the provider, NOT by any single
      // consumer: aborting one player (StrictMode remount, preview closed
      // while a second player shows the same asset, fast replace) must not
      // reject the fetch every other consumer is awaiting. The download stays
      // bounded by MAX_SOURCE_BYTES and still populates the cache, so a
      // remount right after an abort usually hits the cache instead of the
      // network. Each consumer only races the shared work against its OWN
      // signal below.
      const owned = new AbortController();
      const request = this.compute(url, owned.signal, bucketCount)
        .then((result) => remember(url, result))
        .finally(() => {
          if (inFlight.get(url) === request) inFlight.delete(url);
        });

      inFlight.set(url, request);
      pending = request;
    }

    if (signal.aborted) {
      return Promise.reject(new DOMException('Peaks request was aborted', 'AbortError'));
    }
    return Promise.race([pending, abortOf(signal)]);
  }

  private async compute(
    url: string,
    signal: AbortSignal,
    bucketCount: number,
  ): Promise<PeaksResult> {
    const bytes = await readAssetBytes(url, signal);
    if (bytes === null) {
      // Over budget: report no peaks but let the transport keep its own duration.
      return flatPeaks(bucketCount, 0);
    }

    let context: OfflineAudioContext | null = null;
    try {
      context = new OfflineAudioContext(1, 1, DECODE_SAMPLE_RATE);
      const decoded = await context.decodeAudioData(bytes);
      return {
        peaks: [downsample(decoded, bucketCount)],
        durationSeconds: decoded.duration,
        degraded: false,
      };
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') throw error;
      // A container the WebAudio decoder rejects is not a playback failure —
      // playback already runs through MediaSource. Fall back to a flat waveform.
      return flatPeaks(bucketCount, 0);
    } finally {
      // Release the decoded samples and the context immediately; only the small
      // peak array stays alive. `close()` is missing from some TS DOM libs.
      const closeable = context as (OfflineAudioContext & { close?: () => Promise<void> }) | null;
      await closeable?.close?.().catch(() => undefined);
    }
  }
}

export const clientSidePeaksProvider: PeaksProvider = new ClientSidePeaksProvider();

/**
 * Rejects when the consumer's own signal fires. Never settles otherwise, so
 * the shared download outlives any single aborted player.
 */
function abortOf(signal: AbortSignal): Promise<never> {
  return new Promise<never>((_, reject) => {
    signal.addEventListener('abort', () => reject(new DOMException('Peaks request was aborted', 'AbortError')), {
      once: true,
    });
  });
}

/** Test/reset seam for the module-level cache. */
export function clearPeaksCache(): void {
  cache.clear();
  inFlight.clear();
}
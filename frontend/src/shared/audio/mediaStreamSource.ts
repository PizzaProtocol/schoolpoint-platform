/**
 * Progressive media transport for the SchoolPoint audio player.
 *
 * WHY THIS EXISTS
 * ---------------
 * The Phase 2 endpoint (`GET /api/v1/assets/{assetUuid}/stream`) supports HTTP
 * Range, but a plain `<audio src="…">` cannot use it: backend authentication is
 * a stateless `Authorization: Bearer` header, and media elements cannot attach
 * request headers. The browser therefore issues an unauthenticated request and
 * receives 401 — the same limitation that forces the existing image/PDF previews
 * through a blob URL (`useAssetObjectUrl`).
 *
 * Downloading the whole asset into a blob before playing is explicitly not
 * acceptable for long lesson recordings, so playback is fed through
 * **Media Source Extensions**: `fetch` owns the request (headers, abort) and the
 * bytes are appended to a `SourceBuffer` while the response body is still
 * arriving. Playback starts as soon as the first segment is appended and the JS
 * heap never holds the whole file.
 *
 * The response is consumed WITHOUT a `Range` header on purpose: the backend
 * then answers `200` and streams the file incrementally. Explicit per-chunk
 * range requests would require reading `Content-Range`, which is not a
 * CORS-safelisted response header and is therefore invisible to cross-origin
 * deployments (the backend exposes no `Access-Control-Expose-Headers`). Range
 * support stays the backend's contract for any future seek-ahead client.
 */

import { ApiError } from '../api/errors/ApiError';
import { buildStreamHeaders, toStreamHttpError } from './streamAuth';
import type { AudioPlaybackFailure } from './types';

/** Last-resort MIME when neither the response nor the caller supplies one. */
const FALLBACK_MIME = 'audio/mpeg';

/** Only played audio older than this is evicted, to bound SourceBuffer RAM. */
const EVICT_AFTER_SECONDS = 10;
/** Keep this much already-played audio so small re-seeks stay instant. */
const EVICT_KEEP_BEHIND_SECONDS = 5;

export interface AudioMediaStreamOptions {
  /** Resolved stream URL (never carries credentials). */
  url: string;
  /** Stored MIME type of the asset, when the caller already knows it. */
  mimeType?: string;
  /** Fired once the media element exposes a finite duration. */
  onDuration?: (durationSeconds: number) => void;
  /** Fired once the first segment is buffered and playback can start. */
  onBuffered?: () => void;
  /** Fired for pipeline problems (quota eviction stays silent). */
  onFailure?: (failure: AudioPlaybackFailure) => void;
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

function isQuotaError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'QuotaExceededError';
}

/** Waits for a single event, resolving early when the abort signal fires. */
function onceEvent(target: EventTarget, type: string, signal: AbortSignal): Promise<void> {
  return new Promise<void>((resolve) => {
    const cleanup = (): void => {
      target.removeEventListener(type, handleEvent);
      signal.removeEventListener('abort', handleAbort);
    };
    const handleEvent = (): void => {
      cleanup();
      resolve();
    };
    const handleAbort = (): void => {
      cleanup();
      resolve();
    };

    if (signal.aborted) {
      resolve();
      return;
    }
    target.addEventListener(type, handleEvent, { once: true });
    signal.addEventListener('abort', handleAbort, { once: true });
  });
}

/** Strips parameters (`; codecs=…`) from a MIME string. */
function baseMime(value: string): string {
  const [type] = value.split(';');
  return (type ?? '').trim().toLowerCase();
}

/**
 * Picks the first candidate the browser can feed to a SourceBuffer. The
 * response `Content-Type` wins because it describes the stored bytes; the
 * caller-supplied type covers cross-origin deployments where that header is
 * not readable.
 */
function pickSupportedMime(candidates: Array<string | null | undefined>): string | null {
  const seen = new Set<string>();
  const isSupported = (value: string): boolean => {
    try {
      return MediaSource.isTypeSupported(value);
    } catch {
      // Some browsers throw instead of returning false — treat as unsupported.
      return false;
    }
  };

  for (const raw of candidates) {
    if (!raw) continue;
    const value = raw.trim();
    if (value === '' || seen.has(value)) continue;
    seen.add(value);
    if (isSupported(value)) return value;

    const base = baseMime(value);
    if (base !== '' && !seen.has(base)) {
      seen.add(base);
      if (isSupported(base)) return base;
    }
  }
  return null;
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Path of an absolute or root-relative URL — the form error handlers expect. */
function requestPath(url: string): string {
  try {
    return new URL(url, window.location.origin).pathname;
  } catch {
    return url;
  }
}

export class AudioMediaStream {
  /** The media element owned by this transport. wavesurfer drives this one. */
  readonly media: HTMLAudioElement;

  private mediaSource: MediaSource | null = null;
  private sourceBuffer: SourceBuffer | null = null;
  private objectUrl: string | null = null;
  private readonly fetchAbort = new AbortController();
  private readonly openGuard = new AbortController();
  /** Aborted on destroy; used to unblock any pending SourceBuffer wait. */
  private readonly lifecycle = new AbortController();
  private destroyed = false;
  private bufferedReported = false;
  private durationReported = false;
  private durationPinned = false;

  private readonly options: AudioMediaStreamOptions;

  private readonly onMediaError = (): void => {
    this.report('DECODE', 'media element reported an error');
  };

  constructor(options: AudioMediaStreamOptions) {
    this.options = options;
    this.media = document.createElement('audio');
    this.media.preload = 'auto';
    this.media.addEventListener('error', this.onMediaError);
  }

  /** Opens the MediaSource, starts the authenticated stream, buffers the first segment. */
  async start(): Promise<void> {
    if (this.destroyed) return;

    if (typeof MediaSource === 'undefined' || typeof MediaSource.isTypeSupported !== 'function') {
      throw new Error('MediaSource is not supported in this browser');
    }

    this.mediaSource = new MediaSource();
    this.mediaSource.addEventListener('error', this.onMediaError);
    this.objectUrl = URL.createObjectURL(this.mediaSource);
    this.media.src = this.objectUrl;

    await onceEvent(this.mediaSource, 'sourceopen', this.openGuard.signal);
    if (!this.openGuard.signal.aborted) this.openGuard.abort();
    if (this.destroyed) return;

    const headers = buildStreamHeaders();
    const response = await fetch(this.options.url, {
      headers,
      signal: this.fetchAbort.signal,
      credentials: 'omit',
      cache: 'no-store',
    });

    if (this.destroyed) {
      this.release();
      return;
    }
    if (!response.ok) {
      this.release();
      throw toStreamHttpError(requestPath(this.options.url), response.status, response.statusText);
    }

    const mime = pickSupportedMime([
      response.headers.get('content-type'),
      this.options.mimeType,
      FALLBACK_MIME,
    ]);
    if (!mime) {
      this.release();
      throw new Error('Unsupported audio container for MediaSource playback');
    }

    this.attachSourceBuffer(mime);
    this.reportDuration();

    // The copy runs in the background: `start()` only waits for the first
    // appended segment, so playback can start long before the file is complete.
    void this.pump(response);
  }

  /** Playback position in seconds, clamped to non-negative values. */
  get currentTime(): number {
    const value = this.media.currentTime;
    return Number.isFinite(value) && value > 0 ? value : 0;
  }

  /** Duration in seconds, or 0 while still unknown. */
  get duration(): number {
    const value = this.media.duration;
    return Number.isFinite(value) && value > 0 ? value : 0;
  }

  /** End of the buffered range covering the playhead, in seconds. */
  get bufferedEnd(): number {
    if (this.mediaSource?.readyState === 'closed') return this.duration;

    const position = this.currentTime;
    const buffered = this.media.buffered;
    for (let index = 0; index < buffered.length; index += 1) {
      if (buffered.start(index) <= position + 0.25 && buffered.end(index) > position) {
        return buffered.end(index);
      }
    }
    return position;
  }

  /** Aborts the request, detaches every listener and releases the object URL. */
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;

    this.openGuard.abort();
    this.fetchAbort.abort();
    this.lifecycle.abort();
    this.media.removeEventListener('error', this.onMediaError);
    this.release();
  }

  /** Detaches the MediaSource from the element and revokes the object URL. */
  private release(): void {
    const mediaSource = this.mediaSource;
    this.mediaSource = null;
    this.sourceBuffer = null;

    if (mediaSource) {
      mediaSource.removeEventListener('error', this.onMediaError);
      if (mediaSource.readyState === 'open') {
        try {
          mediaSource.endOfStream();
        } catch {
          // Already torn down — nothing to flush.
        }
      }
    }

    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
    this.media.pause();
    this.media.removeAttribute('src');
    // Detaches the element from the dead MediaSource so the browser stops
    // consuming buffered data.
    this.media.load();
  }

  private attachSourceBuffer(mime: string): void {
    const mediaSource = this.mediaSource;
    if (!mediaSource || this.destroyed) return;

    this.sourceBuffer = mediaSource.addSourceBuffer(mime);
    try {
      this.sourceBuffer.mode = 'segments';
    } catch {
      // Byte-stream containers with generated timestamps (notably MP3) reject
      // 'segments' mode with a TypeError. 'sequence' appends strictly in
      // arrival order, which is exactly how the linear pump below feeds data
      // (from byte 0, no out-of-order range appends), so it is always safe
      // here. Without this fallback every MP3 fails with an unclassified
      // transport error and the player reports playback failure at 0:00/0:00.
      this.sourceBuffer.mode = 'sequence';
    }
  }

  /** Reports a finite duration once and pins it on the MediaSource. */
  private reportDuration(): void {
    if (this.durationReported) return;

    const duration = this.duration;
    if (duration <= 0) return;
    this.durationReported = true;
    this.options.onDuration?.(duration);

    const mediaSource = this.mediaSource;
    if (this.durationPinned || !mediaSource || mediaSource.readyState !== 'open') return;
    // Only narrows an unbounded timeline; a browser that already knows the
    // duration must not have it frozen to a partial value.
    if (mediaSource.duration !== Infinity) return;

    this.durationPinned = true;
    try {
      mediaSource.duration = duration;
    } catch {
      // The browser already finalised the duration.
    }
  }

  private report(reason: AudioPlaybackFailure['reason'], detail: string): void {
    this.options.onFailure?.({ reason, detail });
  }

  /** Waits for the SourceBuffer to leave the `updating` state. */
  private waitForUpdateEnd(): Promise<void> {
    const sourceBuffer = this.sourceBuffer;
    if (!sourceBuffer || !sourceBuffer.updating) return Promise.resolve();
    return onceEvent(sourceBuffer, 'updateend', this.lifecycle.signal);
  }

  private canAppend(): boolean {
    const mediaSource = this.mediaSource;
    return Boolean(
      !this.destroyed
      && this.sourceBuffer
      && mediaSource
      && (mediaSource.readyState === 'open' || mediaSource.readyState === 'ended'),
    );
  }

  /** Drops long-passed audio so long recordings do not exhaust the buffer quota. */
  private async evictPlayedAudio(): Promise<void> {
    const sourceBuffer = this.sourceBuffer;
    if (!sourceBuffer || !this.canAppend()) return;

    const playedTo = this.currentTime;
    if (playedTo < EVICT_AFTER_SECONDS) return;
    if (this.bufferedEnd - playedTo <= EVICT_AFTER_SECONDS) return;

    try {
      sourceBuffer.remove(0, playedTo - EVICT_KEEP_BEHIND_SECONDS);
    } catch {
      return;
    }
    await this.waitForUpdateEnd();
  }

  private async append(chunk: BufferSource): Promise<void> {
    await this.waitForUpdateEnd();
    if (!this.canAppend() || !this.sourceBuffer) return;

    try {
      this.sourceBuffer.appendBuffer(chunk);
    } catch (error) {
      if (!isQuotaError(error) || this.destroyed) throw error;
      await this.evictPlayedAudio();
      this.sourceBuffer.appendBuffer(chunk);
    }

    if (!this.bufferedReported) {
      this.bufferedReported = true;
      this.options.onBuffered?.();
    }
    await this.waitForUpdateEnd();
  }

  /** Copies the response body into the SourceBuffer as it arrives. */
  private async pump(response: Response): Promise<void> {
    try {
      const body = response.body;
      if (!body) {
        // No streaming bodies (very old browsers): one blocking read, still
        // without ever putting audio bytes into React state.
        await this.append(await response.arrayBuffer());
        this.finish();
        return;
      }

      const reader = body.getReader();
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (this.destroyed) return;
          if (done) break;
          if (value) await this.append(value);
          this.reportDuration();
        }
      } finally {
        reader.releaseLock();
      }

      if (!this.destroyed) this.finish();
    } catch (error) {
      if (this.destroyed || isAbortError(error)) return;
      this.report(this.classify(error), describe(error));
    }
  }

  /** Signals the end of the stream to the media element. */
  private finish(): void {
    const mediaSource = this.mediaSource;
    if (!mediaSource || mediaSource.readyState !== 'open') return;

    try {
      mediaSource.endOfStream();
    } catch (error) {
      if (!isAbortError(error)) this.report('DECODE', describe(error));
    }
  }

  private classify(error: unknown): AudioPlaybackFailure['reason'] {
    if (error instanceof ApiError) {
      if (error.status === 401) return 'UNAUTHORIZED';
      if (error.status === 403) return 'FORBIDDEN';
      if (error.status === 404) return 'NOT_FOUND';
      if (error.status === 416) return 'RANGE_NOT_SATISFIABLE';
      if (error.status >= 500 || error.status === 0) return 'NETWORK';
    }
    if (isAbortError(error)) return 'ABORTED';
    if (error instanceof DOMException && error.name === 'NotSupportedError') {
      return 'UNSUPPORTED_FORMAT';
    }
    return 'DECODE';
  }
}
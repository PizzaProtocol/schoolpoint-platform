/**
 * wavesurfer.js adapter for the SchoolPoint audio player.
 *
 * It owns two independent concerns and keeps them independent:
 *
 * 1. **Transport** — {@link AudioMediaStream} streams the authenticated bytes
 *    into a `MediaSource`, so playback starts early and no whole-asset blob is
 *    ever created.
 * 2. **Presentation** — wavesurfer.js renders the waveform and draws the
 *    playhead. It is loaded lazily (dynamic `import()`) and instantiated only
 *    once BOTH peak data and a positive duration are available, because
 *    `Decoder.createBuffer` rejects a zero duration.
 *
 * Ordering is deliberate. `WaveSurfer` is constructed WITHOUT a `url` option,
 * with `peaks`/`duration`, and it receives the transport's `<audio>` element
 * through `media`. Its constructor then calls
 * `load(media.currentSrc, peaks, duration)`. `Player.setSrc` short-circuits when
 * the incoming URL already equals the element's current `src`, so the MediaSource
 * object URL survives; when peaks land before the transport starts, `prevSrc` is
 * empty and nothing is touched either. Passing an explicit `url` or a blob is
 * deliberately avoided — that path detaches the MediaSource.
 *
 * wavesurfer.js is used for rendering and for click/drag seeking only:
 * play/pause and keyboard seeking go straight to the media element, so a
 * renderer failure can never break playback.
 */

import type WaveSurfer from 'wavesurfer.js';

import { ApiError } from '../api/errors/ApiError';
import { clientSidePeaksProvider } from './clientSidePeaksProvider';
import { AudioMediaStream } from './mediaStreamSource';
import type { PeaksResult } from './peaksProvider';
import type {
  AudioFailureReason,
  AudioPlaybackAdapterOptions,
  AudioPlaybackHandle,
  AudioPlaybackSnapshot,
} from './types';
import { INITIAL_AUDIO_SNAPSHOT } from './types';

/** Waveform resolution: dense enough for any player width, small enough to cache. */
const WAVEFORM_BUCKETS = 2000;
/**
 * The playhead is animated by wavesurfer's canvas; the React snapshot only needs
 * ~10 Hz for the time label and the ARIA attributes.
 */
const SNAPSHOT_THROTTLE_MS = 100;

type WaveSurferConstructor = typeof import('wavesurfer.js').default;

function clampRatio(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function sameSnapshot(a: AudioPlaybackSnapshot, b: AudioPlaybackSnapshot): boolean {
  return (
    a.status === b.status
    && a.currentTime === b.currentTime
    && a.duration === b.duration
    && a.canPlay === b.canPlay
    && a.waveformLoading === b.waveformLoading
    && a.waveformReady === b.waveformReady
    && a.failure === b.failure
  );
}

/** Best-effort mapping of an unknown throwable onto a localized failure reason. */
function classify(error: unknown): AudioFailureReason {
  const detail = error instanceof Error ? error.message : String(error);

  // Typed HTTP failures come from the transport, which mirrors `ApiClient`.
  if (error instanceof ApiError) {
    if (error.status === 401) return 'UNAUTHORIZED';
    if (error.status === 403) return 'FORBIDDEN';
    if (error.status === 404) return 'NOT_FOUND';
    if (error.status === 416) return 'RANGE_NOT_SATISFIABLE';
    if (error.status >= 500 || error.status === 0) return 'NETWORK';
    return 'UNKNOWN';
  }
  if (error instanceof DOMException) {
    if (error.name === 'NotSupportedError' || error.name === 'InvalidStateError') {
      return 'UNSUPPORTED_FORMAT';
    }
    if (error.name === 'AbortError') return 'ABORTED';
  }
  if (detail.includes('Unsupported audio container')) return 'UNSUPPORTED_FORMAT';
  if (detail.includes('MediaSource is not supported')) return 'UNSUPPORTED_FORMAT';
  return 'UNKNOWN';
}

class WavesurferAudioPlayback implements AudioPlaybackHandle {
  private readonly listeners = new Set<() => void>();
  private readonly work = new AbortController();
  private readonly options: AudioPlaybackAdapterOptions;

  private snapshot: AudioPlaybackSnapshot = { ...INITIAL_AUDIO_SNAPSHOT, status: 'loading' };

  private stream: AudioMediaStream | null = null;
  private mediaElement: HTMLAudioElement | null = null;
  private wavesurfer: WaveSurfer | null = null;
  private wavesurferModule: WaveSurferConstructor | null = null;
  private peaksData: PeaksResult | null = null;

  private pendingTime: number | null = null;
  private timeTimer: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;

  constructor(options: AudioPlaybackAdapterOptions) {
    this.options = options;
  }

  getSnapshot(): AudioPlaybackSnapshot {
    return this.snapshot;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Starts streaming immediately; everything else happens in the background. */
  start(): void {
    void this.bootstrap();
  }

  play(): Promise<void> {
    if (this.destroyed) return Promise.resolve();

    const media = this.mediaElement;
    if (!media) {
      this.fail({ reason: 'DECODE', detail: 'playback transport is not ready' });
      return Promise.resolve();
    }

    return media.play().catch((error: unknown) => {
      // An AbortError just means a pause or seek won the race.
      if (error instanceof DOMException && error.name === 'AbortError') return;
      this.fail({ reason: classify(error), detail: describe(error) });
    });
  }

  pause(): void {
    if (this.destroyed) return;
    this.mediaElement?.pause();
    this.flushTime();
  }

  toggle(): void {
    const media = this.mediaElement;
    if (!media || this.destroyed) return;

    if (media.paused || media.ended) {
      void this.play();
    } else {
      this.pause();
    }
  }

  seekToRatio(ratio: number): void {
    this.seekToSeconds(this.resolveDuration() * clampRatio(ratio));
  }

  seekToSeconds(seconds: number): void {
    if (this.destroyed) return;

    const duration = this.resolveDuration();
    const target = duration > 0 ? Math.min(Math.max(seconds, 0), duration) : Math.max(seconds, 0);

    if (this.wavesurfer) {
      // Keeps the canvas playhead in sync while paused.
      this.wavesurfer.setTime(target);
    } else if (this.mediaElement) {
      try {
        this.mediaElement.currentTime = target;
      } catch {
        // Metadata not loaded yet; the position is applied on `canplay`.
      }
    }
    this.queueTime(target);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;

    this.work.abort();
    this.clearTimeTimer();
    this.pendingTime = null;
    this.detachMediaListeners();

    // Renderer first: it only detaches its own event bridge and must not observe
    // the `emptied` event produced by tearing down the MediaSource.
    this.wavesurfer?.destroy();
    this.wavesurfer = null;
    this.stream?.destroy();
    this.stream = null;
    this.listeners.clear();
  }

  // --- bootstrap ------------------------------------------------------------------

  private async bootstrap(): Promise<void> {
    if (this.destroyed) return;

    const stream = new AudioMediaStream({
      url: this.options.sourceUrl,
      mimeType: this.options.mimeType,
      onDuration: (duration) => {
        this.onDurationAvailable(duration);
      },
      onBuffered: () => {
        this.patch({ canPlay: true });
      },
      onFailure: (failure) => {
        this.fail(failure);
      },
    });
    this.stream = stream;
    this.attachMediaListeners(stream.media);
    this.patch({ waveformLoading: true });

    const knownDuration = this.options.knownDurationSeconds ?? 0;
    if (knownDuration > 0) this.patch({ duration: knownDuration, canPlay: true });

    const peaksProvider = this.options.peaksProvider ?? clientSidePeaksProvider;

    // Three independent tracks: streaming transport, lazy renderer module, peaks.
    const streamTask = stream
      .start()
      .catch((error: unknown) => {
        this.fail({ reason: classify(error), detail: describe(error) });
      });
    const moduleTask = import('wavesurfer.js')
      .then((module) => {
        this.wavesurferModule = module.default;
        this.maybeCreateRenderer();
      })
      .catch(() => {
        // The waveform is a display aid; playback keeps working without it.
        this.patch({ waveformLoading: false });
      });
    const peaksTask = this.loadPeaks(peaksProvider);

    await Promise.all([streamTask, moduleTask, peaksTask]);
    this.maybeCreateRenderer();
  }

  private async loadPeaks(
    peaksProvider: NonNullable<AudioPlaybackAdapterOptions['peaksProvider']>,
  ): Promise<void> {
    try {
      const result = await peaksProvider.fetchPeaks({
        url: this.options.sourceUrl,
        signal: this.work.signal,
        bucketCount: WAVEFORM_BUCKETS,
      });
      if (this.destroyed || this.work.signal.aborted) return;

      this.peaksData = result;
      if (result.durationSeconds > 0) this.onDurationAvailable(result.durationSeconds);
    } catch {
      // A missing waveform is not a playback failure; playback continues.
    } finally {
      if (!this.destroyed) this.patch({ waveformLoading: false });
      this.maybeCreateRenderer();
    }
  }

  /**
   * Creates the renderer once both hard prerequisites are met: a peak array and a
   * positive duration. Safe to call repeatedly.
   */
  private maybeCreateRenderer(): void {
    if (this.destroyed || this.wavesurfer || !this.wavesurferModule || !this.peaksData) return;
    const media = this.mediaElement;
    if (!media) return;

    const duration = this.resolveDuration();
    if (duration <= 0) return;

    try {
      const instance = new this.wavesurferModule({
        container: this.options.container,
        // The transport's element, already bound to the MediaSource.
        media,
        peaks: this.peaksData.peaks,
        duration,
        height: 'auto',
        waveColor: this.options.waveColor,
        progressColor: this.options.progressColor,
        cursorColor: this.options.cursorColor,
        // Clicking seeks, dragging seeks with a debounce (wavesurfer handles both).
        interact: true,
        dragToSeek: true,
      });
      this.wavesurfer = instance;
      this.bindRendererEvents(instance);

      const initialPosition = this.options.initialPositionSeconds ?? 0;
      if (initialPosition > 0) instance.setTime(Math.min(initialPosition, duration));

      this.patch({ waveformLoading: false, waveformReady: true });
    } catch {
      // Rendering is non-critical: keep playing audio without a waveform.
      this.patch({ waveformLoading: false, waveformReady: false });
    }
  }

  private bindRendererEvents(instance: WaveSurfer): void {
    instance.on('finish', () => {
      this.flushTime();
      this.patch({ status: 'ready', currentTime: this.resolveDuration() });
    });
    instance.on('error', () => {
      // Renderer/decode failures must never interrupt the transport.
      this.patch({ waveformReady: false });
    });
  }

  // --- media element bridge -------------------------------------------------------

  /** Single source of truth for the media event bridge. */
  private mediaListenerEntries(): Array<[string, EventListener]> {
    return [
      ['loadedmetadata', this.onDurationChange],
      ['durationchange', this.onDurationChange],
      ['canplay', this.onCanPlay],
      ['play', this.onPlay],
      ['playing', this.onPlaying],
      ['pause', this.onPause],
      ['waiting', this.onWaiting],
      ['timeupdate', this.onTimeUpdate],
      ['seeked', this.onSeeked],
      ['ended', this.onEnded],
    ];
  }

  private attachMediaListeners(media: HTMLAudioElement): void {
    this.mediaElement = media;
    for (const [type, handler] of this.mediaListenerEntries()) {
      media.addEventListener(type, handler);
    }
  }

  private detachMediaListeners(): void {
    const media = this.mediaElement;
    if (!media) return;
    for (const [type, handler] of this.mediaListenerEntries()) {
      media.removeEventListener(type, handler);
    }
    this.mediaElement = null;
  }

  private readonly onDurationChange = (): void => {
    const duration = this.stream?.duration ?? 0;
    if (duration > 0) this.onDurationAvailable(duration);
  };

  private readonly onCanPlay = (): void => {
    const patch: Partial<AudioPlaybackSnapshot> = { canPlay: true };
    if (this.snapshot.status === 'loading' && this.snapshot.duration > 0) patch.status = 'ready';
    this.patch(patch);
  };

  private readonly onPlay = (): void => {
    this.patch({ status: 'playing' });
  };

  private readonly onPlaying = (): void => {
    this.patch({ status: 'playing', canPlay: true });
  };

  private readonly onPause = (): void => {
    if (this.mediaElement?.ended) return;
    this.flushTime();
    this.patch({ status: 'paused' });
  };

  private readonly onWaiting = (): void => {
    if (this.snapshot.status === 'playing') this.patch({ status: 'buffering' });
  };

  private readonly onTimeUpdate = (): void => {
    this.queueTime(this.stream?.currentTime ?? 0);
  };

  private readonly onSeeked = (): void => {
    this.queueTime(this.stream?.currentTime ?? 0);
  };

  private readonly onEnded = (): void => {
    this.flushTime();
    this.patch({ status: 'ready', currentTime: this.resolveDuration() });
  };

  // --- state ----------------------------------------------------------------------

  private resolveDuration(): number {
    if (this.snapshot.duration > 0) return this.snapshot.duration;
    const streamDuration = this.stream?.duration ?? 0;
    if (streamDuration > 0) return streamDuration;
    return this.options.knownDurationSeconds ?? 0;
  }

  private onDurationAvailable(duration: number): void {
    if (!(duration > 0)) return;

    const patch: Partial<AudioPlaybackSnapshot> = { duration, canPlay: true };
    if (this.snapshot.status === 'loading') patch.status = 'ready';
    this.patch(patch);
    this.maybeCreateRenderer();
  }

  private fail(failure: { reason: AudioFailureReason; detail?: string }): void {
    if (this.destroyed || failure.reason === 'ABORTED') return;

    this.flushTime();
    this.patch({ status: 'error', failure, canPlay: false });
  }

  /** Coalesces rapid position updates into ~10 Hz snapshot emissions. */
  private queueTime(seconds: number): void {
    this.pendingTime = seconds;
    if (this.timeTimer !== null) return;

    this.emitTime();
    this.scheduleTimeFlush();
  }

  private scheduleTimeFlush(): void {
    this.timeTimer = setTimeout(this.tickTime, SNAPSHOT_THROTTLE_MS);
  }

  private readonly tickTime = (): void => {
    this.timeTimer = null;
    if (this.destroyed) return;

    this.emitTime();
    if (this.pendingTime !== null) this.scheduleTimeFlush();
  };

  private emitTime(): void {
    if (this.pendingTime === null) return;
    const currentTime = this.pendingTime;
    this.pendingTime = null;
    this.patch({ currentTime });
  }

  /** Emits any pending position right away (pause, seek, finish, teardown). */
  private flushTime(): void {
    this.clearTimeTimer();
    this.emitTime();
  }

  private clearTimeTimer(): void {
    if (this.timeTimer === null) return;
    clearTimeout(this.timeTimer);
    this.timeTimer = null;
  }

  private patch(partial: Partial<AudioPlaybackSnapshot>): void {
    const next: AudioPlaybackSnapshot = { ...this.snapshot, ...partial };
    if (sameSnapshot(next, this.snapshot)) return;

    this.snapshot = next;
    for (const listener of this.listeners) listener();
  }
}

function describe(error: unknown): string | undefined {
  return error instanceof Error ? error.message : undefined;
}

/**
 * Creates the playback facade synchronously and starts streaming in the
 * background, so the component can subscribe in the same tick it creates it.
 */
export function createAudioPlaybackHandle(options: AudioPlaybackAdapterOptions): AudioPlaybackHandle {
  const handle = new WavesurferAudioPlayback(options);
  handle.start();
  return handle;
}
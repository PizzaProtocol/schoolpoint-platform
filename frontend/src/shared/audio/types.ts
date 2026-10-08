/**
 * Contracts of the reusable SchoolPoint audio player.
 *
 * The player is a self-contained presentation component: it knows nothing about
 * lesson documents, lesson ASTs, exercise editors or any Zustand store. It
 * receives an asset reference through props and drives a playback controller
 * that the wavesurfer adapter owns. All playback state produced here is
 * ephemeral UI state — it never leaves the component.
 */

import type { PeaksProvider } from './peaksProvider';

/** Visual/behavioural state of the player surface. */
export type AudioPlaybackStatus =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'playing'
  | 'paused'
  | 'buffering'
  | 'error';

/**
 * Coarse failure classification. The UI maps it to a localized message; raw
 * exceptions are never rendered.
 */
export type AudioFailureReason =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'RANGE_NOT_SATISFIABLE'
  | 'NETWORK'
  | 'ABORTED'
  | 'UNSUPPORTED_FORMAT'
  | 'DECODE'
  | 'UNKNOWN';

export interface AudioPlaybackFailure {
  reason: AudioFailureReason;
  /** Short technical hint kept for diagnostics only. */
  detail?: string;
}

export interface AudioPlaybackSnapshot {
  status: AudioPlaybackStatus;
  /** Playback position in seconds. */
  currentTime: number;
  /** Duration in seconds; 0 while still unknown. */
  duration: number;
  /** The transport reported metadata — the play button may be used. */
  canPlay: boolean;
  /** Peak data is still being computed client-side (waveform not drawn yet). */
  waveformLoading: boolean;
  /** Peak data reached the renderer, or was definitively unavailable. */
  waveformReady: boolean;
  failure: AudioPlaybackFailure | null;
}

export const INITIAL_AUDIO_SNAPSHOT: AudioPlaybackSnapshot = {
  status: 'idle',
  currentTime: 0,
  duration: 0,
  canPlay: false,
  waveformLoading: false,
  waveformReady: false,
  failure: null,
};

/**
 * Playback facade consumed by `SchoolPointAudioPlayer`.
 *
 * Deliberately synchronous and side-effect free from the component's point of
 * view: the component only reads snapshots and calls intents. Everything that
 * touches the network, MediaSource or wavesurfer.js lives behind this boundary.
 */
export interface AudioPlaybackHandle {
  /** Last emitted snapshot. Must be referentially stable between changes. */
  getSnapshot(): AudioPlaybackSnapshot;
  subscribe(listener: () => void): () => void;
  play(): Promise<void>;
  pause(): void;
  toggle(): void;
  /** Seek by ratio in `[0..1]`. */
  seekToRatio(ratio: number): void;
  /** Seek to an absolute position in seconds. */
  seekToSeconds(seconds: number): void;
  /** Stop playback, release resources, and detach every listener. */
  destroy(): void;
}

export interface AudioPlaybackAdapterOptions {
  /** Element the waveform is rendered into. */
  container: HTMLElement;
  /** Fully-resolved, absolute or root-relative stream URL. Never carries a token. */
  sourceUrl: string;
  /**
   * Stored MIME type of the asset. Used for `MediaSource.addSourceBuffer`
   * when the response `Content-Type` is not readable by the browser
   * (cross-origin deployments without `Access-Control-Expose-Headers`).
   */
  mimeType?: string;
  /** Duration already known by the caller (lesson block metadata). */
  knownDurationSeconds?: number;
  /** Initial playback position in seconds. */
  initialPositionSeconds?: number;
  /** Unplayed waveform colour; supplied by the component from the MUI theme. */
  waveColor?: string;
  /** Played waveform colour. */
  progressColor?: string;
  /** Playhead colour. */
  cursorColor?: string;
  /**
   * Peak data source. Defaults to the client-side provider, which Phase 3 ships;
   * the indirection exists so server-side peaks can replace it later.
   */
  peaksProvider?: PeaksProvider;
}
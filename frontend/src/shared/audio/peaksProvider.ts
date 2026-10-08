/**
 * Waveform peak data source.
 *
 * Phase 3 ships only the client-side provider. The interface exists so a future
 * server-side peaks provider (pre-computed waveform data stored next to the
 * asset) can replace it without touching the player, the adapter or the UI: no
 * server-side peaks, no waveform storage and no transcoding exist today.
 */

export interface PeaksRequest {
  /** Resolved stream URL (never carries credentials). */
  url: string;
  /** Aborts the computation when the player unmounts or the asset changes. */
  signal: AbortSignal;
  /** Number of horizontal buckets the waveform is rendered from. */
  bucketCount: number;
}

export interface PeaksResult {
  /** One magnitude array per channel; the renderer mirrors a single array. */
  peaks: Array<Float32Array>;
  durationSeconds: number;
  /**
   * True when real peaks could not be produced (payload above the decode budget
   * or an unsupported container). The player then draws a flat waveform with the
   * real duration instead of an empty box.
   */
  degraded: boolean;
}

export interface PeaksProvider {
  readonly id: string;
  fetchPeaks(request: PeaksRequest): Promise<PeaksResult>;
}
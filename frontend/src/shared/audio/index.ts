/**
 * Public surface of the reusable SchoolPoint audio player.
 *
 * Consumers should import from here. The transport, the peaks provider
 * implementation and the wavesurfer adapter stay internal so a future
 * server-side peaks provider or a different renderer can be swapped without
 * touching call sites.
 */

export type {
  AudioFailureReason,
  AudioPlaybackAdapterOptions,
  AudioPlaybackFailure,
  AudioPlaybackHandle,
  AudioPlaybackSnapshot,
  AudioPlaybackStatus,
} from './types';
export { INITIAL_AUDIO_SNAPSHOT } from './types';

export type { PeaksProvider, PeaksRequest, PeaksResult } from './peaksProvider';

export { SchoolPointAudioPlayer } from './SchoolPointAudioPlayer';
export type { SchoolPointAudioPlayerProps } from './SchoolPointAudioPlayer';

export { StickyAudioHeader } from './StickyAudioHeader';
export type { StickyAudioHeaderProps } from './StickyAudioHeader';

export { createAudioPlaybackHandle } from './wavesurferAdapter';

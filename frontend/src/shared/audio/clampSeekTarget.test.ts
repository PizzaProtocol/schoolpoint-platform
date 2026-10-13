import { describe, expect, it } from 'vitest';

import { clampSeekTarget } from './wavesurferAdapter';

/**
 * Unit tests for the single seek-clamping point (`clampSeekTarget`).
 *
 * Every seek intent in the player (transport buttons, progress slider,
 * keyboard) flows through `AudioPlaybackHandle.seekToSeconds`, which applies
 * exactly this function — callers pass raw intents and never clamp
 * themselves. Component-level accumulation (no lost rapid presses) is
 * covered in `SchoolPointAudioPlayer.test.tsx` against a fake handle.
 */
describe('clampSeekTarget', () => {
  it('clamps backward seeks at zero', () => {
    expect(clampSeekTarget(-7, 9)).toBe(0);
    expect(clampSeekTarget(0, 9)).toBe(0);
  });

  it('clamps forward seeks at the duration', () => {
    expect(clampSeekTarget(13, 9)).toBe(9);
    expect(clampSeekTarget(9, 9)).toBe(9);
  });

  it('passes in-range targets through unchanged', () => {
    expect(clampSeekTarget(4.5, 9)).toBe(4.5);
  });

  it('floors at zero while the duration is still unknown', () => {
    expect(clampSeekTarget(-3, 0)).toBe(0);
    expect(clampSeekTarget(5, 0)).toBe(5);
  });

  it('handles recordings shorter than the seek step', () => {
    expect(clampSeekTarget(0.4 - 1, 0.4)).toBe(0);
    expect(clampSeekTarget(0.4 + 10, 0.4)).toBe(0.4);
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

import { INITIAL_AUDIO_SNAPSHOT } from './types';
import type { AudioPlaybackHandle, AudioPlaybackSnapshot } from './types';
import { SchoolPointAudioPlayer } from './SchoolPointAudioPlayer';

/**
 * UX wiring tests for the shared audio player (playback controls, seek,
 * volume/mute, title, error, lifecycle).
 *
 * The transport (MSE/SourceBuffer) and wavesurfer.js are deliberately NOT
 * exercised here — they are covered by `mediaStreamSource.test.ts`,
 * `clientSidePeaksProvider.test.ts` and the real-Chromium probe. These tests
 * drive the component against a controllable fake `AudioPlaybackHandle`
 * behind the (unchanged) `createAudioPlaybackHandle` boundary and assert
 * that every control issues the right intent and reflects the real snapshot
 * (never a local shadow model).
 */

interface FakePlayback {
  handle: AudioPlaybackHandle;
  calls: Array<{ method: string; arg?: unknown }>;
  emit: (partial: Partial<AudioPlaybackSnapshot>) => void;
  options: () => unknown;
}

const created: FakePlayback[] = [];
let initialSnapshots: Array<Partial<AudioPlaybackSnapshot>> = [];

function makeFake(initial: Partial<AudioPlaybackSnapshot>): FakePlayback {
  let snapshot: AudioPlaybackSnapshot = { ...INITIAL_AUDIO_SNAPSHOT, ...initial };
  const listeners = new Set<() => void>();
  const calls: FakePlayback['calls'] = [];
  const notify = (): void => {
    for (const listener of listeners) listener();
  };
  const handle: AudioPlaybackHandle = {
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    play: () => {
      calls.push({ method: 'play' });
      return Promise.resolve();
    },
    pause: () => {
      calls.push({ method: 'pause' });
    },
    toggle: () => {
      calls.push({ method: 'toggle' });
    },
    seekToRatio: (ratio: number) => {
      calls.push({ method: 'seekToRatio', arg: ratio });
    },
    seekToSeconds: (seconds: number) => {
      calls.push({ method: 'seekToSeconds', arg: seconds });
      snapshot = { ...snapshot, currentTime: seconds };
      notify();
    },
    setVolume: (volume: number) => {
      calls.push({ method: 'setVolume', arg: volume });
      snapshot = { ...snapshot, volume: Math.min(1, Math.max(0, volume)) };
      notify();
    },
    setMuted: (muted: boolean) => {
      calls.push({ method: 'setMuted', arg: muted });
      snapshot = { ...snapshot, muted };
      notify();
    },
    setRate: (rate: number) => {
      calls.push({ method: 'setRate', arg: rate });
      snapshot = { ...snapshot, rate };
      notify();
    },
    setWaveformContainer: (container: HTMLElement | null) => {
      calls.push({ method: 'setWaveformContainer', arg: container });
    },
    destroy: () => {
      calls.push({ method: 'destroy' });
    },
  };
  return {
    handle,
    calls,
    emit: (partial: Partial<AudioPlaybackSnapshot>) => {
      snapshot = { ...snapshot, ...partial };
      notify();
    },
    options: () => undefined,
  };
}

vi.mock('./wavesurferAdapter', () => ({
  createAudioPlaybackHandle: (options: unknown) => {
    const initial = initialSnapshots.shift() ?? {};
    const fake = makeFake(initial);
    const proxy = new Proxy(fake, {
      get(target, prop, receiver) {
        if (prop === 'options') return () => options;
        return Reflect.get(target, prop, receiver);
      },
    });
    created.push(proxy);
    return fake.handle;
  },
}));

const READY: Partial<AudioPlaybackSnapshot> = {
  status: 'ready',
  canPlay: true,
  duration: 9,
  currentTime: 3,
  volume: 1,
  muted: false,
  waveformLoading: false,
  waveformReady: true,
};

beforeEach(() => {
  cleanup();
  created.length = 0;
  initialSnapshots = [];
  // Density persists per localStorage: isolate every test in regular mode.
  localStorage.clear();
});

function renderPlayer(props?: { assetUuid?: string; title?: string }): void {
  initialSnapshots.push({ ...READY });
  render(<SchoolPointAudioPlayer assetUuid={props?.assetUuid ?? 'uuid-1'} title={props?.title} />);
}

describe('SchoolPointAudioPlayer', () => {
  it('renders the title as a caption separated from the controls', () => {
    renderPlayer({ title: 'In the Elevator.mp3' });
    expect(screen.getByText('In the Elevator.mp3')).toBeInTheDocument();
    // Split edge times flanking the timeline prove the transport snapshot.
    expect(screen.getByText('0:03')).toBeInTheDocument();
    expect(screen.getByText('0:09')).toBeInTheDocument();
  });

  it('shows 0:00 duration while the transport has not reported one', () => {
    initialSnapshots.push({ status: 'loading', canPlay: false, duration: 0 });
    render(<SchoolPointAudioPlayer assetUuid="uuid-1" />);
    expect(screen.getAllByText('0:00')).toHaveLength(2);
  });

  it('play button issues toggle and reflects the real playing state', () => {
    renderPlayer();
    const fake = created[0]!;
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(fake.calls).toContainEqual({ method: 'toggle' });
    act(() => {
      fake.emit({ status: 'playing' });
    });
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
  });

  it('updates the time label from snapshot emissions, not local state', () => {
    renderPlayer();
    const fake = created[0]!;
    act(() => {
      fake.emit({ status: 'playing', currentTime: 4 });
    });
    expect(screen.getByText('0:04')).toBeInTheDocument();
    expect(screen.getByText('0:09')).toBeInTheDocument();
  });

  it('rewind buttons seek exactly ±10 seconds', () => {
    renderPlayer();
    const fake = created[0]!;
    fireEvent.click(screen.getByRole('button', { name: 'Back 10 seconds' }));
    fireEvent.click(screen.getByRole('button', { name: 'Forward 10 seconds' }));
    const seeks = fake.calls.filter((call) => call.method === 'seekToSeconds').map((call) => call.arg);
    // The buttons read the LIVE snapshot: back from 3 → -7, then forward
    // from the updated -7 → 3 (the real adapter clamps both into [0, duration]).
    expect(seeks).toEqual([-7, 3]);
  });

  it('fine-step buttons seek exactly ±1 second', () => {
    renderPlayer();
    const fake = created[0]!;
    fireEvent.click(screen.getByRole('button', { name: 'Back 1 second' }));
    fireEvent.click(screen.getByRole('button', { name: 'Forward 1 second' }));
    const seeks = fake.calls.filter((call) => call.method === 'seekToSeconds').map((call) => call.arg);
    // Live snapshot again: back from 3 → 2, then forward from 2 → 3.
    expect(seeks).toEqual([2, 3]);
  });

  it('accumulates five rapid +1 s presses without losing a step', () => {
    renderPlayer();
    const fake = created[0]!;
    const forward = screen.getByRole('button', { name: 'Forward 1 second' });
    for (let index = 0; index < 5; index += 1) fireEvent.click(forward);
    const seeks = fake.calls.filter((call) => call.method === 'seekToSeconds').map((call) => call.arg);
    // From 3 s: 4, 5, 6, 7, 8 — every press reads the live adapter
    // snapshot, never a stale render closure.
    expect(seeks).toEqual([4, 5, 6, 7, 8]);
    expect(screen.getByText('0:08')).toBeInTheDocument();
  });

  it('accumulates rapid +10 s presses as raw intents (the adapter clamps)', () => {
    renderPlayer();
    const fake = created[0]!;
    const forward = screen.getByRole('button', { name: 'Forward 10 seconds' });
    fireEvent.click(forward);
    fireEvent.click(forward);
    fireEvent.click(forward);
    const seeks = fake.calls.filter((call) => call.method === 'seekToSeconds').map((call) => call.arg);
    // From 3 s: 13, 23, 33 — no press lost; `clampSeekTarget` in the
    // adapter maps these into [0, duration] (covered in
    // `clampSeekTarget.test.ts`).
    expect(seeks).toEqual([13, 23, 33]);
  });

  it('keeps playing across a seek (no pause, no rate reset)', () => {
    renderPlayer();
    const fake = created[0]!;
    act(() => {
      fake.emit({ status: 'playing', rate: 1.5 });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Forward 1 second' }));
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Playback speed' })).toHaveTextContent('1.5×');
    expect(fake.calls.filter((call) => call.method === 'pause')).toEqual([]);
  });

  it('disables play and seek while the transport is not ready', () => {
    initialSnapshots.push({ status: 'loading', canPlay: false, duration: 0 });
    render(<SchoolPointAudioPlayer assetUuid="uuid-1" />);
    expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Back 10 seconds' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Forward 10 seconds' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Back 1 second' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Forward 1 second' })).toBeDisabled();
  });

  it('disables seek when the duration is still unknown', () => {
    initialSnapshots.push({ status: 'loading', canPlay: true, duration: 0 });
    render(<SchoolPointAudioPlayer assetUuid="uuid-1" />);
    // Play is allowed (buffered) but a ±10 s jump has no defined target.
    expect(screen.getByRole('button', { name: 'Play' })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: 'Back 10 seconds' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Forward 10 seconds' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Back 1 second' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Forward 1 second' })).toBeDisabled();
  });

  it('volume slider drives setVolume and unmutes', () => {
    initialSnapshots.push({ ...READY, muted: true, volume: 0.8 });
    render(<SchoolPointAudioPlayer assetUuid="uuid-1" />);
    const fake = created[0]!;
    const slider = screen.getByRole('slider', { name: 'Volume' });
    const input = slider.querySelector('input[type="range"]') ?? slider;
    fireEvent.change(input, { target: { value: '50' } });
    expect(fake.calls).toContainEqual({ method: 'setVolume', arg: 0.5 });
    expect(fake.calls).toContainEqual({ method: 'setMuted', arg: false });
  });

  it('mute toggles setMuted and unmute restores the previous volume', () => {
    initialSnapshots.push({ ...READY, volume: 0.6, muted: false });
    render(<SchoolPointAudioPlayer assetUuid="uuid-1" />);
    const fake = created[0]!;
    fireEvent.click(screen.getByRole('button', { name: 'Mute' }));
    expect(fake.calls).toContainEqual({ method: 'setMuted', arg: true });
    act(() => {
      fake.emit({ muted: true });
    });
    // Slider sits at 0 while muted: unmute must bring the volume back.
    act(() => {
      fake.emit({ volume: 0 });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Unmute' }));
    expect(fake.calls).toContainEqual({ method: 'setMuted', arg: false });
    expect(fake.calls).toContainEqual({ method: 'setVolume', arg: 0.6 });
  });

  it('keeps volume independent between two players', () => {
    initialSnapshots.push({ ...READY }, { ...READY });
    render(
      <>
        <SchoolPointAudioPlayer assetUuid="uuid-a" />
        <SchoolPointAudioPlayer assetUuid="uuid-b" />
      </>,
    );
    expect(created).toHaveLength(2);
    const [first, second] = created as [FakePlayback, FakePlayback];
    const sliders = screen.getAllByRole('slider', { name: 'Volume' });
    const input = sliders[0]!.querySelector('input[type="range"]') ?? sliders[0]!;
    fireEvent.change(input, { target: { value: '30' } });
    expect(first.calls).toContainEqual({ method: 'setVolume', arg: 0.3 });
    expect(second.calls.filter((call) => call.method === 'setVolume')).toEqual([]);
  });

  it('destroys the handle on unmount (no leaked listeners/transports)', () => {
    renderPlayer();
    const fake = created[0]!;
    cleanup();
    expect(fake.calls).toContainEqual({ method: 'destroy' });
  });

  it('replaces the player (destroy + new source) when the asset changes', () => {
    initialSnapshots.push({ ...READY });
    const { rerender } = render(<SchoolPointAudioPlayer assetUuid="uuid-old" />);
    const first = created[0]!;
    initialSnapshots.push({ ...READY });
    rerender(<SchoolPointAudioPlayer assetUuid="uuid-new" />);
    expect(first.calls).toContainEqual({ method: 'destroy' });
    expect(created).toHaveLength(2);
    const secondOptions = created[1]!.options() as { sourceUrl: string };
    expect(secondOptions.sourceUrl).toContain('uuid-new');
  });

  it('renders playback failures as localized text, never raw errors', () => {
    initialSnapshots.push({ status: 'error', canPlay: false, failure: { reason: 'UNKNOWN' } });
    render(<SchoolPointAudioPlayer assetUuid="uuid-1" />);
    expect(screen.getByRole('alert')).toHaveTextContent('Audio playback failed.');
  });

  it('works with the Exercise consumer contract (assetUuid only)', () => {
    initialSnapshots.push({ ...READY });
    render(<SchoolPointAudioPlayer assetUuid="exercise-storage-key" />);
    expect(screen.getByText('0:03')).toBeInTheDocument();
    expect(screen.getByText('0:09')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play' })).not.toBeDisabled();
  });

  it('shows the live playback rate in the speed chip', () => {
    renderPlayer();
    expect(screen.getByRole('button', { name: 'Playback speed' })).toHaveTextContent('1.0×');
  });

  it('applies the selected speed through the handle and reflects it', () => {
    renderPlayer();
    const fake = created[0]!;
    fireEvent.click(screen.getByRole('button', { name: 'Playback speed' }));
    fireEvent.click(screen.getByRole('menuitem', { name: '1.5×' }));
    expect(fake.calls).toContainEqual({ method: 'setRate', arg: 1.5 });
    expect(screen.getByRole('button', { name: 'Playback speed' })).toHaveTextContent('1.5×');
  });

  it('lists every offered rate in the speed menu', () => {
    renderPlayer();
    fireEvent.click(screen.getByRole('button', { name: 'Playback speed' }));
    for (const rate of ['0.5×', '0.75×', '1.0×', '1.25×', '1.5×', '2.0×']) {
      expect(screen.getByRole('menuitem', { name: rate })).toBeInTheDocument();
    }
  });

  it('disables the speed selector in disabled mode', () => {
    initialSnapshots.push({ ...READY });
    render(<SchoolPointAudioPlayer assetUuid="uuid-1" disabled />);
    expect(screen.getByRole('button', { name: 'Playback speed' })).toBeDisabled();
  });

  it('renders the waveform canvas by default (no linear bar anywhere)', () => {
    renderPlayer({ title: 'In the Elevator.mp3' });
    // The only position slider is the waveform itself (same accessible
    // label, waveform testid) — every surface shares the wave visualization.
    const sliders = screen.getAllByRole('slider', { name: 'Audio position' });
    expect(sliders).toHaveLength(1);
    expect(sliders[0]).toHaveAttribute('data-testid', 'audio-waveform');
  });

  it('pointer seeking on the wave is owned by the renderer (no component-level seek)', () => {
    renderPlayer();
    const fake = created[0]!;
    const slider = screen.getByRole('slider', { name: 'Audio position' });
    vi.spyOn(slider, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      width: 200,
      height: 56,
      top: 0,
      left: 0,
      bottom: 56,
      right: 200,
      toJSON: () => ({}),
    });
    // A pointer press on the wave box issues no direct transport intent from
    // the component: click/drag seeking lives inside the wavesurfer.js
    // renderer (`interact`/`dragToSeek` in a real browser).
    fireEvent.pointerDown(slider, { clientX: 100, pointerId: 1, button: 0 });
    expect(fake.calls.filter((call) => call.method === 'seekToSeconds')).toEqual([]);
  });

  it('seeks with the keyboard and toggles with Space', () => {
    renderPlayer();
    const fake = created[0]!;
    const slider = screen.getByRole('slider', { name: 'Audio position' });
    // ArrowRight from 3 s → +5 s; Shift+ArrowLeft then reads the LIVE
    // snapshot (8 s) → −30 s (the fake records the raw intent, the real
    // adapter clamps it into [0, duration]).
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    fireEvent.keyDown(slider, { key: 'ArrowLeft', shiftKey: true });
    fireEvent.keyDown(slider, { key: ' ' });
    const seeks = fake.calls.filter((call) => call.method === 'seekToSeconds').map((call) => call.arg);
    expect(seeks).toEqual([8, -22]);
    expect(fake.calls).toContainEqual({ method: 'toggle' });
  });

  it('exposes the live position through the slider value', () => {
    renderPlayer();
    const fake = created[0]!;
    const slider = screen.getByRole('slider', { name: 'Audio position' });
    expect(slider).toHaveAttribute('aria-valuenow', '3');
    expect(slider).toHaveAttribute('aria-valuetext', '0:03 / 0:09');
    act(() => {
      fake.emit({ status: 'playing', currentTime: 4 });
    });
    expect(slider).toHaveAttribute('aria-valuenow', '4');
    expect(slider).toHaveAttribute('aria-valuetext', '0:04 / 0:09');
  });

  it('marks the progress slider unavailable while duration is unknown', () => {
    initialSnapshots.push({ status: 'loading', canPlay: true, duration: 0 });
    render(<SchoolPointAudioPlayer assetUuid="uuid-1" />);
    expect(screen.getByRole('slider', { name: 'Audio position' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('renders the owner actions slot in the top row without touching playback', () => {
    initialSnapshots.push({ ...READY });
    render(
      <SchoolPointAudioPlayer
        assetUuid="uuid-1"
        actions={
          <button type="button" aria-label="owner-action">
            owner
          </button>
        }
      />,
    );
    const fake = created[0]!;
    // The slot is present and interactive; creating it issued no playback
    // intents (`setWaveformContainer` is a view-only renderer rebinding, not
    // a transport intent).
    fireEvent.click(screen.getByRole('button', { name: 'owner-action' }));
    expect(fake.calls.filter((call) => call.method !== 'destroy' && call.method !== 'setWaveformContainer')).toEqual([]);
    expect(screen.getByRole('slider', { name: 'Audio position' })).toBeInTheDocument();
  });

  it('starts in regular mode and toggles to compact and back by accessible name', () => {
    renderPlayer({ title: 'Dense.mp3' });
    expect(screen.getByRole('button', { name: 'Compact view' })).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'Compact view' }));
    const back = screen.getByRole('button', { name: 'Regular view' });
    expect(back).toHaveAttribute('aria-pressed', 'true');
    // Title, transport and settings survive the layout swap.
    expect(screen.getByText('Dense.mp3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Playback speed' })).toBeInTheDocument();
    fireEvent.click(back);
    expect(screen.getByRole('button', { name: 'Compact view' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('keeps one transport across density toggles (no remount, no state loss)', () => {
    renderPlayer();
    const fake = created[0]!;
    act(() => {
      fake.emit({ status: 'playing', currentTime: 5, rate: 1.5, volume: 0.4 });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Compact view' }));
    // Same handle: nothing destroyed or recreated, playback untouched.
    expect(created).toHaveLength(1);
    expect(fake.calls.filter((call) => call.method === 'destroy')).toEqual([]);
    expect(fake.calls.filter((call) => call.method === 'pause')).toEqual([]);
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
    expect(screen.getByText('0:05')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Playback speed' })).toHaveTextContent('1.5×');
    // Seeking still works in compact mode through the same handle.
    fireEvent.click(screen.getByRole('button', { name: 'Forward 1 second' }));
    expect(fake.calls).toContainEqual({ method: 'seekToSeconds', arg: 6 });
  });

  it('renders every primary control and the owner slot in compact mode', () => {
    initialSnapshots.push({ ...READY });
    render(
      <SchoolPointAudioPlayer
        assetUuid="uuid-1"
        title="Dense.mp3"
        actions={
          <button type="button" aria-label="owner-action">
            owner
          </button>
        }
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Compact view' }));
    for (const name of ['Back 10 seconds', 'Back 1 second', 'Play', 'Forward 1 second', 'Forward 10 seconds']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: 'Playback speed' })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: 'Volume' })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: 'Audio position' })).toBeInTheDocument();
    // Compact single row: thin linear bar only, never the wave canvas.
    expect(screen.queryByTestId('audio-waveform')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'owner-action' })).toBeInTheDocument();
    expect(screen.getByText('Dense.mp3')).toBeInTheDocument();
  });

  it('persists the density choice across mounts (best-effort localStorage)', () => {
    renderPlayer();
    fireEvent.click(screen.getByRole('button', { name: 'Compact view' }));
    cleanup();
    renderPlayer();
    // Remounted in compact mode without touching the stored document.
    expect(screen.getByRole('button', { name: 'Regular view' })).toBeInTheDocument();
  });
});

describe('SchoolPointAudioPlayer — detached presentation (movable canvas audio: thin linear bar, no waveform)', () => {
  function renderDetached(): void {
    initialSnapshots.push({ ...READY });
    render(<SchoolPointAudioPlayer assetUuid="uuid-1" title="In the Elevator.mp3" waveform />);
  }

  it('default panel renders the wave canvas with the renderer enabled', () => {
    renderPlayer({ title: 'In the Elevator.mp3' });
    expect(screen.getByTestId('audio-waveform')).toBeInTheDocument();
    const options = created[0]!.options() as { renderWaveform?: boolean; container?: unknown };
    expect(options.renderWaveform).toBe(true);
    expect(options.container).toBeInstanceOf(HTMLElement);
  });

  it('compact density shows the thin bar (no wave), regular restores it — one transport', () => {
    renderPlayer({ title: 'Dense.mp3' });
    const fake = created[0]!;
    act(() => {
      fake.emit({ status: 'playing', currentTime: 5 });
    });
    expect(screen.getByTestId('audio-waveform')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Compact view' }));
    // Same handle (no destroy/recreate, playback untouched) but the compact
    // single row keeps the thin linear bar — the wave canvas is gone.
    expect(created).toHaveLength(1);
    expect(fake.calls.filter((call) => call.method === 'destroy')).toEqual([]);
    expect(screen.queryByTestId('audio-waveform')).not.toBeInTheDocument();
    const sliders = screen.getAllByRole('slider', { name: 'Audio position' });
    expect(sliders).toHaveLength(1);
    expect(sliders[0]).not.toHaveAttribute('data-testid', 'audio-waveform');
    // The renderer detached from the unmounted container (transport continues,
    // the linear bar reads the same snapshot).
    expect(fake.calls).toContainEqual({ method: 'setWaveformContainer', arg: null });
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Regular view' }));
    expect(created).toHaveLength(1);
    // Back in the regular layout the wave canvas is re-created from the
    // loaded peaks against the newly mounted container.
    expect(screen.getByTestId('audio-waveform')).toBeInTheDocument();
    expect(fake.calls).toContainEqual({
      method: 'setWaveformContainer',
      arg: expect.any(HTMLElement),
    });
  });

  it('stays usable while peaks decode (fallback track, transport intact)', () => {
    initialSnapshots.push({ ...READY, waveformLoading: true, waveformReady: false });
    render(<SchoolPointAudioPlayer assetUuid="uuid-1" title="Loading.mp3" />);
    const fake = created[0]!;
    // Position is still exposed and keyboard seeking still works from the
    // snapshot while the canvas is behind the neutral track.
    const slider = screen.getByTestId('audio-waveform');
    expect(slider).toHaveAttribute('aria-valuetext', '0:03 / 0:09');
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(fake.calls).toContainEqual({ method: 'seekToSeconds', arg: 8 });
    expect(screen.getByRole('button', { name: 'Play' })).not.toBeDisabled();
  });

  it('renders the thin linear bar instead of the wave canvas, with transport intact', () => {
    renderDetached();
    // No waveform columns in detached mode — the only position slider is
    // the thin linear bar (same accessible label, no waveform testid).
    expect(screen.queryByTestId('audio-waveform')).not.toBeInTheDocument();
    const sliders = screen.getAllByRole('slider', { name: 'Audio position' });
    expect(sliders).toHaveLength(1);
    expect(sliders[0]).not.toHaveAttribute('data-testid', 'audio-waveform');
    expect(screen.getByText('In the Elevator.mp3')).toBeInTheDocument();
    for (const name of ['Back 10 seconds', 'Back 1 second', 'Play', 'Forward 1 second', 'Forward 10 seconds']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: 'Playback speed' })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: 'Volume' })).toBeInTheDocument();
  });

  it('creates the handle with the renderer disabled and no mount container', () => {
    renderDetached();
    const options = created[0]!.options() as {
      renderWaveform?: boolean;
      container?: unknown;
    };
    // Detached mode draws its own thin bar: no peaks fetch/decode and no
    // wavesurfer.js import — transport, seek and snapshot unchanged.
    expect(options.renderWaveform).toBe(false);
    expect(options.container).toBeUndefined();
  });

  it('seeks by ratio on linear bar pointer press', () => {
    renderDetached();
    const fake = created[0]!;
    const slider = screen.getByRole('slider', { name: 'Audio position' });
    vi.spyOn(slider, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      width: 200,
      height: 20,
      top: 0,
      left: 0,
      bottom: 20,
      right: 200,
      toJSON: () => ({}),
    });
    // Press at the middle of a 9 s recording → 4.5 s through the transport.
    fireEvent.pointerDown(slider, { clientX: 100, pointerId: 1, button: 0 });
    expect(fake.calls).toContainEqual({ method: 'seekToSeconds', arg: 4.5 });
  });

  it('shows a tenths tooltip on linear bar hover and hides it on leave', () => {
    renderDetached();
    const slider = screen.getByRole('slider', { name: 'Audio position' });
    vi.spyOn(slider, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      width: 200,
      height: 20,
      top: 0,
      left: 0,
      bottom: 20,
      right: 200,
      toJSON: () => ({}),
    });
    fireEvent.pointerMove(slider, { clientX: 60 });
    // 9 s × 0.3 = 2.7 s.
    expect(screen.getByText('0:02.7')).toBeInTheDocument();
    fireEvent.pointerLeave(slider);
    expect(screen.queryByText('0:02.7')).not.toBeInTheDocument();
  });

  it('hides the normal-mode density toggle in detached mode', () => {
    renderDetached();
    expect(screen.queryByRole('button', { name: 'Compact view' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Regular view' })).not.toBeInTheDocument();
  });

  it('detached card is width-capped (compact footprint)', () => {
    renderDetached();
    const card = screen.getByRole('slider', { name: 'Audio position' }).closest('[data-waveform="true"]') as HTMLElement | null;
    expect(card).not.toBeNull();
    expect(getComputedStyle(card!).maxWidth).toBe('400px');
  });

  it('default panel fills its container (pinned contract, no cap)', () => {
    renderPlayer();
    const card = screen.getByRole('slider', { name: 'Audio position' }).closest('[data-waveform]') as HTMLElement | null;
    expect(card).not.toBeNull();
    expect(card!.getAttribute('data-waveform')).toBe('false');
    expect(getComputedStyle(card!).maxWidth).not.toBe('400px');
  });

  it('renders the owner actions slot on the control row', () => {
    initialSnapshots.push({ ...READY });
    render(
      <SchoolPointAudioPlayer
        assetUuid="uuid-1"
        waveform
        actions={
          <button type="button" aria-label="owner-action">
            owner
          </button>
        }
      />,
    );
    expect(screen.getByRole('button', { name: 'owner-action' })).toBeInTheDocument();
  });

  it('exposes live position through the linear slider value', () => {
    renderDetached();
    const fake = created[0]!;
    const slider = screen.getByRole('slider', { name: 'Audio position' });
    expect(slider).toHaveAttribute('aria-valuenow', '3');
    expect(slider).toHaveAttribute('aria-valuetext', '0:03 / 0:09');
    act(() => {
      fake.emit({ status: 'playing', currentTime: 4 });
    });
    expect(slider).toHaveAttribute('aria-valuenow', '4');
    expect(slider).toHaveAttribute('aria-valuetext', '0:04 / 0:09');
  });

  it('seeks with the keyboard and toggles with Space on the linear bar', () => {
    renderDetached();
    const fake = created[0]!;
    const slider = screen.getByRole('slider', { name: 'Audio position' });
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    fireEvent.keyDown(slider, { key: ' ' });
    const seeks = fake.calls.filter((call) => call.method === 'seekToSeconds').map((call) => call.arg);
    // ArrowRight from 3 s → +5 s raw intent (the real adapter clamps).
    expect(seeks).toEqual([8]);
    expect(fake.calls).toContainEqual({ method: 'toggle' });
  });
});

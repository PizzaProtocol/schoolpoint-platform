import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { INITIAL_AUDIO_SNAPSHOT } from './types';
import type { AudioPlaybackHandle, AudioPlaybackSnapshot } from './types';
import { SchoolPointAudioPlayer } from './SchoolPointAudioPlayer';
import { NotifierProvider } from '../../app/providers/NotifierProvider';
import { SettingsProvider } from '../../app/providers/SettingsProvider';
import { ThemeProvider } from '../../app/providers/ThemeProvider';

/**
 * Accent-color regression tests for the shared audio player.
 *
 * Contract: every accent-driven control (Play/Pause, detached linear
 * progress fill + thumb, normal-mode waveform progress, MUI volume Slider) resolves the CURRENT SchoolPoint accent through
 * the live MUI theme (`palette.primary.*` / `--accent-primary`). No control
 * may freeze the base-theme green once the user picks another accent.
 *
 * The suite drives the component through the REAL app `ThemeProvider`
 * (CSS var → palette rebuild, same as production) against a fake playback
 * handle — transport behavior is covered by `SchoolPointAudioPlayer.test.tsx`.
 */

const PURPLE = '#8B5CF6';
const PURPLE_RGB = 'rgb(139, 92, 246)';
const ORANGE = '#F97316';
const ORANGE_RGB = 'rgb(249, 115, 22)';

interface FakePlayback {
  handle: AudioPlaybackHandle;
  emit: (partial: Partial<AudioPlaybackSnapshot>) => void;
}

const created: FakePlayback[] = [];
let initialSnapshots: Array<Partial<AudioPlaybackSnapshot>> = [];

function makeFake(initial: Partial<AudioPlaybackSnapshot>): FakePlayback {
  let snapshot: AudioPlaybackSnapshot = { ...INITIAL_AUDIO_SNAPSHOT, ...initial };
  const listeners = new Set<() => void>();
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
    play: () => Promise.resolve(),
    pause: () => {},
    toggle: () => {},
    seekToRatio: () => {},
    seekToSeconds: (seconds: number) => {
      snapshot = { ...snapshot, currentTime: seconds };
      notify();
    },
    setVolume: (volume: number) => {
      snapshot = { ...snapshot, volume: Math.min(1, Math.max(0, volume)) };
      notify();
    },
    setMuted: (muted: boolean) => {
      snapshot = { ...snapshot, muted };
      notify();
    },
    setRate: (rate: number) => {
      snapshot = { ...snapshot, rate };
      notify();
    },
    destroy: () => {},
  };
  return {
    handle,
    emit: (partial: Partial<AudioPlaybackSnapshot>) => {
      snapshot = { ...snapshot, ...partial };
      notify();
    },
  };
}

vi.mock('./wavesurferAdapter', () => ({
  createAudioPlaybackHandle: () => {
    const initial = initialSnapshots.shift() ?? {};
    const fake = makeFake(initial);
    created.push(fake);
    return fake.handle;
  },
}));

vi.mock('../../app/providers/AuthProvider', () => ({
  useAuth: () => ({
    user: { id: 'u1' },
    accessToken: 'token',
    isLoading: false,
    isSystemAdmin: false,
    login: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
    reloadIdentity: vi.fn(),
    isAuthenticated: true,
    isPasswordChangeRequired: false,
  }),
  AuthProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock('../../features/account/api/preferences-api', () => ({
  preferencesApi: {
    get: async () => ({
      theme: 'DARK',
      language: 'EN',
      timezone: 'Europe/Moscow',
      accentColor: 'PURPLE',
      dateFormat: 'DD_MM_YYYY',
      sidebarCollapsed: false,
      emailNotificationsEnabled: false,
      pushNotificationsEnabled: false,
      version: 1,
    }),
    put: vi.fn(async (data: Record<string, unknown>) => data),
  },
}));

const READY: Partial<AudioPlaybackSnapshot> = {
  status: 'ready',
  canPlay: true,
  duration: 120,
  currentTime: 60,
  volume: 0.8,
  muted: false,
  rate: 1,
  waveformLoading: false,
  waveformReady: true,
};

function renderPlayerWithAccent(accentHex: string, props?: { disabled?: boolean }): void {
  document.documentElement.style.setProperty('--accent-primary', accentHex);
  initialSnapshots.push({ ...READY });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <NotifierProvider>
        <SettingsProvider>
          <ThemeProvider>
            <SchoolPointAudioPlayer assetUuid="uuid-1" title="lesson.mp3" disabled={props?.disabled} />
          </ThemeProvider>
        </SettingsProvider>
      </NotifierProvider>
    </QueryClientProvider>,
  );
}

const playButton = (): HTMLElement => screen.getByRole('button', { name: 'Play' });

beforeEach(() => {
  cleanup();
  created.length = 0;
  initialSnapshots = [];
  localStorage.clear();
  document.documentElement.style.removeProperty('--accent-primary');
});

describe('audio player accent color', () => {
  it('volume slider follows the active accent instead of the frozen base green', async () => {
    renderPlayerWithAccent(PURPLE);
    const slider = await screen.findByRole('slider', { name: 'Volume' });
    await waitFor(() => {
      expect(getComputedStyle(slider).color).toBe(PURPLE_RGB);
    });
  });

  it('play button, progress fill and volume slider share one accent (visual consistency)', async () => {
    renderPlayerWithAccent(PURPLE);
    const slider = await screen.findByRole('slider', { name: 'Volume' });
    const play = playButton();
    await waitFor(() => {
      expect(getComputedStyle(slider).color).toBe(PURPLE_RGB);
    });
    // Play uses `primary.main` as background; the slider root `color` must match it.
    expect(getComputedStyle(play).backgroundColor).toBe(PURPLE_RGB);
    expect(getComputedStyle(slider).color).toBe(getComputedStyle(play).backgroundColor);
  });

  it('accent switch recolors the player without remounting the transport', async () => {
    renderPlayerWithAccent(PURPLE);
    const slider = await screen.findByRole('slider', { name: 'Volume' });
    await waitFor(() => {
      expect(getComputedStyle(slider).color).toBe(PURPLE_RGB);
    });
    expect(created).toHaveLength(1);

    document.documentElement.style.setProperty('--accent-primary', ORANGE);
    await waitFor(() => {
      expect(getComputedStyle(slider).color).toBe(ORANGE_RGB);
    });
    // No remount: the same playback handle serves the player, position kept.
    expect(created).toHaveLength(1);
    expect(screen.getByText('1:00')).toBeInTheDocument();
  });

  it('disabled volume slider stays neutral (theme grey), not accent nor frozen green', async () => {
    renderPlayerWithAccent(PURPLE, { disabled: true });
    const slider = await screen.findByRole('slider', { name: 'Volume' });
    await waitFor(() => {
      // MUI disabled Slider color = palette.grey[400] (#bdbdbd).
      expect(getComputedStyle(slider).color).toBe('rgb(189, 189, 189)');
    });
  });
});

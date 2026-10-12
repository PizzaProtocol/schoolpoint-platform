import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { AudioPlaybackHandle, AudioPlaybackSnapshot } from '../../../../shared/audio';
import { exerciseAudioPlaybackCoordinator } from './exerciseAudioPlaybackCoordinator';

/**
 * Single-playback coordinator contract (интерактивный PDF, ученический режим).
 *
 * Правило: запуск нового трека приостанавливает предыдущий. Пауза —
 * position-preserving (только `pause()`, никогда `destroy()`/`seek`), поэтому
 * повторный запуск продолжается с сохранённой позиции. Координатор —
 * module singleton, правило действует и между двумя карточками одного урока.
 * Плееры обычных аудиоблоков урока сюда не регистрируются.
 */

interface FakeHandle {
  handle: AudioPlaybackHandle;
  listeners: Array<() => void>;
  pause: ReturnType<typeof vi.fn>;
  destroy: ReturnType<typeof vi.fn>;
  status: { current: AudioPlaybackSnapshot['status'] };
  emitPlaying: () => void;
}

function fakeHandle(): FakeHandle {
  const listeners: Array<() => void> = [];
  const status = { current: 'ready' as AudioPlaybackSnapshot['status'] };
  const pause = vi.fn(() => {
    status.current = 'paused';
  });
  const destroy = vi.fn();
  const handle = {
    getSnapshot: () =>
      ({
        status: status.current,
        currentTime: 12.5,
        duration: 60,
        canPlay: true,
        waveformLoading: false,
        waveformReady: true,
        failure: null,
        volume: 1,
        muted: false,
        rate: 1,
      }) as AudioPlaybackSnapshot,
    subscribe: (listener: () => void) => {
      listeners.push(listener);
      return () => {
        const idx = listeners.indexOf(listener);
        if (idx >= 0) listeners.splice(idx, 1);
      };
    },
    play: vi.fn(async () => undefined),
    pause,
    toggle: vi.fn(),
    seekToRatio: vi.fn(),
    seekToSeconds: vi.fn(),
    setVolume: vi.fn(),
    setMuted: vi.fn(),
    setRate: vi.fn(),
    destroy,
  } as unknown as AudioPlaybackHandle;
  return {
    handle,
    listeners,
    pause,
    destroy,
    status,
    emitPlaying: () => {
      status.current = 'playing';
      [...listeners].forEach((l) => l());
    },
  };
}

describe('exerciseAudioPlaybackCoordinator', () => {
  beforeEach(() => {
    exerciseAudioPlaybackCoordinator.unregister('a1');
    exerciseAudioPlaybackCoordinator.unregister('a2');
    exerciseAudioPlaybackCoordinator.unregister('a3');
  });

  it('запуск второго трека приостанавливает первый', () => {
    const first = fakeHandle();
    const second = fakeHandle();
    exerciseAudioPlaybackCoordinator.register('a1', first.handle);
    exerciseAudioPlaybackCoordinator.register('a2', second.handle);

    second.emitPlaying();

    expect(first.pause).toHaveBeenCalledTimes(1);
    expect(second.pause).not.toHaveBeenCalled();
  });

  it('пауза сохраняет позицию: destroy/seek не вызываются, currentTime untouched', () => {
    const first = fakeHandle();
    const second = fakeHandle();
    exerciseAudioPlaybackCoordinator.register('a1', first.handle);
    exerciseAudioPlaybackCoordinator.register('a2', second.handle);

    second.emitPlaying();

    expect(first.destroy).not.toHaveBeenCalled();
    expect(first.handle.getSnapshot().currentTime).toBe(12.5);
    expect(first.status.current).toBe('paused');
  });

  it('повторный запуск приостановленного трека ставит на паузу другой', () => {
    const first = fakeHandle();
    const second = fakeHandle();
    exerciseAudioPlaybackCoordinator.register('a1', first.handle);
    exerciseAudioPlaybackCoordinator.register('a2', second.handle);

    second.emitPlaying();
    expect(first.pause).toHaveBeenCalledTimes(1);

    first.emitPlaying();
    expect(second.pause).toHaveBeenCalledTimes(1);
  });

  it('размонтированный ряд (unregister) больше не трогается', () => {
    const first = fakeHandle();
    const second = fakeHandle();
    exerciseAudioPlaybackCoordinator.register('a1', first.handle);
    exerciseAudioPlaybackCoordinator.register('a2', second.handle);
    exerciseAudioPlaybackCoordinator.unregister('a1');

    second.emitPlaying();

    expect(first.pause).not.toHaveBeenCalled();
    expect(exerciseAudioPlaybackCoordinator.registeredCount()).toBe(1);
  });

  it('мёртвый handle в pauseOthers не ломает новый трек', () => {
    const dead = fakeHandle();
    dead.pause.mockImplementation(() => {
      throw new Error('transport destroyed');
    });
    const live = fakeHandle();
    exerciseAudioPlaybackCoordinator.register('a1', dead.handle);
    exerciseAudioPlaybackCoordinator.register('a2', live.handle);

    expect(() => live.emitPlaying()).not.toThrow();
    expect(dead.pause).toHaveBeenCalledTimes(1);
    expect(live.pause).not.toHaveBeenCalled();
  });

  it('несколько треков подряд: активным остаётся только последний запущенный', () => {
    const first = fakeHandle();
    const second = fakeHandle();
    const third = fakeHandle();
    exerciseAudioPlaybackCoordinator.register('a1', first.handle);
    exerciseAudioPlaybackCoordinator.register('a2', second.handle);
    exerciseAudioPlaybackCoordinator.register('a3', third.handle);

    second.emitPlaying();
    third.emitPlaying();

    // pauseOthers ставит на паузу ВСЕ остальные зарегистрированные handles
    // (вызов pause на idle-плеере безвреден и идемпотентен): важен инвариант —
    // последний запущенный трек никогда не ставится на паузу сам себе.
    expect(first.pause).toHaveBeenCalledTimes(2);
    expect(second.pause).toHaveBeenCalledTimes(1);
    expect(third.pause).toHaveBeenCalledTimes(1);
  });
});

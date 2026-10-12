import type { AudioPlaybackHandle } from '../../../../shared/audio';

/**
 * Single-playback coordinator for Exercise audio panels.
 *
 * Rule: starting a new track pauses the previously active one. Pause is
 * position-preserving (plain media-element pause), so resuming continues
 * from the saved position and the paused track keeps its state.
 *
 * Module singleton shared by every mounted Exercise audio panel, so the rule
 * also holds when two interactive-PDF cards of the same lesson are visible
 * at once. Lesson AUDIO blocks and pinned players never register here, so
 * their behavior is untouched.
 *
 * The coordinator only calls `pause()` on foreign handles and never
 * `destroy()` — handle ownership stays with `SchoolPointAudioPlayer`.
 */
class ExerciseAudioPlaybackCoordinator {
  private readonly handles = new Map<string, AudioPlaybackHandle>();
  private readonly unsubscribes = new Map<string, () => void>();

  register(audioId: string, handle: AudioPlaybackHandle): void {
    this.unregister(audioId);
    this.handles.set(audioId, handle);
    const unsubscribe = handle.subscribe(() => {
      let snapshotStatus: string | undefined;
      try {
        snapshotStatus = handle.getSnapshot().status;
      } catch {
        return;
      }
      if (snapshotStatus === 'playing') {
        this.pauseOthers(audioId);
      }
    });
    this.unsubscribes.set(audioId, unsubscribe);
  }

  unregister(audioId: string): void {
    try {
      this.unsubscribes.get(audioId)?.();
    } catch {
      // Listener teardown must never break unmount.
    }
    this.unsubscribes.delete(audioId);
    this.handles.delete(audioId);
  }

  pauseOthers(exceptAudioId: string): void {
    for (const [audioId, handle] of this.handles) {
      if (audioId === exceptAudioId) continue;
      try {
        handle.pause();
      } catch {
        // A dead handle must not break the newly started track.
      }
    }
  }

  /** Test seam: number of currently registered tracks. */
  registeredCount(): number {
    return this.handles.size;
  }
}

export const exerciseAudioPlaybackCoordinator = new ExerciseAudioPlaybackCoordinator();

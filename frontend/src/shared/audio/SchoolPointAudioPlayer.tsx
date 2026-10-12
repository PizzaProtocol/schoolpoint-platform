/**
 * Reusable audio player for SchoolPoint.
 *
 * Self-contained presentation component: it receives an asset reference and knows
 * nothing about lessons, lesson ASTs, exercises or any Zustand store. All state it
 * produces is ephemeral UI state and is discarded on unmount.
 *
 * Playback is driven through {@link createAudioPlaybackHandle}, which streams the
 * authenticated bytes through MediaSource and renders the waveform with a lazily
 * imported wavesurfer.js. See `wavesurferAdapter.ts` for why a plain
 * `<audio src>` cannot be used against the private stream endpoint.
 *
 * Accessibility:
 * - the waveform is a real `slider` (Arrow keys seek by 5s, Shift+Arrow by 30s,
 *   Home/End jump to the boundaries, Space/Enter toggles playback);
 * - the play button is a labelled `IconButton` and is disabled until the
 *   transport can actually play;
 * - status and error text is exposed through live regions;
 * - failures are rendered as localized text, never as raw exceptions.
 */

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { KeyboardEvent } from 'react';
import { Box, IconButton, Stack, Tooltip, Typography, alpha, useTheme } from '@mui/material';

import { useTranslation } from '../i18n/useTranslation';
import { Pause, Play } from '../ui/icons';
import { resolveStreamUrl } from './streamAuth';
import type { AudioFailureReason, AudioPlaybackHandle } from './types';
import { INITIAL_AUDIO_SNAPSHOT } from './types';
import { createAudioPlaybackHandle } from './wavesurferAdapter';

/** Definite height the waveform canvas fills (`height: 'auto'`). */
const WAVEFORM_HEIGHT = 48;
const SEEK_STEP_SECONDS = 5;
const SEEK_STEP_LARGE_SECONDS = 30;

const noop = (): void => undefined;
const noSubscribe = (): (() => void) => noop;
const getServerSnapshot = () => INITIAL_AUDIO_SNAPSHOT;

export interface SchoolPointAudioPlayerProps {
  /** UUID of the stored AUDIO asset to play. */
  assetUuid: string;
  /** Optional caption rendered above the controls. */
  title?: string;
  /**
   * Stored MIME type. Needed when the browser cannot read the response
   * `Content-Type` (cross-origin deployments).
   */
  mimeType?: string;
  /** Duration already known by the caller; used before metadata arrives. */
  durationSeconds?: number;
  /** Initial playback position in seconds. */
  initialPositionSeconds?: number;
  /** Disables every control and removes the waveform from the tab order. */
  disabled?: boolean;
  className?: string;
  /**
   * Playback-handle bridge for single-playback coordinators (e.g. the
   * Exercise audio panel pausing the previously playing track). Called with
   * the created handle once the transport exists and with `null` on teardown.
   * Optional - omitted renders nothing different and changes no behavior.
   * The handle stays owned by the player; the coordinator must only call
   * `pause()` (position-preserving) and must never call `destroy()`.
   */
  onPlaybackHandleChange?: (handle: AudioPlaybackHandle | null) => void;
}

function formatTime(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const rest = safe % 60;

  const paddedSeconds = String(rest).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${paddedSeconds}`;
  }
  return `${minutes}:${paddedSeconds}`;
}

export function SchoolPointAudioPlayer({
  assetUuid,
  title,
  mimeType,
  durationSeconds,
  initialPositionSeconds,
  disabled = false,
  className,
  onPlaybackHandleChange,
}: SchoolPointAudioPlayerProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const waveformRef = useRef<HTMLDivElement | null>(null);
  const [handle, setHandle] = useState<AudioPlaybackHandle | null>(null);

  // Read when the handle is created, but kept out of the effect dependencies so a
  // changing prop never tears down a running player.
  const hintsRef = useRef({ durationSeconds, initialPositionSeconds });
  useEffect(() => {
    hintsRef.current = { durationSeconds, initialPositionSeconds };
  }, [durationSeconds, initialPositionSeconds]);

  // Latest bridge callback, kept out of the creation effect dependencies so a
  // changing callback never tears down a running player (same pattern as hintsRef).
  const handleBridgeRef = useRef(onPlaybackHandleChange);
  useEffect(() => {
    handleBridgeRef.current = onPlaybackHandleChange;
  }, [onPlaybackHandleChange]);

  const sourceUrl = useMemo(() => resolveStreamUrl(assetUuid), [assetUuid]);
  const colors = useMemo(
    () => ({
      waveColor: alpha(theme.palette.text.secondary, 0.4),
      progressColor: theme.palette.primary.main,
      cursorColor: theme.palette.text.primary,
    }),
    [theme],
  );

  useEffect(() => {
    const container = waveformRef.current;
    if (!container) return;

    const created = createAudioPlaybackHandle({
      container,
      sourceUrl,
      mimeType,
      knownDurationSeconds: hintsRef.current.durationSeconds,
      initialPositionSeconds: hintsRef.current.initialPositionSeconds,
      ...colors,
    });
    setHandle(created);
    handleBridgeRef.current?.(created);

    return () => {
      // Terminal for wavesurfer and the transport: aborts the request, revokes the
      // MediaSource object URL and detaches every listener. Idempotent, so React
      // Strict Mode's double invocation is safe.
      handleBridgeRef.current?.(null);
      created.destroy();
      setHandle(null);
    };
  }, [sourceUrl, mimeType, colors]);

  const subscribe = useCallback(
    (onStoreChange: () => void) => (handle ? handle.subscribe(onStoreChange) : noSubscribe()),
    [handle],
  );
  const getSnapshot = useCallback(
    () => (handle ? handle.getSnapshot() : INITIAL_AUDIO_SNAPSHOT),
    [handle],
  );
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const isPlaying = snapshot.status === 'playing' || snapshot.status === 'buffering';
  const isInteractive = !disabled && snapshot.canPlay;

  const onWaveformKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (disabled || !handle || !snapshot.canPlay) return;

    const step = event.shiftKey ? SEEK_STEP_LARGE_SECONDS : SEEK_STEP_SECONDS;
    switch (event.key) {
      case 'ArrowLeft':
        handle.seekToSeconds(snapshot.currentTime - step);
        break;
      case 'ArrowRight':
        handle.seekToSeconds(snapshot.currentTime + step);
        break;
      case 'Home':
        handle.seekToSeconds(0);
        break;
      case 'End':
        handle.seekToSeconds(snapshot.duration);
        break;
      case ' ':
      case 'Enter':
        handle.toggle();
        break;
      default:
        return;
    }
    event.preventDefault();
  };

  const statusText = resolveStatusText(t, snapshot.status, snapshot.waveformLoading, snapshot.waveformReady);
  const failureText = snapshot.failure ? resolveFailureText(t, snapshot.failure.reason) : null;

  return (
    <Box className={className}>
      <Stack direction="row" spacing={1.5} alignItems="center">
        <Tooltip title={isPlaying ? t('audioPlayer.pause') : t('audioPlayer.play')}>
          {/* The span keeps the tooltip usable while the button is disabled. */}
          <span>
            <IconButton
              onClick={() => handle?.toggle()}
              disabled={!isInteractive}
              aria-label={isPlaying ? t('audioPlayer.pause') : t('audioPlayer.play')}
              color="primary"
              size="medium"
            >
              {isPlaying ? <Pause /> : <Play />}
            </IconButton>
          </span>
        </Tooltip>

        <Box
          ref={waveformRef}
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-label={t('audioPlayer.waveformLabel')}
          aria-valuemin={0}
          aria-valuemax={Math.max(0, Math.round(snapshot.duration))}
          aria-valuenow={Math.min(Math.round(snapshot.currentTime), Math.max(0, Math.round(snapshot.duration)))}
          aria-valuetext={`${formatTime(snapshot.currentTime)} / ${formatTime(snapshot.duration)}`}
          aria-disabled={disabled}
          onKeyDown={onWaveformKeyDown}
          sx={{
            flex: 1,
            minWidth: 0,
            height: WAVEFORM_HEIGHT,
            cursor: disabled ? 'default' : 'pointer',
            borderRadius: 1,
            '&:focus-visible': {
              outline: `2px solid ${theme.palette.primary.main}`,
              outlineOffset: 2,
            },
          }}
        />

        <Typography
          variant="body2"
          sx={{ color: 'text.secondary', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}
        >
          {formatTime(snapshot.currentTime)} / {formatTime(snapshot.duration)}
        </Typography>
      </Stack>

      {title && (
        <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', mt: 0.5 }}>
          {title}
        </Typography>
      )}

      {failureText && (
        <Typography role="alert" variant="caption" sx={{ display: 'block', color: 'error.main', mt: 0.5 }}>
          {failureText}
        </Typography>
      )}

      {!failureText && statusText && (
        <Typography role="status" variant="caption" sx={{ display: 'block', color: 'text.secondary', mt: 0.5 }}>
          {statusText}
        </Typography>
      )}
    </Box>
  );
}

type Translate = (key: string) => string;

function resolveStatusText(
  t: Translate,
  status: string,
  waveformLoading: boolean,
  waveformReady: boolean,
): string {
  if (status === 'error') return '';
  if (status === 'loading') return t('audioPlayer.loading');
  if (status === 'buffering') return t('audioPlayer.buffering');
  if (waveformLoading) return t('audioPlayer.preparingWaveform');
  if (!waveformReady) return t('audioPlayer.waveformUnavailable');
  return '';
}

function resolveFailureText(t: Translate, reason: AudioFailureReason): string {
  switch (reason) {
    case 'UNAUTHORIZED':
      return t('audioPlayer.errors.unauthorized');
    case 'FORBIDDEN':
      return t('audioPlayer.errors.forbidden');
    case 'NOT_FOUND':
      return t('audioPlayer.errors.notFound');
    case 'RANGE_NOT_SATISFIABLE':
      return t('audioPlayer.errors.range');
    case 'NETWORK':
      return t('audioPlayer.errors.network');
    case 'UNSUPPORTED_FORMAT':
      return t('audioPlayer.errors.unsupportedFormat');
    case 'DECODE':
      return t('audioPlayer.errors.decode');
    case 'ABORTED':
      return t('audioPlayer.errors.aborted');
    default:
      return t('audioPlayer.errors.unknown');
  }
}
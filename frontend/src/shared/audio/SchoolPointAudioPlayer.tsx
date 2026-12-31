/**
 * Reusable audio player for SchoolPoint.
 *
 * Self-contained presentation component: it receives an asset reference and knows
 * nothing about lessons, lesson ASTs, exercises or any Zustand store. All state it
 * produces is ephemeral UI state and is discarded on unmount.
 *
 * Playback is driven through {@link createAudioPlaybackHandle}, which streams the
 * authenticated bytes through MediaSource. See `wavesurferAdapter.ts` for why a plain
 * `<audio src>` cannot be used against the private stream endpoint.
 *
 * Controls (all intents go to the playback handle; the UI never keeps a
 * parallel playback model) — two presentations of one panel, selected
 * strictly by the explicit `waveform` mode prop (never by CSS or container
 * width), sharing one transport/handle — never two engines:
 * - normal mode (`waveform` omitted/false: pinned band, preview, Exercise):
 *   two densities of the panel — regular two-row with the real wavesurfer.js
 *   waveform between the edge times, and compact single-row with the thin
 *   linear bar (same bar as detached mode);
 * - detached mode (`waveform` true, movable canvas audio): a compact two-row
 *   card capped at `DETACHED_CARD_MAX_WIDTH` — row 1: badge, title, edge
 *   times and a thin linear progress bar; row 2: rate, rewind/play
 *   transport, volume and the owner `actions` slot. No waveform columns,
 *   no amplitude visualization here.
 * Times, transport, rate and volume stay snapshot-driven in both.
 * A trailing density toggle (`List`/`Rows2`, next to `actions`) switches
 * branches without touching the handle: playback, position, rate, volume
 * and mute survive; the choice persists best-effort in localStorage
 * (`sp.audio-player.density.v1`) — view-only, never block data or API;
 * the waveform card has no density toggle (a linear-panel concept).
 *
 * Progress visualization (strictly one per mode/density, same handle either way):
 * - normal regular: owned by wavesurfer.js inside `WaveformBar` (peaks +
 *   playhead + click/drag seek via `interact`/`dragToSeek`); the adapter runs
 *   with `renderWaveform: true`, so peaks are fetched and the wavesurfer
 *   module is lazily imported through the SAME transport/handle (no second
 *   engine). While peaks decode (`!waveformReady`) a neutral track sits
 *   behind the canvas — transport, times and keyboard stay usable from the
 *   snapshot, so a slow or failed decode never blocks playback. Toggling to
 *   the compact density unmounts the canvas (renderer detaches, transport
 *   continues) and toggling back re-creates it from the loaded peaks.
 * - normal compact and detached mode: owned by the component (`LinearSeekBar`: thin track,
 *   fill, round thumb), not by wavesurfer.js: the adapter runs with
 *   `renderWaveform: false`, so no peaks are fetched or decoded and the
 *   wavesurfer module is never imported. Position flows from the existing
 *   snapshot (`currentTime` at ~10 Hz); seeking goes through the same
 *   `seekToSeconds` transport API (click/drag + keyboard), so streaming,
 *   MSE auth, clamping and telemetry are untouched.
 * Keyboard seeking keeps the slider semantics in both.
 *
 * Accessibility:
 * - the progress bar is a real `slider` (Arrow keys seek by 5s, Shift+Arrow by 30s,
 *   Home/End jump to the boundaries, Space/Enter toggles playback);
 * - every control is a labelled button/slider and stays disabled until the
 *   transport can actually serve it;
 * - status and error text is exposed through live regions;
 * - failures are rendered as localized text, never as raw exceptions.
 *
 * Presentation (visual direction only — no behavioral contract):
 * - one compact panel: `background.paper` surface, thin `divider` border,
 *   button-radius (12) from the design tokens so the silhouette is a
 *   rounded rectangle, never a capsule; the two rows are plain flex rows
 *   separated by a tight gap — not nested cards — and shrink (title
 *   ellipsis, flexible slider widths) on narrow audio nodes instead of
 *   overlapping;
 * - every color comes from the active MUI theme (`palette`) or the shared
 *   design `tokens` — never a hardcoded reference hue — so the player
 *   follows the light/dark SchoolPoint themes automatically.
 */

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { KeyboardEvent, ReactElement, ReactNode, RefObject } from 'react';
import { Box, Button, CircularProgress, IconButton, Menu, MenuItem, Slider, Stack, TextField, Tooltip, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';

import { tokens } from '../design-system/tokens';
import { useTranslation } from '../i18n/useTranslation';
import { ChevronDown, ChevronLeft, ChevronRight, List, Music, Pause, Play, RotateCcw, RotateCw, Rows2, Volume2, VolumeX } from '../ui/icons';
import { resolveStreamUrl } from './streamAuth';
import type { AudioFailureReason, AudioPlaybackHandle } from './types';
import { INITIAL_AUDIO_SNAPSHOT } from './types';
import { createAudioPlaybackHandle } from './wavesurferAdapter';

const SEEK_STEP_SECONDS = 5;
const SEEK_STEP_LARGE_SECONDS = 30;
/** Rewind buttons step (product contract for the ±10 s controls). */
const REWIND_STEP_SECONDS = 10;
/** Fine-step buttons (product contract for the ±1 s controls). */
const FINE_STEP_SECONDS = 1;
/** Playback rates offered by the speed selector (no backend involvement). */
const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;
/**
 * Visual cap of the detached waveform card (flow px, presentation-only).
 * Fits the second-row controls on one line (~320 content + padding), stays
 * far under a typical pane yet above the canvas node minimum — the node
 * geometry itself (derived full-pane width / manual-resize overlay) is
 * untouched: wider nodes keep a transparent grab surround, narrower ones
 * shrink the card (title ellipsis, row-2 wrap). Linear surfaces ignore it.
 */
const DETACHED_CARD_MAX_WIDTH = 400;

/**
 * Presentation density of the player panel. View-only: it changes nothing
 * about the asset, the transport or the document — only which rows the
 * panel draws. Deliberately NOT part of the block data or any backend
 * contract (see the task scope: no API/persistence change for a view mode).
 */
export type AudioDensity = 'regular' | 'compact';

const DENSITY_STORAGE_KEY = 'sp.audio-player.density.v1';

/**
 * Initial density, read once per mount from a best-effort localStorage key
 * (same pattern as the canvas layout overlay). A stored `compact` survives
 * reloads; anything missing/unreadable falls back to `regular` — an
 * explicit default, not an accident of the implementation.
 */
function readDensity(): AudioDensity {
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem(DENSITY_STORAGE_KEY) === 'compact') {
      return 'compact';
    }
  } catch {
    // Blocked storage (private mode, SSR): regular layout.
  }
  return 'regular';
}

const noop = (): void => undefined;
const noSubscribe = (): (() => void) => noop;
const getServerSnapshot = () => INITIAL_AUDIO_SNAPSHOT;

export interface SchoolPointAudioPlayerProps {
  /** UUID of the stored AUDIO asset to play. */
  assetUuid: string;
  /** Optional caption rendered next to the audio badge. */
  title?: string;
  /**
   * Rename affordance: when provided, the caption becomes inline-editable
   * (double-click → draft, Enter/blur commits, Escape cancels) and every
   * commit flows through this callback. The owner persists it (the player
   * keeps no title state past the draft). When omitted the caption is
   * static text — viewer, read-only and Exercise contexts.
   */
  onRename?: (title: string) => void;
  /**
   * Owner-supplied trailing controls for the top row (e.g. the editor's
   * overflow menu). Rendered shrink-proof after the duration; `undefined`
   * renders nothing and changes no layout. Ownership, state and handlers
   * stay with the caller — the player never interprets the node.
   */
  actions?: ReactNode;
  /**
   * Stored MIME type. Needed when the browser cannot read the response
   * `Content-Type` (cross-origin deployments).
   */
  mimeType?: string;
  /** Duration already known by the caller; used before metadata arrives. */
  durationSeconds?: number;
  /** Initial playback position in seconds. */
  initialPositionSeconds?: number;
  /** Disables every control and removes the progress slider from the tab order. */
  disabled?: boolean;
  className?: string;
  sx?: React.CSSProperties;
  /**
   * Explicit visualization mode (view-only, never persisted). `true` renders
   * the detached compact card (movable canvas audio, passed by `AudioNode`
   * only) with a thin linear progress bar — no waveform; `false`/omitted
   * renders the full-width normal panel (pinned band, preview, Exercise)
   * with the real wavesurfer.js waveform. Exactly one visualization is
   * shown per mode, both through the SAME transport/handle. Fixed per mount
   * site — never toggled at runtime.
   */
  waveform?: boolean;
  /**
   * Initial panel density for the normal (non-waveform) presentation.
   * View-only, never persisted to block data; omitted keeps the stored/local
   * preference. Sticky header surfaces pass `compact` to stay one-row tall.
   */
  initialDensity?: AudioDensity;
  /**
   * Playback-handle bridge for single-playback coordinators (e.g. the
   * Exercise audio panel pausing the previously playing track). Called with
   * the created handle once the transport exists and with `null` on teardown.
   * Optional — omitted renders nothing different and changes no behavior.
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

/** Hover tooltip precision: `mm:ss.s` (tenths for the scrub position). */
function formatTimeTenths(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  // Round (not floor): binary floats like 2.7 arrive as 2.6999…, and the
  // tooltip must show the nearest tenth, carrying over into seconds.
  const totalTenths = Math.round(safe * 10);
  const minutes = Math.floor(totalTenths / 600);
  const rest = Math.floor(totalTenths / 10) % 60;
  const tenths = totalTenths % 10;
  return `${minutes}:${String(rest).padStart(2, '0')}.${tenths}`;
}

/** Rate chip text: `1.0×`, `0.75×`, `2.0×` — layout-stable for every value. */
function formatRate(rate: number): string {
  return `${Number.isInteger(rate) ? rate.toFixed(1) : String(rate)}×`;
}

export function SchoolPointAudioPlayer({
  assetUuid,
  title,
  onRename,
  actions,
  mimeType,
  durationSeconds,
  initialPositionSeconds,
  disabled = false,
  className,
  sx,
  waveform = false,
  initialDensity,
  onPlaybackHandleChange,
}: SchoolPointAudioPlayerProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [handle, setHandle] = useState<AudioPlaybackHandle | null>(null);
  // Waveform renderer mount point (normal mode only: regular and compact
  // branches render a `WaveformBar` against this ref; detached mode renders
  // the linear bar and never mounts it). The element exists by the time the
  // handle-creation effect below runs (post-mount), so the adapter can
  // construct wavesurfer against it; wavesurfer `height: 'auto'` fills this
  // box, hence its fixed compact height. The density toggle swaps the
  // hosting branch, so the rebind effect above follows the newly mounted
  // element (same ref object, transport untouched).
  const waveContainerRef = useRef<HTMLDivElement | null>(null);
  // Theme colors for the wavesurfer canvas, refreshed every render but read
  // only at handle creation (same hintsRef precedent): recreating the
  // transport on an accent switch would restart playback (see the
  // audioAccentColor contract — one handle across recolors).
  const waveColorsRef = useRef({ waveColor: '', progressColor: '', cursorColor: '' });
  useEffect(() => {
    waveColorsRef.current = {
      waveColor: theme.palette.text.disabled,
      progressColor: theme.palette.primary.main,
      cursorColor: theme.palette.primary.main,
    };
  });

  // Panel density (two-row vs single-row). Pure view state: toggling it
  // only swaps JSX branches below — the handle, the transport and every
  // playback setting survive untouched, and no remount happens.
  const [density, setDensity] = useState<AudioDensity>(() => initialDensity ?? readDensity());
  const compact = density === 'compact';
  const toggleDensity = useCallback(() => {
    const next: AudioDensity = density === 'compact' ? 'regular' : 'compact';
    try {
      localStorage.setItem(DENSITY_STORAGE_KEY, next);
    } catch {
      // Best-effort persistence; the toggle itself always works.
    }
    setDensity(next);
  }, [density]);

  // Read when the handle is created, but kept out of the effect dependencies so a
  // changing prop never tears down a running player.
  const hintsRef = useRef({ durationSeconds, initialPositionSeconds });
  useEffect(() => {
    hintsRef.current = { durationSeconds, initialPositionSeconds };
  }, [durationSeconds, initialPositionSeconds]);

  // Same lifetime rule for the optional handle bridge: the coordinator callback
  // must never recreate the transport when the owner re-renders.
  const handleBridgeRef = useRef(onPlaybackHandleChange);
  useEffect(() => {
    handleBridgeRef.current = onPlaybackHandleChange;
  }, [onPlaybackHandleChange]);

  const sourceUrl = useMemo(() => resolveStreamUrl(assetUuid), [assetUuid]);

  useEffect(() => {
    // Strictly one visualization per explicit mode, one transport always:
    // normal mode renders the SAME transport + snapshot plus peaks decode,
    // the lazy wavesurfer.js import and the canvas renderer inside the
    // WaveformBar mount point (see `wavesurferAdapter`); detached mode keeps
    // its thin linear bar (`renderWaveform: false` — no peaks, no module
    // import, transport + seek + snapshot unchanged). No second engine, no
    // parallel playback model.
    const colors = waveColorsRef.current;
    const created = createAudioPlaybackHandle({
      sourceUrl,
      mimeType,
      knownDurationSeconds: hintsRef.current.durationSeconds,
      initialPositionSeconds: hintsRef.current.initialPositionSeconds,
      ...(waveform
        ? { renderWaveform: false as const }
        : {
            renderWaveform: true as const,
            container: waveContainerRef.current ?? undefined,
            waveColor: colors.waveColor || undefined,
            progressColor: colors.progressColor || undefined,
            cursorColor: colors.cursorColor || undefined,
          }),
    });
    setHandle(created);
    handleBridgeRef.current?.(created);

    return () => {
      // Terminal for the transport: aborts the request, revokes the
      // MediaSource object URL and detaches every listener. Idempotent, so React
      // Strict Mode's double invocation is safe.
      handleBridgeRef.current?.(null);
      created.destroy();
      setHandle(null);
    };
    // `waveform` is fixed per mount site (canvas vs band), never toggled at
    // runtime; colors intentionally stay out (see waveColorsRef above).
  }, [sourceUrl, mimeType, waveform]);

  // Normal-mode density toggle swaps the JSX branch hosting the wave canvas
  // (regular two-row vs compact single-row) without remounting the player:
  // rebind the renderer to the newly mounted container. The transport
  // (position, playback state, MediaSource) survives — only the wavesurfer.js
  // canvas is re-created from the already-loaded peaks. Detached mode has no
  // wave container and no density toggle, so this is a mount-only no-op there.
  useEffect(() => {
    if (!waveform) handle?.setWaveformContainer?.(waveContainerRef.current);
  }, [density, handle, waveform]);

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
  // Seeking needs a known duration: the adapter clamps against it, and without
  // it a ±10 s jump has no defined target.
  const canSeek = !disabled && handle != null && snapshot.canPlay && snapshot.duration > 0;
  // Volume is a plain media-element property: it works as soon as the handle
  // (and its element) exists, independent of stream readiness.
  const canAdjustVolume = !disabled && handle != null;
  // Same for the playback rate: a plain media-element property, independent
  // of stream readiness or renderer state.
  const canChangeRate = !disabled && handle != null;
  const isMuted = snapshot.muted || snapshot.volume <= 0;

  // Last audible volume, restored on unmute when the slider sits at zero.
  const prevAudibleVolumeRef = useRef(1);

  const statusText = resolveStatusText(t, snapshot.status);
  const failureText = snapshot.failure ? resolveFailureText(t, snapshot.failure.reason) : null;

  // All transport jumps read the LIVE adapter snapshot (the single source
  // of truth for position), never the render closure: `seekToSeconds` applies
  // synchronously in the adapter, so even same-tick rapid presses accumulate
  // without losing a step to a stale `currentTime` or the ~10 Hz UI throttle.
  const seekBy = useCallback(
    (deltaSeconds: number) => {
      if (!handle) return;
      handle.seekToSeconds(handle.getSnapshot().currentTime + deltaSeconds);
    },
    [handle],
  );

  const rewindBack = useCallback(() => {
    seekBy(-REWIND_STEP_SECONDS);
  }, [seekBy]);
  const rewindForward = useCallback(() => {
    seekBy(REWIND_STEP_SECONDS);
  }, [seekBy]);
  const stepBack = useCallback(() => {
    seekBy(-FINE_STEP_SECONDS);
  }, [seekBy]);
  const stepForward = useCallback(() => {
    seekBy(FINE_STEP_SECONDS);
  }, [seekBy]);

  const toggleMute = useCallback(() => {
    if (!handle) return;
    if (snapshot.muted) {
      handle.setMuted(false);
      if (snapshot.volume <= 0) {
        const restore = prevAudibleVolumeRef.current > 0 ? prevAudibleVolumeRef.current : 1;
        handle.setVolume(restore);
      }
    } else {
      if (snapshot.volume > 0) prevAudibleVolumeRef.current = snapshot.volume;
      handle.setMuted(true);
    }
  }, [handle, snapshot.muted, snapshot.volume]);

  const changeVolume = useCallback(
    (_event: Event, value: number | number[]) => {
      if (!handle) return;
      const next = (Array.isArray(value) ? (value[0] ?? 100) : value) / 100;
      handle.setVolume(next);
      // Dragging the slider up is an explicit unmute; dragging to zero stays
      // silent without flipping the mute flag behind the user's back.
      if (next > 0 && snapshot.muted) handle.setMuted(false);
    },
    [handle, snapshot.muted],
  );

  // Rate goes straight to the media element through the handle; the chip
  // reads the live snapshot, so no local rate state exists to diverge.
  const applyRate = useCallback(
    (value: number) => {
      handle?.setRate(value);
    },
    [handle],
  );

  const onSeekToSeconds = useCallback(
    (seconds: number) => {
      handle?.seekToSeconds(seconds);
    },
    [handle],
  );

  const onTogglePlayback = useCallback(() => {
    handle?.toggle();
  }, [handle]);

  const isBusy = snapshot.status === 'loading' || snapshot.status === 'buffering';

  // Density-driven geometry: the regular two-row panel keeps its exact
  // current metrics; the compact single row shrinks paddings, badge, title
  // budget, Play and the volume slider so one row fits a 560 px panel.
  const badgeSize = compact ? 26 : 32;
  const titleMaxWidth = compact ? 240 : 140;
  const titleFontSize = compact ? 13 : 14;

  return (
    <Box
      className={className}
      data-density={density}
      data-waveform={waveform}
      sx={[
        {
          minWidth: 0,
          width: '100%',
          // Detached card only: compact Winamp-style footprint regardless of
          // the (possibly full-pane) node width. Linear surfaces fill theirs.
          maxWidth: waveform ? DETACHED_CARD_MAX_WIDTH : undefined,
          bgcolor: 'background.paper',
          border: '1px solid',
          borderColor: 'divider',
          // NOTE: px string, not a raw token number. MUI `sx` multiplies
          // numeric `borderRadius` by `theme.shape.borderRadius` (4 in the
          // default theme, 24 in the app theme), so a raw `12` renders as a
          // 48–288 px capsule. The token holds the intended px value.
          borderRadius: `${tokens.radius.button}px`,
          px: waveform ? 1.25 : compact ? 1.25 : 2,
          py: waveform ? 1 : compact ? 0.75 : 1.5,
          display: 'flex',
          flexDirection: 'column',
          gap: waveform ? 0.75 : compact ? 0.5 : 1,
        },
        ...(sx ? [sx] : []),
      ]}
    >
      {waveform ? (
        <>
          {/* DETACHED ROW 1 — identity + thin progress: badge, title,
              current time, the linear seek bar (flex-1), duration. The title
              shrinks with ellipsis first; the bar keeps a 48px floor and
              never overlaps siblings. Click/drag + keyboard seek go through
              the same `seekToSeconds` transport API — no waveform, no peaks,
              no wavesurfer module in this mode. */}
          <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0 }}>
            <BadgeMark size={28} iconSize={15} />
            {(title || onRename) && (
              <TitleCaption
                title={title}
                onRename={onRename}
                disabled={disabled}
                renameLabel={t('audioPlayer.renameTitle')}
                untitledLabel={t('audioPlayer.untitled')}
                maxWidth={90}
                fontSize={13}
              />
            )}
            <EdgeTime value={snapshot.currentTime} />
            <LinearSeekBar
              disabled={disabled}
              canPlay={snapshot.canPlay}
              duration={snapshot.duration}
              currentTime={snapshot.currentTime}
              label={t('audioPlayer.waveformLabel')}
              onSeekToSeconds={onSeekToSeconds}
              onSeekBy={seekBy}
              onToggle={onTogglePlayback}
            />
            <EdgeTime value={snapshot.duration} />
          </Stack>

          {/* DETACHED ROW 2 — transport: rate left, rewind/play centered,
              volume + owner `actions` (the editor ⋮ menu) right. Compact
              sizes throughout; wraps as one unit on narrow nodes instead
              of overlapping. No density toggle here — it is a normal-panel
              concept and stays pinned-only. */}
          <Stack
            direction="row"
            alignItems="center"
            spacing={0.5}
            sx={{ flexWrap: 'wrap', rowGap: 0.5, minWidth: 0 }}
          >
            <RateSelector
              rate={snapshot.rate}
              label={t('audioPlayer.rateLabel')}
              onSelect={applyRate}
              disabled={!canChangeRate}
              compact
            />
            <Stack
              direction="row"
              spacing={0.5}
              alignItems="center"
              justifyContent="center"
              sx={{ flex: '1 1 auto', minWidth: 0 }}
            >
              <RewindButton
                direction="back"
                step={10}
                compact
                label={t('audioPlayer.rewindBack')}
                onClick={rewindBack}
                disabled={!canSeek}
              />
              <RewindButton
                direction="back"
                step={1}
                compact
                label={t('audioPlayer.stepBack')}
                onClick={stepBack}
                disabled={!canSeek}
              />
              <PlayPauseButton
                compact
                isPlaying={isPlaying}
                isBusy={isBusy}
                isInteractive={isInteractive}
                onToggle={onTogglePlayback}
                playLabel={t('audioPlayer.play')}
                pauseLabel={t('audioPlayer.pause')}
              />
              <RewindButton
                direction="forward"
                step={1}
                compact
                label={t('audioPlayer.stepForward')}
                onClick={stepForward}
                disabled={!canSeek}
              />
              <RewindButton
                direction="forward"
                step={10}
                compact
                label={t('audioPlayer.rewindForward')}
                onClick={rewindForward}
                disabled={!canSeek}
              />
            </Stack>
            <VolumeGroup
              compact
              muted={snapshot.muted}
              isMuted={isMuted}
              volume={snapshot.volume}
              canAdjustVolume={canAdjustVolume}
              muteLabel={t('audioPlayer.mute')}
              unmuteLabel={t('audioPlayer.unmute')}
              volumeLabel={t('audioPlayer.volumeLabel')}
              onToggleMute={toggleMute}
              onVolumeChange={changeVolume}
            />
            <Box sx={{ flexShrink: 0, display: 'flex', alignItems: 'center' }}>{actions}</Box>
          </Stack>
        </>
      ) : /* Compact single row: every primary control on one axis in the
          task's priority order (badge/title, times, thin bar, transport,
          rate, volume, actions, density toggle). The compact row keeps the
          thin linear bar (never the wave canvas — the wave lives only in
          the regular two-row layout). Title and bar shrink first
          (ellipsis + flex floor 24); below the physical minimum the row
          wraps instead of overlapping or clipping. */
      compact ? (
        <Stack direction="row" spacing={0.25} alignItems="center" sx={{ minWidth: 0, flexWrap: 'wrap', rowGap: 0.5 }}>
          <BadgeMark size={badgeSize} iconSize={14} />
          {(title || onRename) && (
            <TitleCaption
              title={title}
              onRename={onRename}
              disabled={disabled}
              renameLabel={t('audioPlayer.renameTitle')}
              untitledLabel={t('audioPlayer.untitled')}
              maxWidth={titleMaxWidth}
              fontSize={titleFontSize}
            />
          )}
          <EdgeTime value={snapshot.currentTime} />
          <LinearSeekBar
            disabled={disabled}
            canPlay={snapshot.canPlay}
            duration={snapshot.duration}
            currentTime={snapshot.currentTime}
            label={t('audioPlayer.waveformLabel')}
            onSeekToSeconds={onSeekToSeconds}
            onSeekBy={seekBy}
            onToggle={onTogglePlayback}
            compact
          />
          <EdgeTime value={snapshot.duration} />
          <RewindButton
            direction="back"
            step={10}
            compact
            label={t('audioPlayer.rewindBack')}
            onClick={rewindBack}
            disabled={!canSeek}
          />
          <RewindButton
            direction="back"
            step={1}
            compact
            label={t('audioPlayer.stepBack')}
            onClick={stepBack}
            disabled={!canSeek}
          />
          <PlayPauseButton
            compact
            isPlaying={isPlaying}
            isBusy={isBusy}
            isInteractive={isInteractive}
            onToggle={onTogglePlayback}
            playLabel={t('audioPlayer.play')}
            pauseLabel={t('audioPlayer.pause')}
          />
          <RewindButton
            direction="forward"
            step={1}
            compact
            label={t('audioPlayer.stepForward')}
            onClick={stepForward}
            disabled={!canSeek}
          />
          <RewindButton
            direction="forward"
            step={10}
            compact
            label={t('audioPlayer.rewindForward')}
            onClick={rewindForward}
            disabled={!canSeek}
          />
          <RateSelector
            rate={snapshot.rate}
            label={t('audioPlayer.rateLabel')}
            onSelect={applyRate}
            disabled={!canChangeRate}
            compact
          />
          <VolumeGroup
            compact
            muted={snapshot.muted}
            isMuted={isMuted}
            volume={snapshot.volume}
            canAdjustVolume={canAdjustVolume}
            muteLabel={t('audioPlayer.mute')}
            unmuteLabel={t('audioPlayer.unmute')}
            volumeLabel={t('audioPlayer.volumeLabel')}
            onToggleMute={toggleMute}
            onVolumeChange={changeVolume}
          />
          <Box sx={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 0.25 }}>
            {actions}
            <DensityToggle
              isCompact
              compactLabel={t('audioPlayer.compactMode')}
              regularLabel={t('audioPlayer.regularMode')}
              onToggle={toggleDensity}
              disabled={disabled}
            />
          </Box>
        </Stack>
      ) : (
        <>
          {/* ROW 1 — identity + wave: badge, title, current time, the
              wavesurfer canvas (flex-1), duration on one axis. The wave takes
              the remaining width; the title shrinks with ellipsis and never
              displaces it. No wrap: narrow containers compress the title
              first, the wave last (min 48). Click/drag seek is owned by the
              wavesurfer renderer itself (`interact`/`dragToSeek`); keyboard
              seek lives on the slider box. */}
          <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0 }}>
            <BadgeMark size={badgeSize} iconSize={16} />
            {(title || onRename) && (
              <TitleCaption
                title={title}
                onRename={onRename}
                disabled={disabled}
                renameLabel={t('audioPlayer.renameTitle')}
                untitledLabel={t('audioPlayer.untitled')}
                maxWidth={titleMaxWidth}
                fontSize={titleFontSize}
              />
            )}
            <EdgeTime value={snapshot.currentTime} />
            <WaveformBar
              containerRef={waveContainerRef}
              disabled={disabled}
              canPlay={snapshot.canPlay}
              duration={snapshot.duration}
              currentTime={snapshot.currentTime}
              waveformLoading={snapshot.waveformLoading}
              waveformReady={snapshot.waveformReady}
              label={t('audioPlayer.waveformLabel')}
              onSeekBy={seekBy}
              onToggle={onTogglePlayback}
            />
            <EdgeTime value={snapshot.duration} />
            <Box sx={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 0.25 }}>
              {actions}
              <DensityToggle
                isCompact={false}
                compactLabel={t('audioPlayer.compactMode')}
                regularLabel={t('audioPlayer.regularMode')}
                onToggle={toggleDensity}
                disabled={disabled}
              />
            </Box>
          </Stack>

          {/* ROW 2 — transport: rate on the left, the −10 s / Play-Pause /
              +10 s group centered, volume on the right. The transport wrapper
              grows so the group stays centered; on very narrow containers the
              volume group wraps below as one unit (no split controls, no
              clipping, no horizontal overflow). */}
          <Stack
            direction="row"
            alignItems="center"
            spacing={0.75}
            sx={{ flexWrap: 'wrap', rowGap: 0.5, minWidth: 0 }}
          >
            <RateSelector
              rate={snapshot.rate}
              label={t('audioPlayer.rateLabel')}
              onSelect={applyRate}
              disabled={!canChangeRate}
            />
            <Stack
              direction="row"
              spacing={0.75}
              alignItems="center"
              justifyContent="center"
              sx={{ flex: '1 1 auto', minWidth: 0 }}
            >
              <RewindButton
                direction="back"
                step={10}
                label={t('audioPlayer.rewindBack')}
                onClick={rewindBack}
                disabled={!canSeek}
              />
              <RewindButton
                direction="back"
                step={1}
                label={t('audioPlayer.stepBack')}
                onClick={stepBack}
                disabled={!canSeek}
              />
              <PlayPauseButton
                isPlaying={isPlaying}
                isBusy={isBusy}
                isInteractive={isInteractive}
                onToggle={onTogglePlayback}
                playLabel={t('audioPlayer.play')}
                pauseLabel={t('audioPlayer.pause')}
              />
              <RewindButton
                direction="forward"
                step={1}
                label={t('audioPlayer.stepForward')}
                onClick={stepForward}
                disabled={!canSeek}
              />
              <RewindButton
                direction="forward"
                step={10}
                label={t('audioPlayer.rewindForward')}
                onClick={rewindForward}
                disabled={!canSeek}
              />
            </Stack>
            <VolumeGroup
              muted={snapshot.muted}
              isMuted={isMuted}
              volume={snapshot.volume}
              canAdjustVolume={canAdjustVolume}
              muteLabel={t('audioPlayer.mute')}
              unmuteLabel={t('audioPlayer.unmute')}
              volumeLabel={t('audioPlayer.volumeLabel')}
              onToggleMute={toggleMute}
              onVolumeChange={changeVolume}
            />
          </Stack>
        </>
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

/**
 * Thin linear progress bar with a round thumb (detached mode only).
 *
 * Visualization only: position comes from the playback snapshot, every
 * seek intent goes to the transport through `onSeekToSeconds` (same
 * clamping/telemetry as any other seek — no parallel playback model).
 * Hovering or dragging shows a display-only tenths bubble.
 */
function LinearSeekBar({
  disabled,
  canPlay,
  duration,
  currentTime,
  label,
  onSeekToSeconds,
  onSeekBy,
  onToggle,
  compact = false,
}: {
  disabled: boolean;
  canPlay: boolean;
  duration: number;
  currentTime: number;
  label: string;
  onSeekToSeconds: (seconds: number) => void;
  /** Relative jumps read the live adapter snapshot (same as the transport buttons). */
  onSeekBy: (deltaSeconds: number) => void;
  onToggle: () => void;
  /** Compact single-row mode lowers the flex floor (64 → 24). */
  compact?: boolean;
}): ReactElement {
  const draggingRef = useRef(false);
  // Hover/drag scrub position (ratio) for the time bubble. Display-only:
  // seeking itself goes through `onSeekToSeconds` on pointer down/move.
  const [hoverTip, setHoverTip] = useState<{ ratio: number } | null>(null);
  const hasDuration = duration > 0;
  const canSeek = !disabled && canPlay && hasDuration;
  const ratio = hasDuration ? Math.min(1, Math.max(0, currentTime / duration)) : 0;

  const seekFromClientX = useCallback(
    (element: HTMLDivElement, clientX: number) => {
      const rect = element.getBoundingClientRect();
      if (rect.width <= 0 || !hasDuration) return;
      const next = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      setHoverTip({ ratio: next });
      onSeekToSeconds(next * duration);
    },
    [duration, hasDuration, onSeekToSeconds],
  );

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (disabled || !canPlay) return;

    const step = event.shiftKey ? SEEK_STEP_LARGE_SECONDS : SEEK_STEP_SECONDS;
    switch (event.key) {
      case 'ArrowLeft':
        if (!hasDuration) return;
        onSeekBy(-step);
        break;
      case 'ArrowRight':
        if (!hasDuration) return;
        onSeekBy(step);
        break;
      case 'Home':
        if (!hasDuration) return;
        onSeekToSeconds(0);
        break;
      case 'End':
        if (!hasDuration) return;
        onSeekToSeconds(duration);
        break;
      case ' ':
      case 'Enter':
        onToggle();
        break;
      default:
        return;
    }
    event.preventDefault();
  };

  return (
    <Box
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.max(0, Math.round(duration))}
      aria-valuenow={Math.min(Math.round(currentTime), Math.max(0, Math.round(duration)))}
      aria-valuetext={`${formatTime(currentTime)} / ${formatTime(duration)}`}
      aria-disabled={disabled || !hasDuration}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        if (!canSeek) return;
        // Pointer capture keeps drag-seeking alive outside the bar; guarded
        // for environments without the Pointer Capture API (jsdom).
        const target = event.currentTarget;
        if (typeof target.setPointerCapture === 'function') {
          try {
            target.setPointerCapture(event.pointerId);
          } catch {
            // Capture already released (unmount race) — drag still works
            // while the pointer stays over the bar.
          }
        }
        draggingRef.current = true;
        seekFromClientX(target, event.clientX);
      }}
      onPointerMove={(event) => {
        if (!hasDuration || disabled) return;
        // Heals a stuck drag flag (e.g. pointerup outside the bar without
        // capture): hover moves carry no pressed button and must never seek.
        if ((event.buttons & 1) !== 1) draggingRef.current = false;
        const rect = event.currentTarget.getBoundingClientRect();
        if (rect.width <= 0) return;
        const next = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
        setHoverTip({ ratio: next });
        if (draggingRef.current && canSeek) onSeekToSeconds(next * duration);
      }}
      onPointerUp={() => {
        draggingRef.current = false;
      }}
      onPointerCancel={() => {
        draggingRef.current = false;
        setHoverTip(null);
      }}
      onPointerLeave={() => {
        if (!draggingRef.current) setHoverTip(null);
      }}
      sx={{
        flex: '1 1 0',
        minWidth: compact ? 24 : 48,
        height: 20,
        flexShrink: 1,
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        cursor: canSeek ? 'pointer' : 'default',
        touchAction: 'none',
        borderRadius: `${tokens.radius.chip}px`,
        '&:focus-visible': {
          outline: '2px solid',
          outlineColor: 'primary.main',
          outlineOffset: 2,
        },
      }}
    >
      {/* Track */}
      <Box
        aria-hidden="true"
        sx={{
          position: 'absolute',
          left: 0,
          right: 0,
          height: 4,
          borderRadius: `${tokens.radius.chip}px`,
          bgcolor: 'action.hover',
          border: '1px solid',
          borderColor: 'divider',
        }}
      />
      {/* Played fill */}
      <Box
        aria-hidden="true"
        sx={{
          position: 'absolute',
          left: 0,
          width: `${ratio * 100}%`,
          height: 4,
          borderRadius: `${tokens.radius.chip}px`,
          bgcolor: 'primary.main',
        }}
      />
      {/* Thumb */}
      <Box
        aria-hidden="true"
        sx={{
          position: 'absolute',
          left: `calc(${ratio * 100}% - 6px)`,
          width: 12,
          height: 12,
          borderRadius: '50%',
          bgcolor: 'primary.main',
          border: '2px solid',
          borderColor: 'background.paper',
        }}
      />
      {hoverTip && hasDuration && (
        <Box
          aria-hidden="true"
          sx={{
            position: 'absolute',
            bottom: 'calc(100% + 2px)',
            left: `${hoverTip.ratio * 100}%`,
            transform: 'translateX(-50%)',
            px: 0.75,
            py: 0.25,
            borderRadius: '4px',
            bgcolor: 'background.paper',
            border: '1px solid',
            borderColor: 'divider',
            color: 'text.primary',
            fontSize: 11,
            lineHeight: 1.4,
            fontVariantNumeric: 'tabular-nums',
            fontFamily: 'monospace',
            whiteSpace: 'nowrap',
            pointerEvents: 'none',
            zIndex: 1,
          }}
        >
          {formatTimeTenths(hoverTip.ratio * duration)}
        </Box>
      )}
    </Box>
  );
}

/**
 * Waveform slot: the mount point of the wavesurfer.js canvas plus slider
 * semantics around it. Rendered in the normal regular density only; the
 * compact density and detached mode render the thin `LinearSeekBar` instead
 * and never mount this (toggling densities moves this mount point — the
 * adapter rebinds through `setWaveformContainer`, transport untouched).
 *
 * The canvas itself is owned by the adapter (construction, peaks, playhead,
 * click/drag seek via `interact`/`dragToSeek`); this box only reserves the
 * compact height, exposes position through ARIA and carries the keyboard
 * contract (Arrow ±5 s, Shift+Arrow ±30 s, Home/End, Space/Enter toggle).
 * While peaks decode (`!waveformReady`) a neutral track sits behind the
 * transparent container — transport, times and keyboard stay usable from
 * the snapshot either way, so a slow or failed decode never blocks playback.
 */
function WaveformBar({
  containerRef,
  disabled,
  canPlay,
  duration,
  currentTime,
  waveformLoading,
  waveformReady,
  label,
  onSeekBy,
  onToggle,
}: {
  containerRef: RefObject<HTMLDivElement | null>;
  disabled: boolean;
  canPlay: boolean;
  duration: number;
  currentTime: number;
  waveformLoading: boolean;
  waveformReady: boolean;
  label: string;
  /** Relative jumps read the live adapter snapshot (same as the transport buttons). */
  onSeekBy: (deltaSeconds: number) => void;
  onToggle: () => void;
}): ReactElement {
  const hasDuration = duration > 0;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (disabled || !canPlay) return;

    const step = event.shiftKey ? SEEK_STEP_LARGE_SECONDS : SEEK_STEP_SECONDS;
    switch (event.key) {
      case 'ArrowLeft':
        if (!hasDuration) return;
        onSeekBy(-step);
        break;
      case 'ArrowRight':
        if (!hasDuration) return;
        onSeekBy(step);
        break;
      case 'Home':
        if (!hasDuration) return;
        onSeekBy(-currentTime);
        break;
      case 'End':
        if (!hasDuration) return;
        onSeekBy(duration - currentTime);
        break;
      case ' ':
      case 'Enter':
        onToggle();
        break;
      default:
        return;
    }
    event.preventDefault();
  };

  return (
    <Box
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.max(0, Math.round(duration))}
      aria-valuenow={Math.min(Math.round(currentTime), Math.max(0, Math.round(duration)))}
      aria-valuetext={`${formatTime(currentTime)} / ${formatTime(duration)}`}
      aria-disabled={disabled || !hasDuration}
      aria-busy={waveformLoading}
      data-testid="audio-waveform"
      onKeyDown={onKeyDown}
      sx={{
        flex: '1 1 0',
        minWidth: 48,
        height: 56,
        flexShrink: 1,
        position: 'relative',
        display: 'flex',
        alignItems: 'stretch',
        borderRadius: `${tokens.radius.chip}px`,
        '&:focus-visible': {
          outline: '2px solid',
          outlineColor: 'primary.main',
          outlineOffset: 2,
        },
      }}
    >
      {/* Neutral track behind the canvas while peaks decode. Absolutely
          positioned, so its mount/unmount never moves layout. */}
      {!waveformReady && (
        <Box
          aria-hidden="true"
          sx={{
            position: 'absolute',
            inset: 0,
            borderRadius: `${tokens.radius.chip}px`,
            bgcolor: 'action.hover',
            border: '1px solid',
            borderColor: 'divider',
          }}
        />
      )}
      {/* wavesurfer.js renders into this box (`height: 'auto'` fills it).
          Kept laid out (opacity, never display:none) so the renderer
          measures a real width; `overflow: hidden` clips the internal
          scroll wrapper to the compact height. */}
      <Box
        ref={containerRef}
        aria-hidden="true"
        sx={{
          position: 'absolute',
          inset: 0,
          overflow: 'hidden',
          opacity: waveformReady ? 1 : 0,
          '& canvas': {
            width: '100% !important',
            height: '100% !important',
            display: 'block',
          },
        }}
      />
    </Box>
  );
}

function RateSelector({
  rate,
  label,
  onSelect,
  disabled,
  compact = false,
}: {
  rate: number;
  label: string;
  onSelect: (rate: number) => void;
  disabled: boolean;
  /** Compact single-row mode trims the trigger padding. */
  compact?: boolean;
}): ReactElement {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const open = anchorEl != null;
  return (
    <>
      {/* Secondary trigger by design: `text` variant (no border/background
          competing with Play), caption-size tabular value in the theme accent
          (`primary` follows `--accent-primary`), content-sized so it never
          stretches the row. The value stays readable without opening the
          menu; the menu itself is the standard MUI `Menu` (no new pattern). */}
      <Button
        size="small"
        variant="text"
        color="primary"
        disabled={disabled}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        endIcon={<ChevronDown size={14} />}
        onClick={(event) => setAnchorEl(event.currentTarget)}
        sx={{
          fontVariantNumeric: 'tabular-nums',
          fontSize: 12,
          fontWeight: 600,
          minWidth: 0,
          px: compact ? 0.25 : 0.75,
          py: 0.25,
          flexShrink: 0,
          borderRadius: `${tokens.radius.chip}px`,
          '&:focus-visible': {
            outline: '2px solid',
            outlineColor: 'primary.main',
            outlineOffset: 2,
          },
        }}
      >
        {formatRate(rate)}
      </Button>
      <Menu anchorEl={anchorEl} open={open} onClose={() => setAnchorEl(null)}>
        {PLAYBACK_RATES.map((value) => (
          <MenuItem
            key={value}
            selected={Math.abs(rate - value) < 1e-9}
            onClick={() => {
              onSelect(value);
              setAnchorEl(null);
            }}
            sx={{ fontVariantNumeric: 'tabular-nums' }}
          >
            {formatRate(value)}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

function RewindButton({
  direction,
  step,
  compact = false,
  label,
  onClick,
  disabled,
}: {
  direction: 'back' | 'forward';
  /** 10 s (circular arrow) or 1 s (plain chevron) seek step — icon-only, no text. */
  step: 10 | 1;
  /** Compact single-row mode shrinks the buttons one notch (26/22). */
  compact?: boolean;
  label: string;
  onClick: () => void;
  disabled: boolean;
}): ReactElement {
  const size = compact ? (step === 10 ? 26 : 22) : step === 10 ? 32 : 28;
  const StepIcon = step === 10
    ? direction === 'back'
      ? RotateCcw
      : RotateCw
    : direction === 'back'
      ? ChevronLeft
      : ChevronRight;
  return (
    <Tooltip title={label}>
      {/* The span keeps the tooltip usable while the button is disabled. */}
      <span>
        <IconButton
          onClick={onClick}
          disabled={disabled}
          aria-label={label}
          size="small"
          sx={{
            width: size,
            height: size,
            flexShrink: 0,
            borderRadius: '50%',
            color: 'text.secondary',
            border: '1px solid',
            borderColor: 'divider',
            '&:hover': { bgcolor: 'action.hover' },
            '&:focus-visible': {
              outline: '2px solid',
              outlineColor: 'primary.main',
              outlineOffset: 2,
            },
          }}
        >
          <StepIcon size={compact ? 14 : 16} />
        </IconButton>
      </span>
    </Tooltip>
  );
}

/**
 * Compact badge with the audio glyph (row 1 in both densities).
 */
function BadgeMark({ size, iconSize }: { size: number; iconSize: number }): ReactElement {
  return (
    <Box
      aria-hidden="true"
      sx={{
        width: size,
        height: size,
        flexShrink: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: `${tokens.radius.button}px`,
        bgcolor: 'action.hover',
        border: '1px solid',
        borderColor: 'divider',
        color: 'primary.main',
      }}
    >
      <Music size={iconSize} />
    </Box>
  );
}

/** Non-shrinking tabular edge time (`m:ss`), shared by both densities. */
function EdgeTime({ value }: { value: number }): ReactElement {
  return (
    <Typography
      variant="caption"
      sx={{ flexShrink: 0, color: 'text.secondary', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}
    >
      {formatTime(value)}
    </Typography>
  );
}

/**
 * File caption, rendered once inside the player in both densities.
 *
 * Owns the inline-rename draft (`null` = display mode). The committed value
 * always flows to the owner via `onRename` — the single source of truth
 * stays in the block data, never here. A density toggle mid-draft discards
 * the uncommitted draft (same as unmount); committed titles are unaffected.
 */
function TitleCaption({
  title,
  onRename,
  disabled,
  renameLabel,
  untitledLabel,
  maxWidth,
  fontSize,
}: {
  title?: string;
  onRename?: (title: string) => void;
  disabled: boolean;
  renameLabel: string;
  untitledLabel: string;
  maxWidth: number;
  fontSize: number;
}): ReactElement {
  // Inline-rename draft. `null` = display mode; a string = the input draft.
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  // Set on Escape so the blur that follows the unmount does not commit.
  const renameCancelled = useRef(false);

  if (nameDraft !== null && onRename) {
    return (
      <TextField
        size="small"
        variant="standard"
        autoFocus
        value={nameDraft}
        inputProps={{ maxLength: 255, 'aria-label': renameLabel }}
        onChange={(event) => setNameDraft(event.target.value)}
        onFocus={(event) => event.currentTarget.select()}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            // `nameDraft` is fresh here: every keystroke re-rendered
            // before Enter. The blur that follows commits the same
            // value again — harmless (store treats it as a no-op).
            onRename(nameDraft);
            setNameDraft(null);
          } else if (event.key === 'Escape') {
            renameCancelled.current = true;
            setNameDraft(null);
          }
        }}
        onBlur={(event) => {
          if (renameCancelled.current) {
            renameCancelled.current = false;
            return;
          }
          // DOM value, not state: always the freshest draft.
          onRename(event.currentTarget.value);
          setNameDraft(null);
        }}
        sx={{
          flexGrow: 0,
          flexShrink: 1,
          minWidth: 0,
          maxWidth,
          '& .MuiInputBase-input': {
            fontSize,
            fontWeight: 600,
            paddingTop: 0,
            paddingBottom: 0,
          },
        }}
      />
    );
  }
  return (
    <Typography
      variant="body2"
      noWrap
      title={title}
      onDoubleClick={() => {
        if (!onRename || disabled) return;
        renameCancelled.current = false;
        setNameDraft(title ?? '');
      }}
      sx={{
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: 'auto',
        minWidth: 0,
        maxWidth,
        color: title ? 'text.primary' : 'text.secondary',
        fontWeight: 600,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        fontSize,
      }}
    >
      {title || untitledLabel}
    </Typography>
  );
}

/**
 * Play/Pause — the most prominent transport control in both densities
 * (44 px regular, 32 px compact; still larger than any rewind button).
 */
function PlayPauseButton({
  compact,
  isPlaying,
  isBusy,
  isInteractive,
  onToggle,
  playLabel,
  pauseLabel,
}: {
  compact?: boolean;
  isPlaying: boolean;
  isBusy: boolean;
  isInteractive: boolean;
  onToggle: () => void;
  playLabel: string;
  pauseLabel: string;
}): ReactElement {
  const size = compact ? 32 : 44;
  const iconSize = compact ? 14 : 20;
  const label = isPlaying ? pauseLabel : playLabel;
  return (
    <Tooltip title={label}>
      {/* The span keeps the tooltip usable while the button is disabled. */}
      <span>
        <IconButton
          onClick={onToggle}
          disabled={!isInteractive}
          aria-label={label}
          size="medium"
          sx={{
            width: size,
            height: size,
            flexShrink: 0,
            borderRadius: '50%',
            bgcolor: 'primary.main',
            color: 'primary.contrastText',
            transition: `background-color ${tokens.motion.base}ms ease, transform ${tokens.motion.fast}ms ease`,
            '&:hover': { bgcolor: 'primary.light' },
            '&:active': { transform: 'scale(0.96)' },
            '&:focus-visible': {
              outline: '2px solid',
              outlineColor: 'primary.main',
              outlineOffset: 2,
            },
          }}
        >
          {isBusy ? (
            <CircularProgress size={iconSize} color="inherit" aria-hidden="true" />
          ) : isPlaying ? (
            <Pause size={iconSize} />
          ) : (
            <Play size={iconSize} />
          )}
        </IconButton>
      </span>
    </Tooltip>
  );
}

/** Mute + volume slider group (72 px regular, 32 px compact). */
function VolumeGroup({
  compact,
  muted,
  isMuted,
  volume,
  canAdjustVolume,
  muteLabel,
  unmuteLabel,
  volumeLabel,
  onToggleMute,
  onVolumeChange,
}: {
  compact?: boolean;
  muted: boolean;
  isMuted: boolean;
  volume: number;
  canAdjustVolume: boolean;
  muteLabel: string;
  unmuteLabel: string;
  volumeLabel: string;
  onToggleMute: () => void;
  onVolumeChange: (event: Event, value: number | number[]) => void;
}): ReactElement {
  return (
    <Stack direction="row" spacing={compact ? 0.5 : 1} alignItems="center" sx={{ flexShrink: 0, marginLeft: 'auto' }}>
      <Tooltip title={muted ? unmuteLabel : muteLabel}>
        <span>
          <IconButton
            onClick={onToggleMute}
            disabled={!canAdjustVolume}
            aria-label={muted ? unmuteLabel : muteLabel}
            aria-pressed={muted}
            size="small"
            sx={{
              color: 'text.secondary',
              '&:focus-visible': {
                outline: '2px solid',
                outlineColor: 'primary.main',
                outlineOffset: 2,
              },
            }}
          >
            {isMuted ? <VolumeX size={compact ? 16 : 18} /> : <Volume2 size={compact ? 16 : 18} />}
          </IconButton>
        </span>
      </Tooltip>
      <Slider
        value={muted ? 0 : Math.round(volume * 100)}
        onChange={onVolumeChange}
        disabled={!canAdjustVolume}
        min={0}
        max={100}
        step={1}
        size="small"
        aria-label={volumeLabel}
        // Fixed comfortable width on roomy rows; shrinks to the floor
        // before the group wraps. A real basis (not flex auto) is
        // required: an empty slider has no intrinsic width and would
        // collapse to `minWidth`. In the dense row the thumb itself is
        // removed from hit-testing (`pointerEvents: none`): its ±15px
        // invisible touch slab would otherwise swallow clicks on the
        // neighbouring mute/menu buttons (browser-measured 23px reach —
        // no margin fits a 560px row). Rail clicks, thumb drag (MUI
        // handles pointer gestures on the root) and keyboard all keep
        // working — they never target the thumb box itself.
        sx={
          compact
            ? {
                width: 28,
                minWidth: 24,
                flexShrink: 1,
                ml: 0.75,
                mr: 0.75,
                '& .MuiSlider-thumb': { pointerEvents: 'none' },
              }
            : { width: 72, minWidth: 36, flexShrink: 1 }
        }
      />
    </Stack>
  );
}

/**
 * Density toggle — a secondary 28 px control trailing the owner `actions`
 * slot. Pure view switch: it never touches playback, position, rate,
 * volume or the transport (no remount, no recreate).
 */
function DensityToggle({
  isCompact,
  compactLabel,
  regularLabel,
  onToggle,
  disabled,
}: {
  isCompact: boolean;
  compactLabel: string;
  regularLabel: string;
  onToggle: () => void;
  disabled: boolean;
}): ReactElement {
  const label = isCompact ? regularLabel : compactLabel;
  const Icon = isCompact ? Rows2 : List;
  return (
    <Tooltip title={label}>
      {/* The span keeps the tooltip usable while the button is disabled. */}
      <span>
        <IconButton
          onClick={onToggle}
          disabled={disabled}
          aria-label={label}
          aria-pressed={isCompact}
          size="small"
          sx={{
            width: 28,
            height: 28,
            flexShrink: 0,
            borderRadius: '50%',
            color: 'text.secondary',
            '&:hover': { bgcolor: 'action.hover' },
            '&:focus-visible': {
              outline: '2px solid',
              outlineColor: 'primary.main',
              outlineOffset: 2,
            },
          }}
        >
          <Icon size={16} />
        </IconButton>
      </span>
    </Tooltip>
  );
}

function resolveStatusText(t: Translate, status: string): string {
  if (status === 'error') return '';
  if (status === 'loading') return t('audioPlayer.loading');
  if (status === 'buffering') return t('audioPlayer.buffering');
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
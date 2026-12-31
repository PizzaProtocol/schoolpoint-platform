import {
  memo,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { Box, IconButton, Tooltip, Typography } from '@mui/material';
import {
  Close as CloseIcon,
  DeleteOutline as DeleteIcon,
  PlayArrow as PlayIcon,
  VisibilityOff as UnavailableIcon,
} from '@mui/icons-material';
import { useReactFlow } from '@xyflow/react';
import type { YoutubeBlock, YoutubeAspectRatio } from '../../model/types';
import { useEditorStore, useIsYouTubePlaying } from '../../model/editorStore';
import { getThumbnailUrl } from '@/shared/youtube/parse';
import {
  buildYouTubeEmbedUrl,
  buildYouTubeIframeAllow,
  YouTubeReadOnlyFrame,
} from './YouTubeReadOnlyFrame';
import { YT_DEFAULT_DIMENSIONS } from './youtubeUrl';
import { LessonEditorContext } from '../../components/LessonEditorContext';
import { saveBlockLayout } from '../../model/blockLayout';

/**
 * YT-5 / YT-7 — единый canvas-компонент YouTube-блока с inline-плеером.
 *
 * Превью и плеер живут в одном DOM-контейнере: переключение
 * `preview ↔ player` заменяет только внутреннее содержимое, поэтому
 * контейнер остаётся внутри React Flow node и наследует transform холста
 * (zoom/pan). `isPlaying` хранится только в ephemeral UI-сторе редактора
 * (`youtubePlayingBlockIds`), никогда не записывается в `block.data` и не
 * попадает в Document AST / JSON-схему.
 */

/** Минимальный размер активного плеера (px). */
export const YT_PLAYER_MIN_SIZE = 200;

/** Z-index активного плеера: выше выделенных/соседних canvas-блоков. */
export const YT_PLAYER_Z_INDEX = 2000;

/** Минимальная/максимальная ширина превью на холсте. */
const YT_MIN_WIDTH = 240;
const YT_MAX_WIDTH = 1200;

type ResizeHandle = 'nw' | 'ne' | 'sw' | 'se' | 'n' | 'e' | 's' | 'w';

const RESIZE_HANDLES: ReadonlyArray<{
  handle: ResizeHandle;
  style: CSSProperties;
}> = [
  { handle: 'nw', style: { top: -7, left: -7 } },
  { handle: 'ne', style: { top: -7, right: -7 } },
  { handle: 'sw', style: { bottom: -7, left: -7 } },
  { handle: 'se', style: { bottom: -7, right: -7 } },
  { handle: 'n', style: { top: -7, left: '50%', transform: 'translateX(-50%)' } },
  { handle: 'e', style: { top: '50%', right: -7, transform: 'translateY(-50%)' } },
  { handle: 's', style: { bottom: -7, left: '50%', transform: 'translateX(-50%)' } },
  { handle: 'w', style: { top: '50%', left: -7, transform: 'translateY(-50%)' } },
];

const AVAILABLE_VERIFICATION_STATUSES = new Set([
  'idle',
  'pending',
  'loading',
  'verifying',
  'available',
  'ok',
  'OK',
  'verified',
  'success',
]);

export interface YouTubeBlockPreviewProps {
  id?: string;
  data?: unknown;
  /** Выбран ли блок (рамка, ручки ресайза, удаление). */
  selected?: boolean;
  /** Блок YouTube из Document AST. */
  block: YoutubeBlock;
  /** Режим только чтения. */
  readOnly?: boolean;
  /**
   * Необязательный runtime-статус проверки видео (YT-3/YT-4). Любой
   * недоступный статус показывает заглушку «Видео недоступно».
   */
  verificationStatus?: string;
  /** Алиас verificationStatus для интеграторов. */
  verifyStatus?: string;
  /** Ещё один алиас runtime-статуса проверки. */
  status?: string;
  /** Явное runtime-переопределение недоступности. */
  isUnavailable?: boolean;
}

interface ThumbnailState {
  videoId: string;
  index: number;
  exhausted: boolean;
}

function positiveDimension(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function thumbnailChain(videoId: string): string[] {
  if (!videoId) return [];
  try {
    const result = getThumbnailUrl(videoId);
    if (Array.isArray(result.urls) && result.urls.length > 0) return result.urls;
    return [result.url, ...result.fallbacks].filter(Boolean);
  } catch {
    return [];
  }
}

export const YouTubeBlockPreview = memo(function YouTubeBlockPreviewInner({
  selected = false,
  block,
  readOnly = false,
  verificationStatus,
  verifyStatus,
  status,
  isUnavailable: isUnavailableProp = false,
}: YouTubeBlockPreviewProps): ReactNode {
  const lessonContext = useContext(LessonEditorContext);
  const lessonId = lessonContext?.lessonId ?? null;
  const reactFlow = useReactFlow();
  const selectedBlockIds = useEditorStore((s) => s.selectedBlockIds);
  const focusedBlockId = useEditorStore((s) => s.focusedBlockId);

  const data = block.data;
  const videoId = typeof data.videoId === 'string' ? data.videoId : '';
  const title = typeof data.title === 'string' ? data.title : '';
  const alt = title || (videoId ? `YouTube видео: ${videoId}` : 'YouTube видео');

  // ── Размеры и ориентация ────────────────────────────────────────────────
  const aspectRatioKey: YoutubeAspectRatio = data.aspectRatio === '9:16' ? '9:16' : '16:9';
  const aspectRatio = aspectRatioKey === '9:16' ? 9 / 16 : 16 / 9;
  const defaultDimensions = YT_DEFAULT_DIMENSIONS[aspectRatioKey];
  const baseWidth = positiveDimension(data.width) ?? defaultDimensions.width;
  const baseHeight = positiveDimension(data.height) ?? defaultDimensions.height;

  const [liveWidth, setLiveWidth] = useState<number | null>(null);
  const [liveHeight, setLiveHeight] = useState<number | null>(null);
  const effectiveWidth = liveWidth ?? baseWidth;
  const effectiveHeight = liveHeight ?? baseHeight;

  // ── Runtime UI-состояние (никогда не в Document AST) ────────────────────
  // isPlaying живёт в ephemeral UI-сторе редактора (YT-7), не в block.data.
  const isPlayingInStore = useIsYouTubePlaying(block.id);
  const [showMinSizeHint, setShowMinSizeHint] = useState(false);
  const previousVideoIdRef = useRef(videoId);

  // ── Фолбэки обложек ─────────────────────────────────────────────────────
  const thumbnailUrls = useMemo(() => thumbnailChain(videoId), [videoId]);
  const [thumbnailState, setThumbnailState] = useState<ThumbnailState>(() => ({
    videoId,
    index: 0,
    exhausted: false,
  }));

  // При смене videoId индекс/ошибки сбрасываются синхронно (не дожидаясь
  // эффекта), чтобы кадр с новым videoId не показал чужой фолбэк.
  const thumbnailIndex =
    thumbnailState.videoId === videoId ? thumbnailState.index : 0;
  const thumbnailsExhausted =
    thumbnailState.videoId === videoId ? thumbnailState.exhausted : false;
  const thumbnailUrl = thumbnailUrls[thumbnailIndex] ?? '';

  useEffect(() => {
    if (thumbnailState.videoId !== videoId) {
      setThumbnailState({ videoId, index: 0, exhausted: false });
    }
  }, [videoId, thumbnailState.videoId]);

  // Смена videoId также закрывает активный плеер.
  useEffect(() => {
    if (previousVideoIdRef.current !== videoId) {
      previousVideoIdRef.current = videoId;
      useEditorStore.getState().setYouTubePlaying(block.id, false);
    }
    setShowMinSizeHint(false);
  }, [videoId, block.id]);

  const handleImageError = useCallback(() => {
    setThumbnailState((prev) => {
      const currentIndex = prev.videoId === videoId ? prev.index : 0;
      if (currentIndex < thumbnailUrls.length - 1) {
        return { videoId, index: currentIndex + 1, exhausted: false };
      }
      return { videoId, index: currentIndex, exhausted: true };
    });
  }, [videoId, thumbnailUrls.length]);

  // ── Недоступность ───────────────────────────────────────────────────────
  const statusValue = verificationStatus ?? verifyStatus ?? status;
  const verificationUnavailable =
    statusValue != null &&
    statusValue !== '' &&
    !AVAILABLE_VERIFICATION_STATUSES.has(statusValue);
  const embedSrc = useMemo(() => buildYouTubeEmbedUrl(data), [data]);
  const isUnavailable =
    isUnavailableProp ||
    data.embeddable === false ||
    verificationUnavailable ||
    !videoId ||
    thumbnailUrls.length === 0 ||
    thumbnailsExhausted;

  // YT-8: readOnly/preview renders the interactive iframe immediately for a
  // valid videoId and never waits for thumbnail/Play state.
  const readOnlyUnavailable =
    isUnavailableProp ||
    data.embeddable === false ||
    verificationUnavailable ||
    !embedSrc;

  const isPlaying = !readOnly && isPlayingInStore && !isUnavailable;

  useEffect(() => {
    if (isUnavailable && isPlayingInStore) {
      useEditorStore.getState().setYouTubePlaying(block.id, false);
    }
  }, [isUnavailable, isPlayingInStore, block.id]);

  const playerTooSmall =
    !readOnly &&
    (effectiveWidth < YT_PLAYER_MIN_SIZE || effectiveHeight < YT_PLAYER_MIN_SIZE);

  useEffect(() => {
    if (!playerTooSmall) setShowMinSizeHint(false);
  }, [playerTooSmall]);

  // Поднимаем React Flow node активного плеера, чтобы iframe не перекрывался
  // соседними блоками; на закрытии возвращаем исходный z-index узла.
  const originalZIndexRef = useRef<number | undefined>(undefined);
  const zIndexSessionRef = useRef(false);
  useEffect(() => {
    if (!isPlaying) return;
    const rf = reactFlow as unknown as {
      getNode?: (id: string) => { zIndex?: number } | undefined;
      updateNode?: (id: string, patch: Record<string, unknown>) => void;
    };
    if (!zIndexSessionRef.current) {
      originalZIndexRef.current = rf.getNode?.(block.id)?.zIndex;
      zIndexSessionRef.current = true;
    }
    rf.updateNode?.(block.id, { zIndex: YT_PLAYER_Z_INDEX });
    return () => {
      rf.updateNode?.(block.id, {
        zIndex: originalZIndexRef.current ?? 0,
      });
      zIndexSessionRef.current = false;
      originalZIndexRef.current = undefined;
    };
  }, [isPlaying, block.id, reactFlow]);

  // Размонтирование узла (удаление блока, уход с экрана) не оставляет
  // висящего runtime-состояния проигрывания в UI-сторе.
  useEffect(
    () => () => {
      useEditorStore.getState().setYouTubePlaying(block.id, false);
    },
    [block.id],
  );

  // Esc закрывает активный плеер и не даёт глобальным хоткеям холста
  // обработать тот же Escape (например, сбросить выделение/вызвать панель).
  useEffect(() => {
    if (!isPlaying) return;
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation?.();
      useEditorStore.getState().setYouTubePlaying(block.id, false);
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isPlaying, block.id]);

  // ── Выделение ───────────────────────────────────────────────────────────
  const isSelected =
    selected || selectedBlockIds.includes(block.id) || focusedBlockId === block.id;

  // ── Обработчики действий (не запускают drag/resize) ─────────────────────
  const stopPointerPropagation = useCallback(
    (event: ReactPointerEvent | ReactMouseEvent) => {
      event.stopPropagation();
    },
    [],
  );

  const handleDelete = useCallback(
    (event: ReactMouseEvent) => {
      event.stopPropagation();
      event.preventDefault();
      useEditorStore.getState().deleteBlock(block.id);
    },
    [block.id],
  );

  const handlePlay = useCallback(
    (event: ReactMouseEvent) => {
      event.stopPropagation();
      event.preventDefault();
      if (isUnavailable) return;
      if (effectiveWidth < YT_PLAYER_MIN_SIZE || effectiveHeight < YT_PLAYER_MIN_SIZE) {
        setShowMinSizeHint(true);
        return;
      }
      setShowMinSizeHint(false);
      useEditorStore.getState().setYouTubePlaying(block.id, true);
    },
    [isUnavailable, effectiveWidth, effectiveHeight, block.id],
  );

  const handleClosePlayer = useCallback(
    (event: ReactMouseEvent) => {
      event.stopPropagation();
      event.preventDefault();
      useEditorStore.getState().setYouTubePlaying(block.id, false);
    },
    [block.id],
  );

  // ── Ресайз с сохранением пропорций и Shift-override ─────────────────────
  const handleResizeStart = useCallback(
    (event: ReactPointerEvent, handle: ResizeHandle) => {
      if (readOnly) return;
      event.preventDefault();
      event.stopPropagation();

      const target = event.currentTarget as HTMLElement & {
        setPointerCapture?: (id: number) => void;
      };
      try {
        target.setPointerCapture?.(event.pointerId);
      } catch {
        // jsdom / synthetic events may not implement pointer capture
      }

      const startX = event.clientX;
      const startY = event.clientY;
      const startWidth = effectiveWidth;
      const startHeight = effectiveHeight;
      const startPosition = { ...block.position };
      const zoom = reactFlow.getZoom() || 1;
      const playingAtStart = isPlaying;
      const activeAspect = aspectRatio;
      const activeHandle = handle;

      // Последние рассчитанные размеры: состояние React к моменту pointerup
      // может быть ещё не обновлено, поэтому фиксируем их в ref.
      const latest = {
        width: startWidth,
        height: startHeight,
        x: startPosition.x,
        y: startPosition.y,
      };

      const store = useEditorStore.getState();
      store.beginHistoryTransaction?.();

      const applyConstraints = (
        rawWidth: number,
        rawHeight: number,
        lockAspect: boolean,
      ): { width: number; height: number } => {
        const minSize = playingAtStart ? YT_PLAYER_MIN_SIZE : 1;
        const minWidth = playingAtStart ? Math.max(minSize, YT_PLAYER_MIN_SIZE) : YT_MIN_WIDTH;
        const maxWidth = YT_MAX_WIDTH;
        const maxHeight = Math.round(YT_MAX_WIDTH / activeAspect);

        if (lockAspect) {
          let width = clamp(rawWidth, minWidth, maxWidth);
          let height = width / activeAspect;
          if (height < minSize) {
            height = minSize;
            width = height * activeAspect;
          }
          if (height > maxHeight) {
            height = maxHeight;
            width = height * activeAspect;
          }
          // Округляем пару так, чтобы пропорция сохранялась максимально точно.
          width = Math.round(width);
          height = Math.round(width / activeAspect);
          if (height < minSize) height = Math.ceil(minSize);
          return { width, height };
        }

        const width = clamp(rawWidth, minWidth, maxWidth);
        const height = clamp(rawHeight, minSize, maxHeight);
        return { width: Math.round(width), height: Math.round(height) };
      };

      const onMove = (moveEvent: PointerEvent): void => {
        const dx = (moveEvent.clientX - startX) / zoom;
        const dy = (moveEvent.clientY - startY) / zoom;
        // По умолчанию пропорции заблокированы; Shift временно снимает lock.
        const lockAspect = !moveEvent.shiftKey;

        let rawWidth = startWidth;
        let rawHeight = startHeight;

        switch (activeHandle) {
          case 'se':
            rawWidth = startWidth + dx;
            rawHeight = startHeight + dy;
            break;
          case 'sw':
            rawWidth = startWidth - dx;
            rawHeight = startHeight + dy;
            break;
          case 'ne':
            rawWidth = startWidth + dx;
            rawHeight = startHeight - dy;
            break;
          case 'nw':
            rawWidth = startWidth - dx;
            rawHeight = startHeight - dy;
            break;
          case 'e':
            rawWidth = startWidth + dx;
            rawHeight = startHeight;
            break;
          case 'w':
            rawWidth = startWidth - dx;
            rawHeight = startHeight;
            break;
          case 's':
            rawWidth = startWidth;
            rawHeight = startHeight + dy;
            break;
          case 'n':
            rawWidth = startWidth;
            rawHeight = startHeight - dy;
            break;
        }

        const constrained = applyConstraints(rawWidth, rawHeight, lockAspect);
        const affectsLeft =
          activeHandle === 'w' || activeHandle === 'nw' || activeHandle === 'sw';
        const affectsTop =
          activeHandle === 'n' || activeHandle === 'nw' || activeHandle === 'ne';

        // Опорная точка (противоположный угол/сторона) остаётся на месте.
        const nextX = affectsLeft
          ? startPosition.x + (startWidth - constrained.width)
          : startPosition.x;
        const nextY = affectsTop
          ? startPosition.y + (startHeight - constrained.height)
          : startPosition.y;

        latest.width = constrained.width;
        latest.height = constrained.height;
        latest.x = Math.round(nextX);
        latest.y = Math.round(nextY);

        setLiveWidth(constrained.width);
        setLiveHeight(constrained.height);
      };

      const detach = (): void => {
        window.removeEventListener('pointermove', onMove as EventListener);
        window.removeEventListener('pointerup', onUp as EventListener);
        window.removeEventListener('pointercancel', onCancel as EventListener);
      };

      const onUp = (): void => {
        detach();
        setLiveWidth(null);
        setLiveHeight(null);

        const { width, height, x, y } = latest;
        const currentStore = useEditorStore.getState();
        const currentBlock = currentStore.document.blocks.find(
          (b) => b.id === block.id,
        ) as YoutubeBlock | undefined;
        const currentData = currentBlock?.data ?? block.data;
        currentStore.updateBlockData(block.id, {
          ...currentData,
          width,
          height,
        });
        const positionChanged =
          x !== block.position.x || y !== block.position.y;
        if (positionChanged) {
          currentStore.setBlockPositions([{ id: block.id, x, y }]);
        }
        if (lessonId != null) {
          saveBlockLayout(lessonId, block.id, { x, y, width, height });
        }
        currentStore.commitHistoryTransaction?.();
      };

      const onCancel = (): void => {
        detach();
        setLiveWidth(null);
        setLiveHeight(null);
        useEditorStore.getState().commitHistoryTransaction?.();
      };

      window.addEventListener('pointermove', onMove as EventListener);
      window.addEventListener('pointerup', onUp as EventListener);
      window.addEventListener('pointercancel', onCancel as EventListener);
    },
    [
      readOnly,
      effectiveWidth,
      effectiveHeight,
      block,
      lessonId,
      reactFlow,
      aspectRatio,
      isPlaying,
    ],
  );

  const renderResizeHandles = (): ReactNode =>
    !readOnly && isSelected
      ? RESIZE_HANDLES.map(({ handle, style }) => (
          <Box
            key={handle}
            className="nodrag nopan react-flow__resize-control"
            role="separator"
            aria-label={`Изменить размер: ${handle}`}
            data-testid={`youtube-resize-handle-${handle}`}
            onPointerDown={(e) => handleResizeStart(e, handle)}
            sx={{
              position: 'absolute',
              zIndex: 10,
              width: 14,
              height: 14,
              borderRadius: '50%',
              cursor: `${handle}-resize`,
              bgcolor: 'background.paper',
              border: '2px solid',
              borderColor: 'primary.main',
              boxShadow: 1,
              touchAction: 'none',
              '&:hover': {
                bgcolor: 'primary.main',
                borderColor: 'primary.dark',
                transform: 'scale(1.2)',
              },
            }}
            style={style}
          />
        ))
      : null;

  const renderDeleteButton = (): ReactNode =>
    isSelected && !readOnly ? (
      <Tooltip title="Удалить блок">
        <IconButton
          className="nodrag nopan"
          aria-label="Удалить YouTube блок"
          data-testid="youtube-delete-button"
          type="button"
          size="small"
          onPointerDown={stopPointerPropagation}
          onMouseDown={stopPointerPropagation}
          onClick={handleDelete}
          sx={{
            position: 'absolute',
            top: 8,
            left: isPlaying ? 8 : undefined,
            right: isPlaying ? undefined : 8,
            zIndex: 12,
            bgcolor: 'background.paper',
            '&:hover': { bgcolor: 'error.light' },
            color: 'error.main',
          }}
        >
          <DeleteIcon fontSize="small" />
        </IconButton>
      </Tooltip>
    ) : null;

  const renderCloseButton = (): ReactNode =>
    isPlaying ? (
      <Tooltip title="Закрыть плеер">
        <IconButton
          className="nodrag nopan"
          aria-label="Закрыть плеер"
          data-testid="youtube-player-close"
          type="button"
          size="small"
          onPointerDown={stopPointerPropagation}
          onMouseDown={stopPointerPropagation}
          onClick={handleClosePlayer}
          sx={{
            position: 'absolute',
            top: 8,
            right: 8,
            zIndex: 12,
            bgcolor: 'background.paper',
            color: 'text.primary',
            '&:hover': { bgcolor: 'action.hover' },
          }}
        >
          <CloseIcon fontSize="small" />
        </IconButton>
      </Tooltip>
    ) : null;

  const playerTooSmallPlaceholder = (
    <Box
      data-testid="youtube-player-too-small"
      sx={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        p: 1,
        bgcolor: 'grey.900',
        color: 'grey.300',
        textAlign: 'center',
      }}
    >
      <Typography variant="body2">Увеличьте блок</Typography>
    </Box>
  );

  return (
    <Box
      data-block-id={block.id}
      data-testid="youtube-block-container"
      data-canvas-block="youtube"
      data-selected={isSelected ? 'true' : 'false'}
      data-playing={isPlaying ? 'true' : 'false'}
      data-unavailable={(readOnly ? readOnlyUnavailable : isUnavailable) ? 'true' : 'false'}
      data-readonly={readOnly ? 'true' : 'false'}
      style={{
        width: effectiveWidth,
        height: effectiveHeight,
        // Активный плеер поднимается над соседними блоками. Инлайн-style
        // также проверяем в DOM-тестах; React Flow node обновляется выше.
        zIndex: isPlaying ? YT_PLAYER_Z_INDEX : undefined,
      }}
      sx={{
        position: 'relative',
        minWidth: isPlaying ? YT_PLAYER_MIN_SIZE : YT_MIN_WIDTH,
        maxWidth: YT_MAX_WIDTH,
        borderRadius: 2,
        border: isSelected ? '2px solid' : '1px solid',
        borderColor: isSelected ? 'primary.main' : 'divider',
        boxShadow: isSelected ? 3 : 1,
        backgroundColor: 'action.hover',
        boxSizing: 'content-box',
        // Контейнер не является fixed/portal: transform холста (zoom/pan)
        // наследуется от React Flow node в обоих режимах.
      }}
    >
      <Box
        sx={{
          position: 'absolute',
          inset: 0,
          borderRadius: 2,
          overflow: 'hidden',
          bgcolor: 'action.hover',
        }}
      >
        {readOnly ? (
          <YouTubeReadOnlyFrame block={block} fill />
        ) : isPlaying ? (
          playerTooSmall ? (
            playerTooSmallPlaceholder
          ) : (
            <Box
              data-testid="youtube-player"
              className="nodrag nopan"
              onPointerDown={stopPointerPropagation}
              onMouseDown={stopPointerPropagation}
              onClick={data.controls === false ? handleClosePlayer : undefined}
              sx={{ position: 'absolute', inset: 0 }}
            >
              {embedSrc ? (
                <>
                  <Box
                    component="iframe"
                    className="nodrag nopan"
                    data-testid="youtube-iframe"
                    title={title || 'YouTube видео'}
                    src={embedSrc}
                    allow={buildYouTubeIframeAllow(data.allowFullscreen ?? true)}
                    referrerPolicy="strict-origin-when-cross-origin"
                    style={{
                      position: 'absolute',
                      inset: 0,
                      width: '100%',
                      height: '100%',
                      border: 0,
                      display: 'block',
                      pointerEvents: data.controls === false ? 'none' : 'auto',
                    }}
                  />
                  {data.controls === false && (
                    <Box
                      component="button"
                      type="button"
                      data-testid="youtube-player-overlay"
                      className="nodrag nopan"
                      aria-label="Остановить видео"
                      onPointerDown={stopPointerPropagation}
                      onMouseDown={stopPointerPropagation}
                      onClick={handleClosePlayer}
                      sx={{
                        position: 'absolute',
                        inset: 0,
                        zIndex: 11,
                        m: 0,
                        p: 0,
                        border: 0,
                        background: 'transparent',
                        cursor: 'pointer',
                      }}
                    />
                  )}
                </>
              ) : (
                <Box
                  sx={{
                    width: '100%',
                    height: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    bgcolor: 'grey.900',
                    color: 'grey.400',
                  }}
                >
                  <Typography variant="body2">Видео недоступно</Typography>
                </Box>
              )}
            </Box>
          )
        ) : isUnavailable ? (
          <Box
            data-testid="youtube-unavailable"
            sx={{
              width: '100%',
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'grey.400',
              position: 'relative',
            }}
          >
            <UnavailableIcon
              fontSize="large"
              sx={{ mb: 1, opacity: 0.7 }}
              data-testid="unavailable-icon"
            />
            <Typography variant="body2" sx={{ textAlign: 'center', px: 2 }}>
              Видео недоступно
            </Typography>
            {(title || videoId) && (
              <Typography
                variant="caption"
                sx={{ textAlign: 'center', px: 2, opacity: 0.7 }}
              >
                {title || videoId}
              </Typography>
            )}
          </Box>
        ) : (
          <>
            <Box
              component="img"
              data-testid="youtube-thumbnail"
              src={thumbnailUrl}
              alt={alt}
              onError={handleImageError}
              draggable={false}
              sx={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                display: 'block',
              }}
            />

            {/* Центральная кнопка Play: остальная площадь блока остаётся
                доступной для drag. */}
            <Box
              sx={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                pointerEvents: 'none',
                backgroundColor: 'rgba(0,0,0,0.3)',
              }}
            >
              <IconButton
                data-testid="play-overlay"
                className="nodrag nopan"
                type="button"
                aria-label="Воспроизвести видео"
                onPointerDown={stopPointerPropagation}
                onMouseDown={stopPointerPropagation}
                onClick={handlePlay}
                onDoubleClick={handlePlay}
                sx={{
                  pointerEvents: 'auto',
                  color: 'white',
                  bgcolor: 'rgba(0,0,0,0.45)',
                  width: 64,
                  height: 64,
                  '&:hover': { bgcolor: 'rgba(0,0,0,0.65)' },
                }}
              >
                <PlayIcon sx={{ fontSize: 40 }} />
              </IconButton>
            </Box>

            {showMinSizeHint && (
              <Box
                role="alert"
                data-testid="youtube-min-size-hint"
                sx={{
                  position: 'absolute',
                  left: 8,
                  right: 8,
                  bottom: 8,
                  p: 0.75,
                  borderRadius: 1,
                  bgcolor: 'rgba(0,0,0,0.75)',
                  color: 'common.white',
                  textAlign: 'center',
                }}
              >
                <Typography variant="caption">
                  Увеличьте блок до {YT_PLAYER_MIN_SIZE}×{YT_PLAYER_MIN_SIZE} px
                </Typography>
              </Box>
            )}
          </>
        )}
      </Box>

      {isPlaying && !isUnavailable && renderCloseButton()}

      {renderResizeHandles()}
      {renderDeleteButton()}
    </Box>
  );
});

YouTubeBlockPreview.displayName = 'YouTubeBlockPreview';

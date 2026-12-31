/**
 * YT-4 — YouTube section in the lesson editor sidebar (BlockPalette).
 *
 * Allows users to:
 * - Paste a YouTube URL
 * - Validate via parseYouTubeUrl + GET /api/youtube/verify
 * - Click "Add" to insert a YOUTUBE block at the end of the document
 * - Drag the verified block onto the canvas
 */

import { useState, useCallback, useRef, useEffect, type DragEvent, type ChangeEvent } from 'react';
import type { ReactElement } from 'react';
import {
  Box,
  Button,
  TextField,
  InputAdornment,
  CircularProgress,
  Tooltip,
  IconButton,
} from '@mui/material';
import { SmartDisplay as YoutubeIcon } from '@mui/icons-material';
import { useEditorStore } from '../../model/editorStore';
import { useLessonEditorContext } from '../../components/LessonEditorContext';
import { parseYoutubeUrl as parseYouTubeUrl, youtubeDimensions } from './youtubeUrl';
import { resolveYouTubeBlock, createDragTransfer, type ResolveResult, ResolveError, getYtErrorMessage } from './resolve';
import { useOptionalNotifier } from '@/app/providers/NotifierProvider';
import {
  computeNewBlockPosition,
  type LayoutableBlock,
} from '@/shared/canvas/layoutNewBlock';
import { defaultBlockSizeForType, loadBlockLayouts } from '../../model/blockLayout';
import type { LessonBlock } from '../../model/types';
import type { ParsedYoutubeUrl } from './youtubeUrl';

type AddState = 'idle' | 'loading' | 'error';

function positiveNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : undefined;
}

/**
 * Existing blocks need their REAL rendered footprint, not a tiny generic
 * fallback: content-driven PDF/IMAGE/TEXT cards have no data.height and can
 * be much taller than FALLBACK_BLOCK_HEIGHT. Priority:
 *   1) persisted/manual layout size (exact),
 *   2) live React Flow node DOM size (flow units, zoom-independent),
 *   3) per-type footprint floor.
 * `data.width/height` is still honoured first inside computeNewBlockPosition.
 */
function toLayoutableBlocks(
  blocks: readonly LessonBlock[],
  targetLessonId: number | string | null | undefined,
): LayoutableBlock[] {
  const layouts =
    targetLessonId != null ? loadBlockLayouts(targetLessonId) : new Map();
  return blocks.map((block) => {
    const layout = layouts.get(block.id);
    const fallback = defaultBlockSizeForType(block.type);

    let domWidth: number | undefined;
    let domHeight: number | undefined;
    if (typeof document !== 'undefined') {
      const rfNode = document.querySelector(
        `.react-flow__node[data-id="${block.id}"]`,
      ) as HTMLElement | null;
      const blockNode = document.querySelector(
        `[data-block-id="${block.id}"]`,
      ) as HTMLElement | null;
      domWidth = positiveNumber(
        Math.max(rfNode?.offsetWidth ?? 0, blockNode?.offsetWidth ?? 0),
      );
      domHeight = positiveNumber(
        Math.max(rfNode?.offsetHeight ?? 0, blockNode?.offsetHeight ?? 0),
      );
    }

    return {
      position: block.position,
      data: block.data,
      size: {
        width:
          positiveNumber(layout?.width) ?? domWidth ?? fallback.width,
        height:
          positiveNumber(layout?.height) ?? domHeight ?? fallback.height,
      },
    };
  });
}

interface YouTubeSectionProps {
  /** Optional: called when a block is successfully added (for analytics, etc.) */
  onBlockAdded?: (blockId: string) => void;
}

export function YouTubeSection({ onBlockAdded }: YouTubeSectionProps): ReactElement {
  const { disabled, lessonId } = useLessonEditorContext();
  const notifier = useOptionalNotifier();

  const [url, setUrl] = useState('');
  const [addState, setAddState] = useState<AddState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [parsedUrl, setParsedUrl] = useState<ParsedYoutubeUrl | null>(null);
  const [lastResolve, setLastResolve] = useState<ResolveResult | null>(null);

  // Refs for double-click protection and race condition handling
  const resolveAbortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  // Track mounted state
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      resolveAbortRef.current?.abort();
    };
  }, []);

  // Reset error when user starts typing
  const handleUrlChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setUrl(value);
    setError((prev) => (prev ? null : prev));
    // Clear parsed state if URL becomes invalid
    const parsed = parseYouTubeUrl(value);
    setParsedUrl(parsed);
  }, []);

  // Validate URL on blur (optional, for early feedback)
  const handleUrlBlur = useCallback(() => {
    if (url.trim() && !parsedUrl) {
      setError(getYtErrorMessage('INVALID_URL'));
    }
  }, [url, parsedUrl]);

  const handleAddClick = useCallback(async () => {
    if (addState === 'loading' || disabled) return;
    if (!url.trim()) {
      setError(getYtErrorMessage('INVALID_URL'));
      return;
    }

    // Cancel any in-flight resolve
    if (resolveAbortRef.current) {
      resolveAbortRef.current.abort();
    }
    resolveAbortRef.current = new AbortController();

    setAddState('loading');
    setError(null);

    try {
      const result = await resolveYouTubeBlock(url, { signal: resolveAbortRef.current.signal });
      if (!mountedRef.current) return;

      // Read the LATEST store state after the async resolve — all block
      // types (including PDF, IMAGE, TEXT, other YOUTUBE) define the bottom
      // boundary, not only YouTube blocks.
      const store = useEditorStore.getState();
      const latestBlocks = store.document.blocks;
      const { selectedBlockId, insertBlockAt, selectBlock } = store;
      let at = latestBlocks.length;
      // Insert after selection if exists
      if (selectedBlockId) {
        const index = latestBlocks.findIndex((b) => b.id === selectedBlockId);
        if (index >= 0) at = index + 1;
      }

      const dimensions = youtubeDimensions(result.parsed.aspectRatio);
      const position = computeNewBlockPosition(
        toLayoutableBlocks(latestBlocks, lessonId),
        dimensions,
      );
      const blockId = insertBlockAt('YOUTUBE', at);
      if (blockId) {
        // Update the block with verified data
        useEditorStore.getState().updateBlockData(blockId, {
          url: url.trim(),
          videoId: result.parsed.videoId,
          title: result.verifyResponse.title?.trim() || result.parsed.videoId,
          ...(result.parsed.startTime > 0 ? { startTime: result.parsed.startTime } : {}),
          aspectRatio: result.parsed.aspectRatio,
          width: dimensions.width,
          height: dimensions.height,
          controls: true,
          allowFullscreen: true,
          ...(typeof result.verifyResponse.embeddable === 'boolean'
            ? { embeddable: result.verifyResponse.embeddable }
            : {}),
        });

        // Persist canonical Document AST position below every existing block.
        useEditorStore
          .getState()
          .setBlockPositions?.([{ id: blockId, x: position.x, y: position.y }]);

        // Select the new block using store action
        selectBlock?.(blockId);

        // Clear input and reset state
        setUrl('');
        setParsedUrl(null);
        setLastResolve(result);
        setAddState('idle');
        onBlockAdded?.(blockId);
      } else {
        throw new Error('Failed to create block');
      }
    } catch (err) {
      if (!mountedRef.current) return;

      if (err instanceof ResolveError) {
        setError(err.message);
      } else if (err instanceof Error && err.name === 'AbortError') {
        // Ignore aborted requests
        return;
      } else {
        setError('Не удалось добавить видео. Попробуйте снова.');
        notifier?.notifyError('Не удалось добавить видео. Попробуйте снова.');
      }
      setAddState('error');
    }
  }, [url, addState, disabled, onBlockAdded, notifier, lessonId]);

  // Drag start handler for drag-and-drop to canvas
  const handleDragStart = useCallback((e: DragEvent<HTMLDivElement>) => {
    if (!lastResolve) return;

    const { mime, data } = createDragTransfer(lastResolve.payload);
    e.dataTransfer.setData(mime, data);
    e.dataTransfer.effectAllowed = 'copy';
    // Visual feedback
    e.currentTarget.style.opacity = '0.5';
  }, [lastResolve]);

  const handleDragEnd = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.currentTarget.style.opacity = '1';
  }, []);

  const canDrag = lastResolve !== null;

  return (
    <Box
      component="section"
      aria-labelledby="youtube-section-title"
      sx={{
        display: 'flex',
        flexDirection: 'column',
        gap: 1.5,
        p: 1.5,
        borderRadius: 2,
        border: '1px solid',
        borderColor: 'divider',
        backgroundColor: 'background.paper',
      }}
    >
      <Box
        component="h3"
        id="youtube-section-title"
        sx={{
          fontSize: 14,
          fontWeight: 600,
          color: 'text.primary',
          display: 'flex',
          alignItems: 'center',
          gap: 0.75,
        }}
      >
        <YoutubeIcon fontSize="small" color="action" />
        <span>YouTube</span>
      </Box>

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        <TextField
          size="small"
          fullWidth
          value={url}
          onChange={handleUrlChange}
          onBlur={handleUrlBlur}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleAddClick();
            }
          }}
          placeholder="https://www.youtube.com/watch?v=..."
          aria-label="YouTube URL"
          disabled={addState === 'loading' || disabled}
          error={error != null}
          helperText={error ?? (parsedUrl ? 'Видео распознано. Нажмите «Добавить» или перетащите на холст.' : '')}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <YoutubeIcon fontSize="small" color="action" sx={{ mr: 0.5 }} />
              </InputAdornment>
            ),
            endAdornment: canDrag && (
              <InputAdornment position="end">
                <Tooltip title="Перетащите на холст для добавления">
                  <IconButton
                    component="div"
                    draggable={true}
                    onDragStart={handleDragStart}
                    onDragEnd={handleDragEnd}
                    aria-label="Перетащить видео на холст"
                    tabIndex={0}
                    sx={{ opacity: 0.7 }}
                  >
                    <YoutubeIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </InputAdornment>
            ),
          }}
        />

        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <Button
            size="small"
            variant="contained"
            onClick={handleAddClick}
            disabled={addState === 'loading' || disabled || url.trim().length === 0}
            startIcon={addState === 'loading' ? <CircularProgress size={16} color="inherit" /> : null}
          >
            {addState === 'loading' ? 'Добавляю…' : 'Добавить'}
          </Button>

          {parsedUrl && addState !== 'loading' && (
            <Tooltip title="Перетащите на холст для добавления">
              <Box
                component="div"
                draggable={true}
                onDragStart={handleDragStart}
                onDragEnd={handleDragEnd}
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 36,
                  height: 36,
                  borderRadius: 1,
                  border: '1px dashed',
                  borderColor: 'divider',
                  cursor: 'grab',
                  color: 'text.secondary',
                  transition: 'background-color 0.15s',
                  '&:hover': { backgroundColor: 'action.hover' },
                  '&:active': { cursor: 'grabbing' },
                }}
                aria-label="Перетащить видео на холст"
                tabIndex={0}
                role="button"
              >
                <YoutubeIcon fontSize="medium" />
              </Box>
            </Tooltip>
          )}
        </Box>
      </Box>
    </Box>
  );
}

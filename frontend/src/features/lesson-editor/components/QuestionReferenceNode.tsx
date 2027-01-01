import { memo, useContext, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { Box, IconButton, Tooltip } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { DeleteOutline as DeleteIcon } from '@mui/icons-material';
import type { Node, NodeProps } from '@xyflow/react';
import { useUpdateNodeInternals } from '@xyflow/react';
import { loadBlockLayouts, saveBlockLayout } from '../model/blockLayout';
import { useCanvasZoom } from './CanvasVisiblePaneContext';
import {
  clampQuestionReferenceScale,
  computeQuestionReferenceScale,
  scaleQuestionReferenceSize,
} from '../blocks/question-reference/questionReferenceScale';
import {
  useEditorBlock,
  useEditorReadOnly,
  useEditorStore,
} from '../model/editorStore';
import { useCanvasTool, useCanvasTemporaryPan } from '../model/canvasTool';
import type { QuestionReferenceBlock } from '../model/types';
import { QuestionReferenceCard } from '../blocks/question-reference/QuestionReferenceBlock';
import { LessonEditorContext } from './LessonEditorContext';
import type { CanvasNodeData } from '../model/canvasAdapter';
import { useQuestion } from '../../content-studio/questions/hooks/useQuestions';
import { usePdfCardStateOptional } from './PdfCardStateContext';

/**
 * Canvas QUESTION_REFERENCE node — thin React Flow container.
 * Fetches block via useEditorBlock, delegates rendering to QuestionReferenceCard.
 * No API calls here — all data fetching happens in QuestionReferenceCard.
 */

function positiveNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

function QuestionReferenceNodeInner({
  data,
  width: nodeWidth,
  height: nodeHeight,
}: NodeProps<Node<CanvasNodeData>>): ReactNode {
  const theme = useTheme();
  const blockId = data.kind === 'question_reference' ? (data.blockId ?? null) : null;
  const block = useEditorBlock(blockId) as QuestionReferenceBlock | undefined;
  const storeReadOnly = useEditorReadOnly();
  // The editor context carries the authoritative read-only state (it is
  // computed during render from `lesson.status`); the store flag is set in an
  // effect and therefore lags by one render. The context wins inside the
  // editor — the node's affordances must follow the CURRENT lesson state
  // (an archived lesson hides the delete button immediately).
  const lessonEditorCtx = useContext(LessonEditorContext);
  const lessonId = lessonEditorCtx?.lessonId ?? null;
  const readOnly = lessonEditorCtx ? lessonEditorCtx.readOnly || storeReadOnly : storeReadOnly;
  const tool = useCanvasTool();
  const temporaryPan = useCanvasTemporaryPan();
  const zoom = useCanvasZoom() ?? 1;
  const [hovered, setHovered] = useState(false);
  const { data: question } = useQuestion(block?.data.questionId ?? null);
  const pdfState = usePdfCardStateOptional(block?.id ?? '');
  const selected = useEditorStore((s) => blockId != null && s.selectedBlockIds.includes(blockId));
  const updateNodeInternals = useUpdateNodeInternals();

  // ── Proportional resize (scale the whole card as one visual unit) ────────
  const [customScale, setCustomScale] = useState<number>(() => {
    if (lessonId == null || blockId == null) return 1;
    const stored = loadBlockLayouts(lessonId).get(blockId);
    const scale = positiveNumber(stored?.scale);
    return scale != null ? clampQuestionReferenceScale(scale) : 1;
  });
  const [baseWidth, setBaseWidth] = useState<number | null>(() => {
    if (lessonId == null || blockId == null) return null;
    return positiveNumber(loadBlockLayouts(lessonId).get(blockId)?.baseWidth);
  });
  const [liveScale, setLiveScale] = useState<number | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(() => {
    if (lessonId == null || blockId == null) return null;
    const stored = loadBlockLayouts(lessonId).get(blockId);
    const width = positiveNumber(stored?.width);
    const height = positiveNumber(stored?.height);
    const scale = positiveNumber(stored?.scale) ?? 1;
    if (width == null || height == null) return null;
    return { width: width / scale, height: height / scale };
  });
  const innerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (lessonId == null || blockId == null) {
      setCustomScale(1);
      setBaseWidth(null);
      setNaturalSize(null);
      setLiveScale(null);
      return;
    }
    const stored = loadBlockLayouts(lessonId).get(blockId);
    const storedScale = positiveNumber(stored?.scale);
    const storedWidth = positiveNumber(stored?.width);
    const storedHeight = positiveNumber(stored?.height);
    const denominator = storedScale ?? 1;
    setCustomScale(storedScale != null ? clampQuestionReferenceScale(storedScale) : 1);
    setBaseWidth(positiveNumber(stored?.baseWidth));
    setNaturalSize(
      storedWidth != null && storedHeight != null
        ? { width: storedWidth / denominator, height: storedHeight / denominator }
        : null,
    );
    setLiveScale(null);
  }, [lessonId, blockId]);

  useEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    let cancelled = false;
    const measure = (): void => {
      if (cancelled) return;
      const width = el.offsetWidth;
      const height = el.offsetHeight;
      if (width <= 0 || height <= 0) return;
      setNaturalSize((prev) =>
        prev != null && Math.abs(prev.width - width) < 0.5 && Math.abs(prev.height - height) < 0.5
          ? prev
          : { width, height },
      );
    };
    measure();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(el);
    window.addEventListener('resize', measure);
    if (typeof document !== 'undefined' && 'fonts' in document) {
      void document.fonts.ready.then(measure).catch(() => undefined);
    }
    return () => {
      cancelled = true;
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [blockId, baseWidth]);

  const version = question?.currentVersion ?? question?.publishedVersion;
  const isInteractivePdf = version?.questionType === 'INTERACTIVE_PDF' && question?.exerciseId != null;

  // Keep the React Flow node measured width in sync with the painted card
  // (minWidth: 768 for interactive PDF so the audio header/player fit inside
  // the node border). Re-measure on mount and whenever the PDF/interactive
  // flag changes.
  useEffect(() => {
    if (blockId) {
      const raf = requestAnimationFrame(() => {
        updateNodeInternals(blockId);
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [blockId, updateNodeInternals, isInteractivePdf]);

  if (block == null || block.type !== 'QUESTION_REFERENCE') return null;
  const isInteractiveImage = version?.questionType === 'INTERACTIVE_IMAGE' && question?.exerciseId != null;
  const isSentenceBuilder = version?.questionType === 'SENTENCE_BUILDER';

  const idleHoverOutline = alpha(theme.palette.text.primary, theme.palette.mode === 'dark' ? 0.35 : 0.25);

  // Interactive PDF is now a normal question-reference node: no overlay
  // anchor, no portal — QuestionReferenceCard renders InteractivePdfCard
  // inline so its height participates in the canvas/document flow and it
  // cannot overlap neighbouring blocks.

  // Interactive Image (Phase 9 M4): same anchor pattern, own anchor attribute.
  if (isInteractiveImage) {
    const pinned = pdfState?.pinned ?? false;
    if (pinned) {
      return (
        <Box
          data-block-id={block.id}
          data-canvas-block="question-reference"
          data-interactive-image-anchor={block.id}
          sx={{ width: 2, height: 2, opacity: 0, pointerEvents: 'none', overflow: 'hidden' }}
        />
      );
    }
    return (
      <Box
        data-block-id={block.id}
        data-canvas-block="question-reference"
        data-interactive-image-anchor={block.id}
        sx={{ minWidth: 260, maxWidth: 420, minHeight: 32, pointerEvents: 'none' }}
      />
    );
  }

  // SENTENCE_BUILDER pinned: same pattern as PDF — card lives in dedicated pinned area outside ReactFlow, centered y:24
  // Drag is blocked because visible card is outside canvas; hidden placeholder keeps node identity.
  if (isSentenceBuilder) {
    const pinned = pdfState?.pinned ?? false;
    if (pinned) {
      return (
        <Box
          data-block-id={block.id}
          data-canvas-block="question-reference"
          data-sentence-builder-anchor={block.id}
          sx={{ width: 2, height: 2, opacity: 0, pointerEvents: 'none', overflow: 'hidden' }}
        />
      );
    }
  }

  // ── Proportional scale state for the rendered text card ──────────────────
  const effectiveScale = liveScale ?? customScale;
  const fallbackBaseWidth = positiveNumber(nodeWidth) != null
    ? (nodeWidth as number) / (effectiveScale > 0 ? effectiveScale : 1)
    : 860;
  const fallbackBaseHeight = positiveNumber(nodeHeight) != null
    ? (nodeHeight as number) / (effectiveScale > 0 ? effectiveScale : 1)
    : 400;
  const activeBaseWidth = baseWidth ?? naturalSize?.width ?? fallbackBaseWidth;
  const activeBaseHeight = naturalSize?.height ?? fallbackBaseHeight;
  const hasCustomSize = baseWidth != null || customScale !== 1 || liveScale != null;
  const scaledSize = scaleQuestionReferenceSize(activeBaseWidth, activeBaseHeight, effectiveScale);
  const resizable = !readOnly && !isInteractivePdf && tool === 'select' && !temporaryPan;

  const startQuestionResize = (event: ReactPointerEvent<HTMLElement>): void => {
    if (!resizable) return;
    event.preventDefault();
    event.stopPropagation();
    const target = event.currentTarget as HTMLElement & {
      setPointerCapture?: (id: number) => void;
    };
    try {
      target.setPointerCapture?.(event.pointerId);
    } catch {
      /* jsdom / synthetic events may not implement pointer capture */
    }

    const startScale = effectiveScale;
    const startBaseWidth = activeBaseWidth;
    const startBaseHeight = activeBaseHeight;
    const startWidth = startBaseWidth * startScale;
    const startHeight = startBaseHeight * startScale;
    const startX = event.clientX;
    const startY = event.clientY;
    const zoomSafe = zoom > 0 && Number.isFinite(zoom) ? zoom : 1;
    const initialBaseWidth = baseWidth;
    const initialNaturalSize = naturalSize;
    let latestScale = startScale;
    let moved = false;

    const store = useEditorStore.getState();
    store.beginHistoryTransaction?.();

    const onMove = (moveEvent: PointerEvent): void => {
      const dx = (moveEvent.clientX - startX) / zoomSafe;
      const dy = (moveEvent.clientY - startY) / zoomSafe;
      if (dx === 0 && dy === 0) return;
      moved = true;
      const nextScale = computeQuestionReferenceScale({
        startScale,
        startWidth,
        startHeight,
        baseWidth: startBaseWidth,
        baseHeight: startBaseHeight,
        dx,
        dy,
      });
      latestScale = nextScale;
      setBaseWidth(startBaseWidth);
      setNaturalSize({ width: startBaseWidth, height: startBaseHeight });
      setLiveScale(nextScale);
    };

    const detach = (): void => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };

    const onUp = (): void => {
      detach();
      if (!moved) {
        setLiveScale(null);
        setBaseWidth(initialBaseWidth);
        setNaturalSize(initialNaturalSize);
        store.commitHistoryTransaction?.();
        return;
      }
      const finalScale = clampQuestionReferenceScale(latestScale);
      setLiveScale(null);
      setCustomScale(finalScale);
      setBaseWidth(startBaseWidth);
      setNaturalSize({ width: startBaseWidth, height: startBaseHeight });

      const size = scaleQuestionReferenceSize(startBaseWidth, startBaseHeight, finalScale);
      const commit = {
        blockId: block.id,
        x: block.position.x,
        y: block.position.y,
        width: size.width,
        height: size.height,
        scale: finalScale,
        baseWidth: startBaseWidth,
      };
      const onCommit =
        data.kind === 'question_reference' ? data.onQuestionReferenceResize : undefined;
      if (typeof onCommit === 'function') {
        onCommit(commit);
      } else if (lessonId != null) {
        const existing = loadBlockLayouts(lessonId).get(block.id);
        saveBlockLayout(lessonId, block.id, {
          ...(existing ?? { x: block.position.x, y: block.position.y }),
          ...commit,
        });
      }
      store.commitHistoryTransaction?.();
      if (blockId) {
        requestAnimationFrame(() => updateNodeInternals(blockId));
      }
    };

    const onCancel = (): void => {
      detach();
      setLiveScale(null);
      setBaseWidth(initialBaseWidth);
      setNaturalSize(initialNaturalSize);
      store.commitHistoryTransaction?.();
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  };

  return (
    <Box
      data-block-id={block.id}
      data-canvas-block="question-reference"
      data-question-reference-scale={!isInteractivePdf ? effectiveScale : undefined}
      data-question-reference-scaled={!isInteractivePdf && hasCustomSize ? 'true' : undefined}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={
        !isInteractivePdf && hasCustomSize
          ? { width: scaledSize.width, height: scaledSize.height }
          : undefined
      }
      sx={{
        position: 'relative',
        width: isInteractivePdf ? 768 : undefined,
        minWidth: isInteractivePdf ? 768 : undefined,
        maxWidth: 'none',
        py: isInteractivePdf ? 1 : undefined,
        boxSizing: 'border-box',
        borderRadius: 1,
        outline: '1px solid',
        outlineColor: selected ? theme.palette.primary.main : hovered ? idleHoverOutline : 'transparent',
        outlineOffset: 2,
        cursor: tool === 'select' && !temporaryPan ? 'grab' : 'default',
        transition: 'outline-color 120ms ease',
        '& .block-delete-button': { opacity: hovered ? 1 : undefined },
      }}
    >
      {isInteractivePdf ? (
        <QuestionReferenceCard block={block} />
      ) : (
        <Box
          ref={innerRef}
          data-testid="question-reference-scaled-content"
          style={
            hasCustomSize
              ? {
                  width: activeBaseWidth,
                  transform: `scale(${effectiveScale})`,
                  transformOrigin: 'top left',
                }
              : undefined
          }
          sx={{ display: 'inline-block', verticalAlign: 'top', maxWidth: 'none' }}
        >
          <QuestionReferenceCard block={block} widthOverride={baseWidth ?? undefined} />
        </Box>
      )}
      {resizable && (selected || hovered) && (
        <Box
          className="nodrag nopan"
          role="separator"
          aria-label="Изменить размер упражнения"
          data-testid="question-reference-resize-handle"
          onPointerDown={startQuestionResize}
          onMouseDown={(event) => event.stopPropagation()}
          sx={{
            position: 'absolute',
            right: -7,
            bottom: -7,
            zIndex: 4,
            width: 14,
            height: 14,
            borderRadius: '50%',
            border: '2px solid',
            borderColor: 'primary.main',
            bgcolor: 'background.paper',
            boxShadow: 1,
            cursor: 'nwse-resize',
            touchAction: 'none',
            '&:hover': { bgcolor: 'primary.main' },
          }}
        />
      )}
      {!readOnly && (
        <Tooltip title="Удалить">
          <IconButton
            className="block-delete-button"
            size="small"
            aria-label="Удалить"
            onPointerDownCapture={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              useEditorStore.getState().deleteBlock(block.id);
            }}
            sx={{
              position: 'absolute',
              top: -12,
              right: -12,
              zIndex: 2,
              p: 0.4,
              borderRadius: '50%',
              opacity: 0,
              transition: 'opacity 120ms',
              bgcolor: 'background.paper',
              border: '1px solid',
              borderColor: 'divider',
              boxShadow: 1,
              '&:focus-visible': { opacity: 1 },
            }}
          >
            <DeleteIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      )}
    </Box>
  );
}

export const QuestionReferenceNode = memo(QuestionReferenceNodeInner);

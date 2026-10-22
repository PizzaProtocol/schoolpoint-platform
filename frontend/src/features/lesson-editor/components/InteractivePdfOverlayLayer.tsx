import { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useStore } from '@xyflow/react';
import { Box } from '@mui/material';
import { useEditorBlocks, useEditorStore } from '../model/editorStore';
import { useQuestion } from '../../content-studio/questions/hooks/useQuestions';
import { InteractivePdfCard } from '../blocks/question-reference/InteractivePdfCard';
import { InteractiveImageCard } from '../blocks/question-reference/InteractiveImageCard';
import { QuestionReferenceCard } from '../blocks/question-reference/QuestionReferenceBlock';
import { usePdfCardState, usePdfCardStateOptional } from './PdfCardStateContext';
import type { QuestionReferenceBlock } from '../model/types';
import type { ReactFlowState } from '@xyflow/react';

function useViewportTrigger(enabled: boolean) {
  // Subscribe to viewport changes only for anchor-mode & unpinned cards.
  // Pinned cards return stable null so they never rerender on pan/zoom/resize.
  return useStore((s: ReactFlowState) =>
    enabled ? (s as unknown as { viewport: { x: number; y: number; zoom: number } }).viewport : null,
  );
}

function PdfCardWrapper({
  block,
  pinnedAreaEl,
  overlayEl,
}: {
  block: QuestionReferenceBlock;
  pinnedAreaEl: HTMLDivElement | null;
  overlayEl: HTMLDivElement | null;
}): ReactNode {
  const { data: question } = useQuestion(block.data.questionId);
  const version = question?.currentVersion ?? question?.publishedVersion;
  const points = version?.points ?? null;
  const exerciseId = question?.exerciseId ?? null;
  const isInteractivePdf = version?.questionType === 'INTERACTIVE_PDF' && exerciseId != null;
  // Phase 9 M4: same overlay slot for interactive images (shared pin/collapse/drag state).
  const isInteractiveImage = version?.questionType === 'INTERACTIVE_IMAGE' && exerciseId != null;
  const interactiveKind = isInteractivePdf ? 'pdf' : isInteractiveImage ? 'image' : null;
  const anchorAttr = interactiveKind === 'image' ? 'data-interactive-image-anchor' : 'data-interactive-pdf-anchor';

  const { pinned, collapsed, togglePinned, toggleCollapsed, position, positionMode, setPosition } = usePdfCardState(block.id);
  const deleteBlock = useEditorStore((s) => s.deleteBlock);
  // Canonical canvas position (editorStore.document.blocks[].position). Overlay
  // cards are NOT React Flow nodes — a pure x/y commit («Переместить наверх»)
  // never resizes the anchor, so ResizeObserver never fires and the card would
  // stay at the old screen rect while the invisible node moved.
  const blockPos = useEditorStore((s) => {
    const b = s.document.blocks.find((candidate) => candidate.id === block.id);
    return b?.position;
  });
  const handleDelete = useCallback(() => {
    deleteBlock(block.id);
  }, [deleteBlock, block.id]);
  // Pinned cards must not subscribe to viewport — their flex layout is outside ReactFlow
  const viewport = useViewportTrigger(!pinned);
  const viewportRef = useRef(viewport);
  useEffect(() => {
    viewportRef.current = viewport;
  }, [viewport]);
  const cardRef = useRef<HTMLDivElement>(null);
  const [anchorRect, setAnchorRect] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const anchorRectRef = useRef<{ left: number; top: number; width: number; height: number } | null>(null);
  useEffect(() => {
    anchorRectRef.current = anchorRect;
  }, [anchorRect]);
  const isFree = positionMode === 'free' && position != null;
  const [isDragging, setIsDragging] = useState(false);
  const dragStateRef = useRef<{ startX: number; startY: number; originX: number; originY: number } | null>(null);

  // Update anchor rect with shallow compare — prevents extra renders
  const updateAnchorRect = useCallback(() => {
    const anchor = document.querySelector(`[${anchorAttr}="${block.id}"]`) as HTMLElement | null;
    if (!anchor || !overlayEl) return;
    const rect = anchor.getBoundingClientRect();
    const overlayRect = overlayEl.getBoundingClientRect();
    const next = { left: rect.left - overlayRect.left, top: rect.top - overlayRect.top, width: rect.width, height: rect.height };
    const prev = anchorRectRef.current;
    if (prev && prev.left === next.left && prev.top === next.top && prev.width === next.width && prev.height === next.height) return;
    setAnchorRect(next);
  }, [block.id, overlayEl, anchorAttr]);

  // Track anchor only when in anchor mode and not pinned — observer setup (not recreated on viewport pan/zoom)
  useEffect(() => {
    if (pinned || isFree) {
      setAnchorRect(null);
      return;
    }
    if (!overlayEl) return;
    let ro: ResizeObserver | null = null;
    let rafId: number | null = null;
    let onResize: (() => void) | null = null;
    let attempts = 0;
    const MAX_ATTEMPTS = 60; // ~1s at 60fps
    const tryAttach = () => {
      const anchor = document.querySelector(`[${anchorAttr}="${block.id}"]`) as HTMLElement | null;
      if (!anchor) {
        if (attempts++ < MAX_ATTEMPTS) rafId = window.requestAnimationFrame(tryAttach);
        return;
      }
      onResize = updateAnchorRect;
      onResize();
      ro = new ResizeObserver(onResize);
      ro.observe(anchor);
      ro.observe(overlayEl);
      window.addEventListener('resize', onResize);
    };
    tryAttach();
    return () => {
      if (rafId != null) window.cancelAnimationFrame(rafId);
      if (ro) ro.disconnect();
      if (onResize) window.removeEventListener('resize', onResize);
    };
  }, [block.id, pinned, isFree, overlayEl, updateAnchorRect, anchorAttr]);

  // Viewport pan/zoom — recalc anchor offset without recreating observer
  useEffect(() => {
    if (pinned || isFree || !overlayEl) return;
    updateAnchorRect();
  }, [viewport, pinned, isFree, overlayEl, updateAnchorRect]);

  // Follow canonical block.position (commitMoveToTop / setBlockPositions).
  // rAF: React Flow applies node.position on the next paint after the store
  // commit — measuring in the same tick would read the old DOM rect.
  useEffect(() => {
    if (pinned || isFree || !overlayEl) return;
    if (blockPos == null) return;
    let raf = 0;
    raf = window.requestAnimationFrame(() => {
      updateAnchorRect();
    });
    return () => {
      if (raf != null) window.cancelAnimationFrame(raf);
    };
  }, [blockPos?.x, blockPos?.y, pinned, isFree, overlayEl, updateAnchorRect]);

  // Clamp helper — header must remain accessible (uses overlayEl ref, no query)
  const clampPosition = useCallback((x: number, y: number): { x: number; y: number } => {
    const overlay = overlayEl ?? (document.querySelector('[data-testid="interactive-pdf-overlay"]') as HTMLElement | null);
    if (!overlay) return { x, y };
    const overlayRect = overlay.getBoundingClientRect();
    const cardEl = cardRef.current;
    // Fallback dimensions if not yet measured
    const cardWidth = cardEl?.getBoundingClientRect().width ?? 360;
    const headerHeight = 56;
    const minVisible = 80;
    const minX = -cardWidth + minVisible;
    const maxX = overlayRect.width - minVisible;
    const minY = 0;
    const maxY = Math.max(0, overlayRect.height - headerHeight);
    return {
      x: Math.min(Math.max(x, minX), maxX),
      y: Math.min(Math.max(y, minY), maxY),
    };
  }, [overlayEl]);

  const handleHeaderPointerDown = useCallback((e: React.PointerEvent) => {
    if (pinned) return;
    // Only left button / primary pointer
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    // Don't start drag if click is on a button inside header
    if (target?.closest('button')) return;
    e.preventDefault();
    e.stopPropagation();
    const overlay = overlayEl ?? (document.querySelector('[data-testid="interactive-pdf-overlay"]') as HTMLElement | null);
    if (!overlay) return;
    // Determine origin position
    let originX: number;
    let originY: number;
    if (isFree && position) {
      originX = position.x;
      originY = position.y;
    } else if (anchorRect) {
      originX = anchorRect.left;
      originY = anchorRect.top;
    } else {
      // fallback to current card position if measurable
      const cardRect = cardRef.current?.getBoundingClientRect();
      const overlayRect = overlay.getBoundingClientRect();
      if (cardRect) {
        originX = cardRect.left - overlayRect.left;
        originY = cardRect.top - overlayRect.top;
      } else {
        originX = 16;
        originY = 16;
      }
    }
    dragStateRef.current = { startX: e.clientX, startY: e.clientY, originX, originY };
    setIsDragging(true);
    // Capture pointer so we continue receiving moves even outside header
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ignore */ }
  }, [pinned, isFree, position, anchorRect, overlayEl]);

  useEffect(() => {
    if (!isDragging) return;
    const handleMove = (ev: PointerEvent) => {
      const st = dragStateRef.current;
      if (!st) return;
      const dx = ev.clientX - st.startX;
      const dy = ev.clientY - st.startY;
      const raw = { x: st.originX + dx, y: st.originY + dy };
      const clamped = clampPosition(raw.x, raw.y);
      setPosition(clamped);
    };
    const handleUp = (ev: PointerEvent) => {
      dragStateRef.current = null;
      setIsDragging(false);
      try { (ev.target as HTMLElement)?.releasePointerCapture?.(ev.pointerId); } catch { /* ignore */ }
    };
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [isDragging, clampPosition, setPosition]);

  // Re-clamp on overlay resize while in free mode (keeps header accessible)
  useEffect(() => {
    if (!isFree || !position) return;
    const overlay = overlayEl ?? (document.querySelector('[data-testid="interactive-pdf-overlay"]') as HTMLElement | null);
    if (!overlay) return;
    const ro = new ResizeObserver(() => {
      const clamped = clampPosition(position.x, position.y);
      if (clamped.x !== position.x || clamped.y !== position.y) setPosition(clamped);
    });
    ro.observe(overlay);
    return () => ro.disconnect();
  }, [isFree, position, clampPosition, setPosition, overlayEl]);

  if (!interactiveKind || exerciseId == null) return null;

  // Presentation pin for BOTH interactive cards. For the exercise-embedded
  // Interactive PDF this is NOT the standalone Lesson PDF «Переместить наверх»
  // (`commitMoveToTop`): that path moves a `PDF` canvas block's canonical
  // position. Here the canvas object is a `QUESTION_REFERENCE` (activity +
  // question ids) and the PDF lives in the exercise — the card is a
  // presentation overlay (anchor ↔ pinned area). `togglePinned` only flips
  // that placement; it never writes block.position / blockLayout.
  const cardCommonProps = {
    block,
    exerciseId: exerciseId as number,
    points,
    collapsed,
    pinned,
    onToggleCollapsed: toggleCollapsed,
    onTogglePinned: togglePinned,
    onDelete: handleDelete,
    draggable: !pinned,
    dragHandleProps: pinned
      ? undefined
      : {
          onPointerDown: handleHeaderPointerDown,
          style: isDragging ? { cursor: 'grabbing' } : { cursor: 'grab' },
        },
  };

  // Stable element — same React node identity across pinned/unpinned so React preserves state.
  // Portal container switch then becomes a DOM move, not a remount (prevents destroy() on pin toggle).
  const cardElement = interactiveKind === 'image' ? (
    <InteractiveImageCard key={block.id} {...cardCommonProps} />
  ) : (
    <InteractivePdfCard
      key={block.id}
      block={block}
      exerciseId={exerciseId as number}
      points={points}
      collapsed={collapsed}
      pinned={pinned}
      onToggleCollapsed={toggleCollapsed}
      onTogglePinned={togglePinned}
      onDelete={handleDelete}
      draggable={!pinned}
      dragHandleProps={
        pinned
          ? undefined
          : {
              onPointerDown: handleHeaderPointerDown,
              style: isDragging ? { cursor: 'grabbing' } : { cursor: 'grab' },
            }
      }
    />
  );

  // Pinned: portal into dedicated pinned area outside ReactFlow (flex flow, not overlay)
  if (pinned) {
    // Same flex-order contract as SentenceBuilderPinnedWrapper: pinned-area
    // order follows canonical position.y only.
    const pinnedOrder = Math.round(block.position?.y ?? 0);
    const pinnedContent = (
      <Box
        sx={{
          width: '100%',
          p: 1,
          boxSizing: 'border-box',
          display: 'flex',
          pointerEvents: 'auto',
          height: collapsed ? 'auto' : '100%',
          order: pinnedOrder,
        }}
      >
        <Box ref={cardRef as unknown as React.RefObject<HTMLDivElement>} sx={{ flex: 1, minHeight: 0, display: 'flex', width: '100%' }}>
          {cardElement}
        </Box>
      </Box>
    );
    if (pinnedAreaEl) return createPortal(pinnedContent, pinnedAreaEl);
    // Fallback until pinnedAreaEl ready — portal to overlayEl if available so lifecycle stays portal-based
    if (overlayEl) {
      return createPortal(
        <Box sx={{ position: 'absolute', top: 8, left: 8, right: 8, display: 'flex', pointerEvents: 'none', zIndex: 1 }}>
          <Box sx={{ flex: 1, display: 'flex', pointerEvents: 'auto', width: '100%' }}>{pinnedContent}</Box>
        </Box>,
        overlayEl,
      );
    }
    return (
      <Box sx={{ position: 'absolute', top: 8, left: 8, right: 8, display: 'flex', pointerEvents: 'none', zIndex: 1 }}>
        <Box sx={{ flex: 1, display: 'flex', pointerEvents: 'auto', width: '100%' }}>{pinnedContent}</Box>
      </Box>
    );
  }

  // Unpinned: floating compact card — hidden until anchor is found, retry will attach
  let left: number;
  let top: number;
  let visibility: 'visible' | 'hidden' = 'visible';
  if (isFree && position) {
    left = position.x;
    top = position.y;
  } else if (anchorRect) {
    left = anchorRect.left;
    top = anchorRect.top;
  } else {
    left = 0;
    top = 0;
    visibility = 'hidden';
  }

  const unpinnedContent = (
    <Box
      // The canvas measurement channel identifies the PAINTED card by this
      // attribute (`CanvasViewport.measureBlock`) — the React Flow node for
      // an interactive card is only a transparent anchor. Keep both ends in
      // sync with the `[data-interactive-card-id="…"]` query.
      data-interactive-card-id={block.id}
      sx={{
        position: 'absolute',
        left,
        top,
        pointerEvents: 'none',
        visibility,
        zIndex: 1,
      }}
    >
      <Box ref={cardRef as unknown as React.RefObject<HTMLDivElement>} sx={{ pointerEvents: 'auto' }}>
        {cardElement}
      </Box>
    </Box>
  );

  // Portal to overlayEl so pinned <-> unpinned is just a container change, not a remount
  if (overlayEl) return createPortal(unpinnedContent, overlayEl);
  return unpinnedContent;
}

function SentenceBuilderPinnedWrapper({
  block,
  pinnedAreaEl,
}: {
  block: QuestionReferenceBlock;
  pinnedAreaEl: HTMLDivElement | null;
}): ReactNode {
  const { data: question } = useQuestion(block.data.questionId);
  const version = question?.currentVersion ?? question?.publishedVersion;
  const isSentenceBuilder = version?.questionType === 'SENTENCE_BUILDER';
  const pinState = usePdfCardStateOptional(block.id);
  const pinned = pinState?.pinned ?? false;

  if (!isSentenceBuilder || !pinned) return null;

  // Pinned SENTENCE_BUILDER: centered top y:24, width min(640px,92vw), drag blocked (portal outside ReactFlow)
  const cardElement = <QuestionReferenceCard block={block} />;

  // Flex `order` (parent is a column flex container): «Переместить наверх»
  // writes the canonical block.position (y drives the order) — this is the
  // ONLY pinned-area order source. Canvas move and pinned visual order stay
  // coupled through document.blocks[].position, never through a second list
  // sort.
  const pinnedOrder = Math.round(block.position?.y ?? 0);
  const pinnedContent = (
    <Box
      data-sentence-builder-pinned={block.id}
      sx={{
        width: '100%',
        display: 'flex',
        justifyContent: 'center',
        pt: '24px',
        pb: 1,
        px: 1,
        boxSizing: 'border-box',
        pointerEvents: 'auto',
        order: pinnedOrder,
      }}
    >
      <Box sx={{ width: 'min(640px, 92vw)', maxWidth: '100%' }}>{cardElement}</Box>
    </Box>
  );

  if (pinnedAreaEl) return createPortal(pinnedContent, pinnedAreaEl);
  return (
    <Box
      sx={{
        position: 'absolute',
        top: 24,
        left: '50%',
        transform: 'translateX(-50%)',
        width: 'min(640px, 92vw)',
        display: 'flex',
        pointerEvents: 'auto',
        zIndex: 2,
      }}
    >
      {pinnedContent}
    </Box>
  );
}

export function InteractivePdfOverlayLayer({
  pinnedAreaEl,
  overlayEl,
}: {
  pinnedAreaEl: HTMLDivElement | null;
  overlayEl: HTMLDivElement | null;
}): ReactNode {
  const blocks = useEditorBlocks();

  // Document order for the wrapper list — do NOT sort here. Sorting the
  // shared list would also restack unpinned overlay cards (DOM order = z).
  // Pinned-area visual order is driven separately via CSS `order` on the
  // portal children (flex column), keyed by canonical position.y.
  const pdfBlocks = useMemo(
    () => blocks.filter((b): b is QuestionReferenceBlock => b.type === 'QUESTION_REFERENCE'),
    [blocks],
  );

  // Subscribe to nodeLookup size so anchor tracking re-runs when blocks appear; viewport subscription handled per-wrapper
  useStore((s) => (s as unknown as { nodeLookup: Map<string, unknown> }).nodeLookup.size);

  return (
    <>
      {pdfBlocks.map((block) => (
        <PdfCardWrapper key={block.id} block={block} pinnedAreaEl={pinnedAreaEl} overlayEl={overlayEl} />
      ))}
      {pdfBlocks.map((block) => (
        <SentenceBuilderPinnedWrapper key={`sb-${block.id}`} block={block} pinnedAreaEl={pinnedAreaEl} />
      ))}
    </>
  );
}

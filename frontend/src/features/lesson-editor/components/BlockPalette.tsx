import type { ReactNode, MouseEvent } from 'react';
import { useState } from 'react';
import { Box, Tooltip, Typography, Menu, MenuItem } from '@mui/material';
import { getPaletteDefinitions } from '../registry/blockRegistry';
import { useEditorStore } from '../model/editorStore';
import type { LessonBlockType } from '../model/types';
import { useLessonEditorContext } from './LessonEditorContext';
import { requestImagePick } from '../blocks/image/imagePickRequest';
import { requestAudioPick } from '../../../shared/editor/audioPickRequest';
import { requestPdfPick } from '../blocks/pdf/pdfPickRequest';
import { requestEpubPick } from '../blocks/epub/epubPickRequest';
import {
  alignBlocksVertically,
  computeCenteredBlockPlacement,
  computeNewBlockPlacement,
  defaultBlockSizeForType,
  placementFootprintForType,
  documentBlocksToRects,
  findAnchorBlock,
  loadBlockLayouts,
  restackBlocksBelowAnchor,
  saveBlockLayout,
} from '../model/blockLayout';
import { usePdfPanelStore } from '../model/pdfPanelStore';
import { useCanvasViewportCenter, useCanvasVisiblePane } from './CanvasVisiblePaneContext';
import { useBlockMeasurement } from './BlockMeasurementContext';
import { YouTubeSection } from '../blocks/youtube/YouTubeSection';

/**
 * Block palette (toolbar panel). Consumed from the registry — a future
 * per-user toolbar configuration renders here without touching core editor.
 *
 * The palette only issues commands: the store stays the owner of the
 * mutation invariants (MAX_BLOCKS, read-only, stable ids). Insertion target
 * semantics live here: after the selected block when its id exists,
 * otherwise at the end.
 */
export function BlockPalette(): ReactNode {
  const definitions = getPaletteDefinitions();
  const visiblePane = useCanvasVisiblePane();
  const viewportCenter = useCanvasViewportCenter();
  // Optional live measurements. `BlockMeasurementProvider` currently lives
  // inside CanvasViewport, so the sibling palette receives `undefined` in the
  // production tree and `documentBlocksToRects` falls back to the documented
  // conservative floors (escape-cascade still guarantees no overlap). If the
  // provider is lifted above the palette later, the same call automatically
  // reserves the real rendered footprints instead.
  const measureBlock = useBlockMeasurement();
  const { disabled, lessonId } = useLessonEditorContext();
  const [audioMenuAnchor, setAudioMenuAnchor] = useState<HTMLElement | null>(null);
  const [pendingAudioId, setPendingAudioId] = useState<string | null>(null);
  const audioMenuOpen = audioMenuAnchor != null;

  const insertAfterSelection = (type: LessonBlockType, event?: MouseEvent<HTMLElement>): void => {
    const { document, selectedBlockId, insertBlockAt } = useEditorStore.getState();
    const blocks = document.blocks;
    // Anchor = explicit selection, else the LAST canvas block (pinned AUDIO
    // skipped — no canvas node). Sequential adds therefore keep stacking
    // even when the click was released: Audio → PDF → Audio always knows
    // the PDF came before it. Array order still decides the insert index.
    const anchorBlock = findAnchorBlock(blocks, selectedBlockId);
    let at = blocks.length;
    if (anchorBlock != null) {
      const index = blocks.findIndex((block) => block.id === anchorBlock.id);
      if (index >= 0) at = index + 1;
    }
    // Geometry snapshot BEFORE the insert (canonical document). When the
    // live canvas viewport is available, place the new block in the CENTRE
    // of the visible pane (clamped into it, avoiding existing rects) so a
    // panned/zoomed or long-chain document cannot birth it at the edge /
    // off-screen. Without viewport geometry (headless tests, previews) keep
    // the legacy chain slot computed STRICTLY through `alignBlocksVertically`:
    // appended at the chain end, docked exactly under the previous block
    // (`STACK_GAP`) with x = 0.
    const prevBlocks = blocks;
    const prevLayouts = loadBlockLayouts(lessonId);
    const id = insertBlockAt(type, at);
    if (id == null) return;
    // The canvas adapter renders resting nodes from the CANONICAL
    // block.position, so the slot must be committed to the document —
    // otherwise the block stays at the factory default on top of the
    // previous one. Only the new block is committed: blocks above keep
    // their exact positions even when the ideal chain drifted.
    const legacyChainPlacement = (): { x: number; y: number } => {
      const panelState = usePdfPanelStore.getState();
      const effectiveExpanded = panelState.isCollapsed ? null : panelState.expandedBlockId;
      const measured = new Map<string, number>();
      for (const block of prevBlocks) {
        const height = prevLayouts.get(block.id)?.height;
        if (typeof height === 'number' && Number.isFinite(height) && height > 0) {
          measured.set(block.id, height);
        }
      }
      const created = useEditorStore.getState().document.blocks.find((block) => block.id === id);
      if (created != null) {
        const aligned = alignBlocksVertically([...prevBlocks, created], effectiveExpanded, measured);
        const slot = aligned[aligned.length - 1];
        if (slot != null) return { x: slot.position.x, y: slot.position.y };
      }
      return { x: 0, y: 0 };
    };

    let entry = { x: 0, y: 0 };
    const visible = visiblePane?.() ?? null;
    if (anchorBlock != null) {
      // Every new block docks directly under the block it follows (selected
      // block, else the last canvas block) — DIVIDER participates with its
      // full 49px footprint, so a block added after a divider lands at
      // `divider.y + divider.height + STACK_GAP`. Following blocks are
      // re-stacked in the same single flow pass so an insert in the middle
      // never overlaps the tail.
      const size = placementFootprintForType(type, visible);
      const panelState = usePdfPanelStore.getState();
      const effectiveExpanded = panelState.isCollapsed ? null : panelState.expandedBlockId;
      const beforeStack = useEditorStore.getState().document.blocks;
      const measuredHeights = new Map<string, number>();
      for (const block of prevBlocks) {
        const live = measureBlock?.(block.id)?.height;
        const stored = prevLayouts.get(block.id)?.height;
        const height =
          typeof live === 'number' && Number.isFinite(live) && live > 0
            ? live
            : typeof stored === 'number' && Number.isFinite(stored) && stored > 0
              ? stored
              : defaultBlockSizeForType(block.type).height;
        measuredHeights.set(block.id, height);
      }
      measuredHeights.set(id, size.height);
      const restacked = restackBlocksBelowAnchor(
        beforeStack,
        anchorBlock.id,
        effectiveExpanded,
        measuredHeights,
        { newBlockId: id },
      );
      const previousPositions = new Map(
        beforeStack.map((block) => [block.id, block.position] as const),
      );
      const entries = restacked
        .map((block) => {
          const prev = previousPositions.get(block.id);
          if (
            prev != null &&
            prev.x === block.position.x &&
            prev.y === block.position.y
          ) {
            return null;
          }
          return { id: block.id, x: block.position.x, y: block.position.y };
        })
        .filter((value): value is { id: string; x: number; y: number } => value != null);
      useEditorStore.getState().setBlockPositions(entries);
      const placed = restacked.find((block) => block.id === id);
      if (placed != null) entry = { x: placed.position.x, y: placed.position.y };
    } else if (type !== 'TEXT' && type !== 'HEADING') {
      const measuredSizes = new Map<string, { width: number; height: number }>();
      if (measureBlock != null) {
        for (const block of prevBlocks) {
          const size = measureBlock(block.id);
          if (size != null) measuredSizes.set(block.id, size);
        }
      }
      const existingRects = documentBlocksToRects(
        prevBlocks,
        prevLayouts,
        measuredSizes.size > 0 ? { measuredSizes } : undefined,
      );
      // IMAGE reserves its REAL painted footprint (760 × 580, clamped into
      // the visible pane) instead of the 320 × 240 collision floor; otherwise
      // centring the floor leaves the 760-wide card hanging off the right and
      // bottom edges of the pane.
      const size = placementFootprintForType(type, visible);
      if (visible != null) {
        const center = {
          x: visible.x + visible.width / 2,
          y: visible.y + visible.height / 2,
        };
        entry = computeCenteredBlockPlacement(type, center, existingRects, size, visible);
      } else {
        // First render before the pane size arrives: use the live viewport
        // centre (flow coordinates) as the placement pivot instead of
        // falling straight back to the document chain.
        const center = viewportCenter?.() ?? null;
        if (center != null) {
          const base = {
            x: center.x - size.width / 2,
            y: center.y - size.height / 2,
          };
          entry = computeNewBlockPlacement(type, base, existingRects, size, null);
        } else {
          entry = legacyChainPlacement();
        }
      }
    } else {
      entry = legacyChainPlacement();
    }
    useEditorStore.getState().setBlockPositions([{ id, x: entry.x, y: entry.y }]);
    saveBlockLayout(lessonId, id, entry);
    // IMAGE opens the file picker immediately: no second click inside the block.
    if (type === 'IMAGE' && id != null) {
      requestImagePick(id);
    }
    // AUDIO shows a source-selection menu instead of opening picker immediately.
    if (type === 'AUDIO' && id != null) {
      if (event?.currentTarget) {
        setPendingAudioId(id);
        setAudioMenuAnchor(event.currentTarget as HTMLElement);
      }
      return;
    }
    // Same one-click flow for PDF. `requestPdfPick` opens the native picker
    // synchronously and MUST stay in this click handler: moving it into an
    // effect/async continuation loses browser user activation.
    if (type === 'PDF' && id != null) {
      requestPdfPick(id);
    }
    // Same one-click flow for EPUB (synchronous user activation, as above).
    if (type === 'EPUB' && id != null) {
      requestEpubPick(id);
    }
  };

  return (
    <Box
      component="nav"
      aria-label="Блоки урока"
      sx={{
        width: { sm: 200, md: 220 },
        flexShrink: 0,
        display: 'flex',
        flexDirection: 'column',
        gap: 0.25,
        p: 0.75,
        alignSelf: 'flex-start',
        position: 'sticky',
        top: 84,
        maxHeight: 'calc(100vh - 100px)',
        overflowY: 'auto',
      }}
    >
      <Typography
        variant="overline"
        sx={{
          px: 1,
          color: 'text.disabled',
          letterSpacing: '0.08em',
        }}
      >
        Блоки
      </Typography>

      {/* YouTube section with URL input and drag handle */}
      <YouTubeSection />

      {definitions.map((definition) => (
        <Tooltip
          key={definition.type}
          title={definition.description ?? definition.label}
          placement="right"
        >
          {/* Disabled <button> elements do not fire the pointer events MUI
              Tooltip listens on; the non-disabled span wrapper keeps the
              tooltip reachable while the button stays disabled. */}
          <Box component="span" sx={{ display: 'block' }}>
            <Box
              component="button"
              type="button"
              disabled={disabled}
              aria-label={`Добавить блок: ${definition.label}`}
              onClick={(e: MouseEvent<HTMLElement>) => insertAfterSelection(definition.type, e)}
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                px: 1.5,
                py: 0.75,
                borderRadius: 1.5,
                border: 'none',
                bgcolor: 'transparent',
                cursor: 'pointer',
                textAlign: 'left',
                color: 'text.primary',
                fontSize: 14,
                fontWeight: 500,
                fontFamily: 'inherit',
                '&:hover': { bgcolor: 'action.hover' },
                '&:focus-visible': {
                  outline: '2px solid',
                  outlineColor: 'primary.main',
                  outlineOffset: 1,
                },
              }}
            >
              <Box
                component="span"
                sx={{ display: 'flex', color: 'text.secondary' }}
                aria-hidden="true"
              >
                {definition.icon}
              </Box>

              <Box component="span">
                {definition.label}
              </Box>
            </Box>
          </Box>
        </Tooltip>
      ))}

      {/* Audio source selection menu */}
      <Menu open={audioMenuOpen} anchorEl={audioMenuAnchor} onClose={() => setAudioMenuAnchor(null)}>
        <MenuItem
          onClick={() => {
            setAudioMenuAnchor(null);
            if (pendingAudioId) {
              requestAudioPick(pendingAudioId, 'upload');
              setPendingAudioId(null);
            }
          }}
        >
          Загрузить с компьютера
        </MenuItem>
        <MenuItem
          onClick={() => {
            setAudioMenuAnchor(null);
            if (pendingAudioId) {
              requestAudioPick(pendingAudioId, 'existing');
              setPendingAudioId(null);
            }
          }}
        >
          Выбрать загруженное аудио
        </MenuItem>
      </Menu>
    </Box>
  );
}

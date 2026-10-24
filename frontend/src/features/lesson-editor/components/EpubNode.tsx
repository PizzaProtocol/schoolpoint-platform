import { memo } from 'react';
import type { ReactNode } from 'react';
import { Box, IconButton, Tooltip } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { DeleteOutline as DeleteIcon } from '@mui/icons-material';
import { NodeResizeControl, ResizeControlVariant } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import { useEditorBlock, useEditorReadOnly, useEditorSelectionIds, useEditorStore } from '../model/editorStore';
import { usePdfPanelStore } from '../model/pdfPanelStore';
import { useCanvasTool, useCanvasTemporaryPan } from '../model/canvasTool';
import type { EpubBlock } from '../model/types';
import { EpubBlockEditor } from '../blocks/epub/EpubBlock';
import type { CanvasNodeData } from '../model/canvasAdapter';

/**
 * Canvas EPUB node — the interactive canvas representation of the EPUB book
 * block (PDF `PdfNode` precedent).
 *
 * The node hosts the registry editor (`EpubBlockEditor`) permanently: for the
 * upload flow the editor IS the presentation. There is no separate "plain"
 * state — the block either has no asset yet (upload dropzone) or it has one
 * (compact card + replace/delete). Mounting it unconditionally also makes
 * the Add flow's pending file handoff work: the toolbar opens the native
 * picker synchronously (user activation) and the editor consumes the
 * outcome (the AUDIO/PDF precedent for hosting the editor permanently).
 *
 * Upload never opens an "editing session": `focusedBlockId` is deliberately
 * untouched, so the Delete/Backspace guard stays satisfied and the node keeps
 * its normal click-to-select behaviour.
 *
 * Interactive areas carry `nodrag nopan` (inside the editor), so pressing
 * buttons never starts a node drag or a canvas pan; empty areas of the node
 * still drag it.
 *
 * Resize uses the EXISTING generic canvas machinery (XYFlow
 * NodeResizeControl → CanvasViewport `dimensions` handler → client-side
 * blockLayout overlay → canvasAdapter projection), exactly like
 * TEXT/MATH/HEADING/AUDIO/PDF — the ONLY resize engine, no custom
 * mousemove/CSS-resize/observer-driven sizing. Four CORNER handles, WITHOUT
 * `keepAspectRatio`: book content reflows (no fixed page aspect to preserve —
 * unlike PDF pages), so width and height resize independently and the
 * rendition reflows in place (`LessonEpubHost` ResizeObserver, no
 * Book/Rendition rebuild). Dimensions live in the layout overlay, never in
 * `EpubBlockData` / backend / database.
 */

export const EPUB_NODE_MIN_WIDTH = 260;
/** Outer-node floor (placeholder card + toolbar stay usable). */
export const EPUB_NODE_MIN_HEIGHT = 200;

const RESIZE_CLASS = {
  handle: 'epub-node-resize-handle',
} as const;

/** Corner-only handles: side (mid-edge) handles are intentionally absent. */
const RESIZE_CORNERS = ['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const;

function EpubNodeInner({ data }: NodeProps<Node<CanvasNodeData>>): ReactNode {
  const theme = useTheme();
  const blockId = data.kind === 'epub' ? (data.blockId ?? null) : null;
  const block = useEditorBlock(blockId) as EpubBlock | undefined;
  const readOnly = useEditorReadOnly();
  const selectedBlockIds = useEditorSelectionIds();
  const tool = useCanvasTool();
  const temporaryPan = useCanvasTemporaryPan();
  // Source of truth for "this EPUB is open in the panel": the unified panel
  // store's `expandedBlockId` + EPUB kind, docked only (expanded AND not
  // collapsed — in COLLAPSED the dock is not mounted and the node renders as
  // an ordinary compact canvas node). No second visibility state exists.
  const panelExpandedBlockId = usePdfPanelStore((state) => state.expandedBlockId);
  const panelExpandedKind = usePdfPanelStore((state) => state.expandedBlockKind);
  const panelCollapsed = usePdfPanelStore((state) => state.isCollapsed);

  if (block == null || block.type !== 'EPUB') {
    return null;
  }

  // While the viewer lives in the dock (NORMAL / MAXIMIZED) the canvas node
  // is hidden with `display: none`: zero layout space, invisible, while the
  // block itself stays in `editorStore` untouched (same id, position, data)
  // and `EpubBlockEditor` (with `LessonEpubHost`) stays MOUNTED inside the
  // hidden subtree — the portal viewer in the panel keeps its DOM target and
  // the EPUB runtime never remounts. No store removal, no position writes, no
  // viewport operations.
  if (panelExpandedBlockId === block.id && panelExpandedKind === 'EPUB' && !panelCollapsed) {
    return (
      <Box
        data-block-id={block.id}
        data-canvas-block="epub"
        aria-hidden="true"
        sx={{ display: 'none' }}
      >
        <EpubBlockEditor block={block} readOnly={readOnly} />
      </Box>
    );
  }

  const selected = blockId != null && selectedBlockIds.includes(blockId);
  // NOTE: the root intentionally uses a neutral cursor. The grab affordance
  // lives ONLY on the explicit drag handle (EpubBlockPlaceholder, class
  // `epub-drag-handle`): the viewer/controls subtrees are nodrag/nopan and
  // must not promise a drag with a grab cursor (it is inherited otherwise).
  // Resize is a SELECT-tool gesture on a selected block (the AUDIO gate):
  // never in read-only, never while the canvas pans (HAND / Space).
  const resizable = !readOnly && selected && tool === 'select' && !temporaryPan;

  const resizeBounds = {
    minWidth: EPUB_NODE_MIN_WIDTH,
    minHeight: EPUB_NODE_MIN_HEIGHT,
  } as const;

  return (
    <Box
      data-block-id={block.id}
      data-canvas-block="epub"
      data-selected={selected || undefined}
      sx={{
        position: 'relative',
        minWidth: EPUB_NODE_MIN_WIDTH,
        p: 1,
        borderRadius: 2,
        bgcolor: 'background.paper',
        outline: selected ? '2px solid' : '1px solid transparent',
        outlineColor: selected ? theme.palette.primary.main : 'transparent',
        outlineOffset: 2,
        cursor: 'default',
        transition: 'outline-color 120ms ease',
        '&:hover': { outlineColor: selected ? undefined : alpha(theme.palette.primary.main, 0.35) },
        '&:hover .block-delete-button': { opacity: 1 },
      }}
    >
      {resizable &&
        RESIZE_CORNERS.map((position) => (
          <NodeResizeControl
            key={position}
            position={position}
            variant={ResizeControlVariant.Handle}
            className={RESIZE_CLASS.handle}
            {...resizeBounds}
            style={{
              width: 12,
              height: 12,
              borderRadius: '50%',
              backgroundColor: theme.palette.background.paper,
              border: '1px solid',
              borderColor: theme.palette.primary.main,
              boxShadow: theme.shadows[1],
            }}
          />
        ))}
      <EpubBlockEditor block={block} readOnly={readOnly} />

      {!readOnly && (
        <Tooltip title="Удалить">
          <IconButton
            className="block-delete-button nodrag nopan"
            size="small"
            aria-label="Удалить"
            onPointerDownCapture={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              useEditorStore.getState().deleteBlock(block.id);
            }}
            sx={{
              position: 'absolute',
              top: 4,
              right: 4,
              opacity: 0,
              transition: 'opacity 120ms',
              bgcolor: 'background.elevated',
            }}
          >
            <DeleteIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      )}
    </Box>
  );
}

export const EpubNode = memo(EpubNodeInner);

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
import type { PdfBlock } from '../model/types';
import { PdfBlockEditor } from '../blocks/pdf/PdfBlock';
import type { CanvasNodeData } from '../model/canvasAdapter';

/**
 * Canvas PDF node — the interactive canvas representation of the PDF
 * document block (Phase 3: tool + upload only, no page rendering).
 *
 * The node hosts the registry editor (`PdfBlockEditor`) permanently: for the
 * upload flow the editor IS the presentation. There is no separate "plain"
 * state — the block either has no asset yet (upload dropzone) or it has one
 * (metadata placeholder + replace/delete). Mounting it unconditionally also
 * makes the Add flow's pending file handoff work: the toolbar opens the
 * native picker synchronously (user activation) and the editor consumes the
 * outcome (the AUDIO precedent for hosting the editor permanently).
 *
 * Upload never opens an "editing session": `focusedBlockId` is deliberately
 * untouched, so the Delete/Backspace guard stays satisfied and the node keeps
 * its normal click-to-select behaviour.
 *
 * Interactive areas carry `nodrag nopan` (inside the editor), so pressing
 * buttons never starts a node drag or a canvas pan; empty areas of the node
 * still drag it.
 *
 * Phase 3 deliberately has NO resize controls (out of scope): the node is
 * content-driven. Page rendering, navigation and annotation overlays arrive
 * in later phases.
 *
 * Phase 8 resize: the node is resizable through the EXISTING generic canvas
 * machinery (XYFlow NodeResizeControl → CanvasViewport `dimensions` handler
 * → client-side blockLayout overlay → canvasAdapter projection), exactly
 * like TEXT/MATH/HEADING/AUDIO — the ONLY resize engine, no custom
 * mousemove/CSS-resize/observer-driven sizing. Four CORNER handles only (no
 * side lines: a side drag cannot preserve the page aspect) with
 * `keepAspectRatio`, so the outer box scales proportionally and the page
 * itself re-rasterizes width-driven at its native PDF.js aspect (never
 * stretched, squeezed or clipped). Dimensions live in the layout overlay,
 * never in `PdfBlockData` / backend / database.
 */

export const PDF_NODE_MIN_WIDTH = 260;
/** Outer-node floor (content + toolbar + navigation + padding stay usable). */
export const PDF_NODE_MIN_HEIGHT = 200;

const RESIZE_CLASS = {
  handle: 'pdf-node-resize-handle',
} as const;

/** Corner-only handles: side (mid-edge) handles are intentionally absent. */
const RESIZE_CORNERS = ['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const;

function PdfNodeInner({ data }: NodeProps<Node<CanvasNodeData>>): ReactNode {
  const theme = useTheme();
  const blockId = data.kind === 'pdf' ? (data.blockId ?? null) : null;
  const block = useEditorBlock(blockId) as PdfBlock | undefined;
  const readOnly = useEditorReadOnly();
  const selectedBlockIds = useEditorSelectionIds();
  const tool = useCanvasTool();
  const temporaryPan = useCanvasTemporaryPan();
  // Source of truth for "this PDF is open in the panel": the panel store's
  // `expandedBlockId`, docked only (expanded AND not collapsed — in COLLAPSED
  // the dock is not mounted and the node renders as an ordinary compact
  // canvas node). No second visibility state exists.
  const panelExpandedBlockId = usePdfPanelStore((state) => state.expandedBlockId);
  const panelCollapsed = usePdfPanelStore((state) => state.isCollapsed);

  if (block == null || block.type !== 'PDF') {
    return null;
  }

  // While the viewer lives in the dock (NORMAL / MAXIMIZED) the canvas node
  // is hidden with `display: none`: zero layout space, invisible, while the
  // block itself stays in `editorStore` untouched (same id, position, data)
  // and `PdfBlockEditor` (with `LessonPdfHost`) stays MOUNTED inside the
  // hidden subtree — the portal viewer in the panel keeps its DOM target and
  // the PDF runtime never remounts. No store removal, no position writes, no
  // viewport operations.
  if (panelExpandedBlockId === block.id && !panelCollapsed) {
    return (
      <Box
        data-block-id={block.id}
        data-canvas-block="pdf"
        aria-hidden="true"
        sx={{ display: 'none' }}
      >
        <PdfBlockEditor block={block} readOnly={readOnly} />
      </Box>
    );
  }

  const selected = blockId != null && selectedBlockIds.includes(blockId);
  // NOTE: the root intentionally uses a neutral cursor. The grab affordance
  // lives ONLY on the explicit drag handle (PdfBlockPlaceholder, class
  // `pdf-drag-handle`): the viewer/controls subtrees are nodrag/nopan and
  // must not promise a drag with a grab cursor (it is inherited otherwise).
  // Resize is a SELECT-tool gesture on a selected block (the AUDIO gate):
  // never in read-only, never while the canvas pans (HAND / Space).
  const resizable = !readOnly && selected && tool === 'select' && !temporaryPan;

  const resizeBounds = {
    minWidth: PDF_NODE_MIN_WIDTH,
    minHeight: PDF_NODE_MIN_HEIGHT,
  } as const;

  return (
    <Box
      data-block-id={block.id}
      data-canvas-block="pdf"
      data-selected={selected || undefined}
      sx={{
        position: 'relative',
        // Fill the React Flow node box (node.width from the layout overlay —
        // full pane width when pinned). Without 100% the PDF card stays
        // content-sized and looks narrow inside a wide node.
        width: '100%',
        boxSizing: 'border-box',
        minWidth: PDF_NODE_MIN_WIDTH,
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
            keepAspectRatio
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
      <PdfBlockEditor block={block} readOnly={readOnly} />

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

export const PdfNode = memo(PdfNodeInner);

import { createElement, memo, useCallback, useContext, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Box, CircularProgress, IconButton, Tooltip } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import {
  ArrowUpward as UpIcon,
  DeleteOutline as DeleteIcon,
} from '@mui/icons-material';
import { useReactFlow } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import {
  useEditorBlock,
  useEditorFocusedBlockId,
  useEditorReadOnly,
  useEditorSelectionIds,
  useEditorStore,
} from '../model/editorStore';
import { useAssetObjectUrl } from '../hooks/useLessonAsset';
import { useCanvasTool, useCanvasTemporaryPan } from '../model/canvasTool';
import { useDoublePressToEdit } from './useDoublePressToEdit';
import type { ImageBlock } from '../model/types';
import { getEditorAny } from '../registry/blockRegistry';
import type { CanvasNodeData } from '../model/canvasAdapter';
import { canMoveBlockUp, commitMoveBlockUp } from '../model/stackMove';
import { useBlockMeasurement } from './BlockMeasurementContext';
import { LessonEditorContext } from './LessonEditorContext';
import {
  clampDisplayWidth,
  MAX_IMAGE_DISPLAY_WIDTH,
} from '../blocks/image/imageSizing';

/**
 * Canvas IMAGE node (ordinary lesson image — NOT Interactive Image).
 *
 * Three presentations, one node, all driven by existing editor state:
 *  - `focusedBlockId === block.id` IS the editing state (no local isEditing
 *    flag), so Escape, pane click and clicking another block all exit it
 *    through the existing paths;
 *  - `selectedBlockIds.includes(block.id)` IS the selection state, so the
 *    selection frame and the corner handles follow the canvas-wide selection
 *    contract that every other node uses (no local "isSelected" flag).
 *
 *  - Ordinary: the image alone. No frame, no resize handles, no delete/replace
 *    button, no size label, no caption/alt inputs, no card background or
 *    padding — the node is exactly the image box, so it reads as a plain
 *    picture inside the finished lesson.
 *  - Selected: a hairline outline plus four CORNER resize handles.
 *  - Editing: the registry editor (`ImageBlockEditor`) in place, with its
 *    controls, plus the delete button.
 *
 * Resize: the canonical size is `block.data.width` (a document field, saved
 * with the lesson); the height is always CSS `auto`, so the natural aspect
 * ratio is preserved by construction and a proportional corner drag can never
 * distort the picture. A drag changes only the display width, and
 * `MIN_IMAGE_DISPLAY_WIDTH` / `clampDisplayWidth` are the single source of
 * resize bounds (imageSizing.ts) — there is no second size model.
 *
 * React Flow's `NodeResizeControl` is deliberately NOT used here: node
 * dimensions for every other block type are persisted in the client-side
 * layout overlay (blockLayout.ts + CanvasViewport dimensions handler) and
 * projected back by canvasAdapter. An IMAGE is sized by the canonical
 * `data.width`, so resizing the RF node box would introduce a second persisted
 * size source for the same picture. Instead the gesture reuses the pointer
 * math already proven by ImageBlock's edit-mode handle: screen deltas are
 * divided by the canvas zoom, the gesture previews through transient local
 * state and commits to the canonical model once on pointerup.
 *
 * Pointer gestures starting on interactive content (dropzone, buttons, inputs,
 * handles) never start a node drag; empty areas drag the node in every
 * presentation. Resize handles carry `nodrag nopan`, so a resize never also
 * moves the node.
 */

const INTERACTIVE_SELECTOR =
  'input,textarea,button,select,[role="button"],[role="separator"],[contenteditable="true"]';

type ResizeCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

/** The four corners, in DOM order. Side (mid-edge) handles are intentionally absent. */
const RESIZE_CORNERS: ReadonlyArray<{ corner: ResizeCorner; cursor: string }> = [
  { corner: 'top-left', cursor: 'nwse-resize' },
  { corner: 'top-right', cursor: 'nesw-resize' },
  { corner: 'bottom-left', cursor: 'nesw-resize' },
  { corner: 'bottom-right', cursor: 'nwse-resize' },
];

const CORNER_ANCHOR: Record<ResizeCorner, { left: boolean; top: boolean }> = {
  'top-left': { left: true, top: true },
  'top-right': { left: false, top: true },
  'bottom-left': { left: true, top: false },
  'bottom-right': { left: false, top: false },
};

/** Live gesture state: target width plus the visual offset of the node box. */
interface LiveResize {
  width: number;
  dx: number;
  dy: number;
}

function ImageNodeInner({ data }: NodeProps<Node<CanvasNodeData>>): ReactNode {
  const theme = useTheme();
  const reactFlow = useReactFlow();
  const blockId = data.kind === 'image' ? (data.blockId ?? null) : null;
  const block = useEditorBlock(blockId) as ImageBlock | undefined;
  const readOnly = useEditorReadOnly();
  const focusedBlockId = useEditorFocusedBlockId();
  // Selection is editor state, not canvas node state (see canvasAdapter).
  const selectedBlockIds = useEditorSelectionIds();
  const tool = useCanvasTool();
  const temporaryPan = useCanvasTemporaryPan();
  // Stack-move arrow («Переместить выше»): position-only — the block docks
  // under its previous VISUAL canvas neighbour (skipping DIVIDER and pinned
  // AUDIO) and the suffix is pulled under its new bottom edge. Document array
  // order is NOT changed and there is no baselineY re-stack from the top.
  const lessonEditorContext = useContext(LessonEditorContext);
  const lessonId = lessonEditorContext?.lessonId ?? null;
  const measureBlock = useBlockMeasurement();
  const canMoveUp = useEditorStore((s) =>
    blockId == null ? false : canMoveBlockUp(s.document.blocks, blockId),
  );
  const moveUp = useCallback((): void => {
    if (blockId == null) return;
    commitMoveBlockUp(blockId, lessonId, {
      measure: measureBlock,
    });
  }, [blockId, lessonId, measureBlock]);
  // Manual double-press detection (see useDoublePressToEdit): a fast second
  // press is committed only when it resolves as a click, so click-to-select
  // followed by an immediate drag never opens the editor.
  const handleNodePointerDown = useDoublePressToEdit(blockId);
  const objectUrl = useAssetObjectUrl(block?.type === 'IMAGE' ? block.data.assetId || null : null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const [live, setLive] = useState<LiveResize | null>(null);

  // Presentation flags are derived BEFORE the early return: the resize
  // callbacks below close over them, and hooks must run unconditionally.
  // A fresh block carries `assetId: ''` (see createImageBlock), so the presence
  // check must be a truthy test, not `!= null`. Without an asset there is no
  // picture to show and the block must stay clickable: the dropzone (and the
  // Add flow's pending file picker) lives in the registry editor, so it is
  // shown in both presentations.
  const hasAsset = block != null && block.type === 'IMAGE' && Boolean(block.data.assetId);
  const isEditing = !readOnly && block != null && focusedBlockId === block.id;
  const editingCard = isEditing || !hasAsset;

  /**
   * Natural aspect ratio of the displayed picture. The asset's intrinsic size
   * is authoritative; the rendered box is the fallback for the frames before
   * the bitmap has decoded. Width-only + CSS `height:auto` keeps the rendered
   * ratio equal to this one, so one captured value governs the whole gesture.
   */
  const measureAspect = useCallback((): number => {
    const image = imageRef.current;
    if (image != null && image.naturalWidth > 0 && image.naturalHeight > 0) {
      return image.naturalWidth / image.naturalHeight;
    }
    const rect = image?.getBoundingClientRect();
    if (rect != null && rect.height > 0) return rect.width / rect.height;
    return 16 / 9;
  }, []);

  /**
   * Corner resize gesture. Screen-pixel deltas are divided by the canvas zoom
   * because the canonical width is in canvas units. Only the display width is
   * driven; the height follows from the aspect ratio, so the picture can
   * never be stretched. The corner OPPOSITE the dragged one stays anchored:
   * resizing a left/top edge shifts the node origin by the amount the edge
   * moved, which is committed together with the width on pointerup.
   */
  const startResize = useCallback(
    (corner: ResizeCorner) =>
      (event: React.PointerEvent<HTMLDivElement>): void => {
        if (readOnly || editingCard || block == null) return;
        event.preventDefault();
        event.stopPropagation();
        const handle = event.currentTarget;
        handle.setPointerCapture(event.pointerId);
        const zoom = reactFlow.getZoom() || 1;
        const startClientX = event.clientX;
        const startPosition = { x: block.position.x, y: block.position.y };
        const startWidth = Math.max(
          live?.width ?? block.data.width ?? imageRef.current?.getBoundingClientRect().width ?? MAX_IMAGE_DISPLAY_WIDTH,
          1,
        );
        const aspect = measureAspect();
        const startHeight = startWidth / aspect;
        const anchor = CORNER_ANCHOR[corner];

        /** Width/offset for a pointer position; shared by move and commit. */
        const resolve = (clientX: number): LiveResize => {
          const deltaX = (clientX - startClientX) / zoom;
          const width = clampDisplayWidth(
            anchor.left ? startWidth - deltaX : startWidth + deltaX,
            MAX_IMAGE_DISPLAY_WIDTH,
          );
          // The height is derived from the width, so the vertical pointer delta
          // never scales the box on its own — a corner drag stays strictly
          // proportional and the picture can never be stretched. Anchoring a
          // top edge compensates the height change the width change produced.
          const widthDelta = width - startWidth;
          const heightDelta = width / aspect - startHeight;
          return {
            width,
            dx: anchor.left ? -widthDelta : 0,
            dy: anchor.top ? -heightDelta : 0,
          };
        };

        const onMove = (moveEvent: PointerEvent): void => {
          setLive(resolve(moveEvent.clientX));
        };
        const finish = (finalEvent: PointerEvent | null): void => {
          handle.removeEventListener('pointermove', onMove as EventListener);
          handle.removeEventListener('pointerup', onUp as EventListener);
          handle.removeEventListener('pointercancel', onCancel as EventListener);
          const next = finalEvent != null ? resolve(finalEvent.clientX) : { width: startWidth, dx: 0, dy: 0 };
          setLive(null);
          const store = useEditorStore.getState();
          if (next.dx !== 0 || next.dy !== 0) {
            store.setBlockPositions([
              { id: block.id, x: startPosition.x + next.dx, y: startPosition.y + next.dy },
            ]);
          }
          if (next.width !== block.data.width) {
            // `updateBlock` patches the block's DATA, not the block itself (see
            // editorStore.replaceBlockData), so the whole data object must be
            // returned. Returning `undefined` here would blank the block.
            const data: ImageBlock['data'] = { ...block.data, width: next.width };
            store.updateBlock(block.id, () => data);
          }
          // Push-Down / Pull-Up: the picture height follows the width, so a
          // BOTTOM-anchored corner drag grows/shrinks the card's lower edge and
          // every block below must move by the same delta. A TOP-anchored drag
          // re-anchors the origin by `dy` (the opposite corner stays fixed), so
          // the bottom edge does not move and nothing below shifts.
          if (!anchor.top) {
            const heightDelta = next.width / aspect - startHeight;
            if (Number.isFinite(heightDelta) && heightDelta !== 0) {
              store.applyBlockHeightDelta(block.id, heightDelta);
            }
          }
        };
        const onUp = (upEvent: PointerEvent): void => {
          finish(upEvent);
        };
        const onCancel = (): void => {
          finish(null);
        };
        handle.addEventListener('pointermove', onMove as EventListener);
        handle.addEventListener('pointerup', onUp as EventListener, { once: true });
        handle.addEventListener('pointercancel', onCancel as EventListener, { once: true });
      },
    [
      block,
      editingCard,
      live,
      measureAspect,
      reactFlow,
      readOnly,
    ],
  );

  if (block == null || block.type !== 'IMAGE') return null;

  const Editor = getEditorAny('IMAGE');
  const selected = blockId != null && selectedBlockIds.includes(blockId);
  // Resize is a SELECT-tool gesture on a selected picture: never while
  // editing, never while the canvas pans (HAND / Space), never in read-only.
  const resizable = !readOnly && hasAsset && !isEditing && selected && tool === 'select' && !temporaryPan;
  const cursor = tool === 'select' && !temporaryPan ? 'grab' : 'default';
  return (
    <Box
      data-block-id={block.id}
      data-canvas-block="image"
      data-editing={isEditing || undefined}
      data-selected={resizable || undefined}
      onPointerDownCapture={(event) => {
        const target = event.target as HTMLElement | null;
        // A resize handle runs its own pointer-capture gesture — it must
        // receive pointerdown. Every other interactive element is shielded so
        // the press never reaches the canvas pane/node machinery.
        if (
          target?.closest?.(INTERACTIVE_SELECTOR) != null &&
          target?.closest?.('[data-image-resize-handle]') == null
        ) {
          event.stopPropagation();
          return;
        }
        if (!isEditing) handleNodePointerDown(event);
      }}
      onClick={() => {
        // Clicking another block commits the running editing session before
        // the normal selection logic takes over (same path as HEADING/MATH).
        const store = useEditorStore.getState();
        if (store.focusedBlockId != null && store.focusedBlockId !== block.id) store.focusBlock(null);
      }}
      onDoubleClick={(event) => {
        // The canvas must never see the node's double click (no zoom, no
        // deselect), and a double click on a resize handle is a resize
        // gesture only — it must never enter editing.
        event.stopPropagation();
        if ((event.target as HTMLElement).closest('[data-image-resize-handle]') != null) return;
        if (!readOnly && !temporaryPan) useEditorStore.getState().focusBlock(block.id);
      }}
      sx={{
        position: 'relative',
        cursor,
        // The picture defines the node box in the ordinary state; the editor
        // card only exists while editing.
        maxWidth: MAX_IMAGE_DISPLAY_WIDTH,
        // The live gesture offsets the NODE box (not the picture inside it) so
        // the outline and the handles stay glued to the visible corners while
        // a left/top edge drag re-anchors the block. The canonical position is
        // committed on pointerup; this transform is never persisted.
        ...(live != null ? { transform: `translate(${live.dx}px, ${live.dy}px)` } : null),
        ...(editingCard
          ? {
              borderRadius: 1,
              outline: '1px solid',
              outlineColor: theme.palette.primary.main,
              outlineOffset: 2,
              minWidth: 280,
              bgcolor: 'background.paper',
              p: 1,
            }
          : resizable
            ? {
                // Selection frame: a hairline outline (never a border) so the
                // measured picture size never shifts between states.
                outline: '1px solid',
                outlineColor: alpha(theme.palette.primary.main, 0.75),
                outlineOffset: 2,
              }
            : null),
      }}
    >
      {editingCard ? (
        <>
          {Editor != null
            ? createElement(Editor, { block, readOnly })
            : null}
          {isEditing && (
            <Tooltip title="Удалить">
              <IconButton
                className="block-delete-button nodrag"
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
                  bgcolor: 'background.paper',
                  border: '1px solid',
                  borderColor: 'divider',
                  boxShadow: 1,
                  '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 1 },
                }}
              >
                <DeleteIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </>
      ) : objectUrl != null ? (
        <Box
          ref={imageRef}
          component="img"
          src={objectUrl}
          alt={block.data.alt ?? 'Изображение'}
          draggable={false}
          sx={{
            display: 'block',
            width: live?.width ?? block.data.width ?? undefined,
            maxWidth: '100%',
            height: 'auto',
          }}
        />
      ) : (
        // The block HAS an assetId but its authenticated download is still in
        // flight (or failed): render an explicit loading placeholder instead
        // of dropping the <img>. Returning nothing here made a reloaded IMAGE
        // look like it had disappeared while `useAssetObjectUrl` resolved.
        <Box
          role="status"
          aria-label="Загрузка изображения"
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            minWidth: 120,
            minHeight: 80,
            color: 'text.secondary',
          }}
        >
          <CircularProgress size={28} />
        </Box>
      )}
      {resizable && (
        <Box
          className="nodrag nopan"
          data-image-move-control="true"
          onDoubleClick={(event) => event.stopPropagation()}
          sx={{
            position: 'absolute',
            top: -12,
            right: -34,
            zIndex: 3,
            display: 'flex',
            flexDirection: 'column',
            gap: 0.5,
          }}
        >
          <Tooltip title="Переместить выше">
            <span>
              <IconButton
                size="small"
                aria-label="Переместить выше"
                disabled={!canMoveUp}
                onPointerDownCapture={(event) => event.stopPropagation()}
                onMouseDownCapture={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.stopPropagation();
                  moveUp();
                }}
                sx={{
                  p: 0.4,
                  borderRadius: '50%',
                  bgcolor: 'background.paper',
                  border: '1px solid',
                  borderColor: 'divider',
                  boxShadow: 1,
                  color: 'text.secondary',
                  '&:hover': { color: 'primary.main', bgcolor: alpha(theme.palette.primary.main, 0.08) },
                  '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 1 },
                }}
              >
                <UpIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
        </Box>
      )}
      {resizable &&
        objectUrl != null &&
        RESIZE_CORNERS.map(({ corner, cursor: cornerCursor }) => (
          <Box
            key={corner}
            className="nodrag nopan react-flow__resize-control"
            data-image-resize-handle="true"
            data-image-resize-corner={corner}
            role="separator"
            aria-orientation={CORNER_ANCHOR[corner].top ? 'horizontal' : 'vertical'}
            aria-label={`Изменить размер изображения (${corner})`}
            onPointerDown={startResize(corner)}
            sx={{
              position: 'absolute',
              ...(CORNER_ANCHOR[corner].left ? { left: -6 } : { right: -6 }),
              ...(CORNER_ANCHOR[corner].top ? { top: -6 } : { bottom: -6 }),
              zIndex: 2,
              width: 12,
              height: 12,
              borderRadius: '50%',
              cursor: cornerCursor,
              bgcolor: 'background.paper',
              border: '1px solid',
              borderColor: 'primary.main',
              boxShadow: theme.shadows[1],
              touchAction: 'none',
              '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 1 },
            }}
          />
        ))}
    </Box>
  );
}

export const ImageNode = memo(ImageNodeInner);
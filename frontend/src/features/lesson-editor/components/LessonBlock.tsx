import { createElement, useState } from 'react';
import type { ReactNode } from 'react';
import { Box, IconButton, Tooltip, Divider, Typography, Menu, MenuItem } from '@mui/material';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  DragIndicator as DragIcon,
  KeyboardArrowUp as UpIcon,
  KeyboardArrowDown as DownIcon,
  MoreVert as MoreIcon,
  ContentCopy as CopyIcon,
  DeleteOutline as DeleteIcon,
} from '@mui/icons-material';
import type { LessonBlock as LessonBlockModel } from '../model/types';
import { getEditorAny } from '../registry/blockRegistry';
import { useEditorStore } from '../model/editorStore';
import { useLessonEditorContext } from './LessonEditorContext';
import { useBlockMeasurement } from './BlockMeasurementContext';
import {
  canMoveBlockDown,
  canMoveBlockUp,
  commitMoveBlockDown,
  commitMoveBlockUp,
} from '../model/stackMove';

interface LessonBlockProps {
  blockId: string;
}

/**
 * Block shell: selection outline, hover controls (keyboard reorder,
 * drag handle, duplicate, delete, overflow menu), and the editor registered
 * in the block registry. All registry editors receive `{ block, readOnly }`.
 */
export function LessonBlock({ blockId }: LessonBlockProps): ReactNode {
  const block = useEditorStore((s) => s.document.blocks.find((b) => b.id === blockId));
  const isSelected = useEditorStore((s) => s.selectedBlockId === blockId);
  const storeReadOnly = useEditorStore((s) => s.readOnly);
  const canMoveUp = useEditorStore((s) => canMoveBlockUp(s.document.blocks, blockId));
  const canMoveDown = useEditorStore((s) => canMoveBlockDown(s.document.blocks, blockId));
  const { lessonId, readOnly: ctxReadOnly } = useLessonEditorContext();
  const measureBlock = useBlockMeasurement();

  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);

  const readOnly = storeReadOnly || ctxReadOnly;

  // Read-only disables the sortable interaction itself (dnd-kit `disabled`
  // option): no drag, no keyboard reorder, no measure/transform side effects.
  const { attributes, listeners, setNodeRef, transform, isDragging } = useSortable({ id: blockId, disabled: readOnly });

  if (!block) return null;

  const closeMenu = (): void => setMenuAnchor(null);
  const handleDelete = (): void => {
    closeMenu();
    useEditorStore.getState().deleteBlock(blockId);
  };
  const handleDuplicate = (): void => {
    closeMenu();
    useEditorStore.getState().duplicateBlock(blockId);
  };
  const handleMove = (delta: -1 | 1): void => {
    // Single source of truth = document array order for EVERY block type:
    // swap one slot with the neighbour and re-stack y from the new order.
    // Live rendered heights (when the canvas measurement context is available)
    // win over stored overlay sizes so the re-stack uses what is actually
    // painted — e.g. a content-grown TEXT block, never an inflated floor.
    const options = measureBlock != null ? { measure: measureBlock } : undefined;
    if (delta < 0) commitMoveBlockUp(blockId, lessonId, options);
    else commitMoveBlockDown(blockId, lessonId, options);
  };
  const handleSelect = (): void => {
    if (useEditorStore.getState().selectedBlockId !== blockId) {
      useEditorStore.getState().selectBlock(blockId);
    }
  };
  const openMenu = (event: React.MouseEvent<HTMLElement>): void => {
    setMenuAnchor(event.currentTarget);
  };

  return (
    <Box
      ref={setNodeRef}
      data-block-type={block.type}
      aria-selected={isSelected}
      onMouseDownCapture={handleSelect}
      sx={{
        position: 'relative',
        borderRadius: 2,
        outline: isSelected ? '2px solid' : '1px solid transparent',
        outlineColor: isSelected ? 'primary.main' : 'transparent',
        transition: 'outline-color 120ms',
        bgcolor: isSelected ? 'action.selected' : 'transparent',
        px: 1,
        py: 0.5,
        '&:hover': { bgcolor: isSelected ? 'action.selected' : 'action.hover' },
        transform: CSS.Transform.toString(transform) as string | undefined,
        opacity: isDragging ? 0.4 : 1,
      }}
    >
      {!storeReadOnly && !ctxReadOnly && (
        <Box
          className="block-controls"
          sx={{
            position: 'absolute',
            top: 4,
            right: 4,
            zIndex: 2,
            display: 'flex',
            gap: 0.25,
            bgcolor: 'background.elevated',
            borderRadius: 1.5,
            border: '1px solid',
            borderColor: 'divider',
            boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
            opacity: isSelected || isDragging ? 1 : 0,
            transition: 'opacity 120ms',
            '&:focus-within': { opacity: 1 },
          }}
        >
          <Tooltip title="Переместить выше (Alt+↑)">
            <IconButton size="small" aria-label="Переместить выше" onClick={() => handleMove(-1)} disabled={!canMoveUp}>
              <UpIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Переместить ниже (Alt+↓)">
            <IconButton size="small" aria-label="Переместить ниже" onClick={() => handleMove(1)} disabled={!canMoveDown}>
              <DownIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Перетащить">
            <IconButton size="small" aria-label="Перетащить блок" {...attributes} {...listeners}>
              <DragIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Дублировать">
            <IconButton size="small" aria-label="Дублировать блок" onClick={handleDuplicate}>
              <CopyIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Удалить">
            <IconButton size="small" aria-label="Удалить блок" onClick={handleDelete} color="error">
              <DeleteIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <IconButton size="small" aria-label="Ещё действия" onClick={openMenu}>
            <MoreIcon fontSize="small" />
          </IconButton>
        </Box>
      )}

      <Menu anchorEl={menuAnchor} open={menuAnchor != null} onClose={closeMenu}>
        <MenuItem onClick={handleDuplicate}>Дублировать</MenuItem>
        <Divider />
        <MenuItem onClick={handleDelete} sx={{ color: 'error.main' }}>
          Удалить блок
        </MenuItem>
      </Menu>

      <BlockEditorHost block={block} readOnly={readOnly} />
    </Box>
  );
}

/**
 * Renders the registry editor for a concrete block. The canvas feeds the
 * heterogeneous `LessonBlock` union straight into the entry's union-safe
 * editor adapter — no per-type case in the core; a newly registered block
 * type is editable without touching this component.
 */
function BlockEditorHost({ block, readOnly }: { block: LessonBlockModel; readOnly?: boolean }): ReactNode {
  const Editor = getEditorAny(block.type);
  if (Editor == null) {
    return (
      <Typography variant="body2" color="text.disabled">
        Блок {block.type} — редактирование недоступно
      </Typography>
    );
  }
  return createElement(Editor, { block, readOnly });
}
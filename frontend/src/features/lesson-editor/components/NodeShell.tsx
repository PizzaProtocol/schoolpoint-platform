import { memo, useState, type ReactNode } from 'react';
import { Box, IconButton, Tooltip } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import {
  ArrowUpward as MoveTopIcon,
  DeleteOutline as DeleteIcon,
  DragIndicator as DragIndicatorIcon,
} from '@mui/icons-material';

export interface NodeShellProps {
  children: ReactNode;
  selected?: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onDelete: () => void;
  onResizeStart?: (e: React.MouseEvent) => void;
  showDragHandle?: boolean;
  /** Show move up button (hide if first block) */
  canMoveUp?: boolean;
  /** Show move down button (hide if last block) */
  canMoveDown?: boolean;
  /** Additional sx props for customization */
  sx?: any;
  /** Whether the node is in editing mode */
  isEditing?: boolean;
  /** Whether the node is read-only */
  readOnly?: boolean;
  /** Custom className for the wrapper */
  className?: string;
}

const NodeShell = memo(function NodeShell({
  children,
  selected = false,
  onMoveUp,
  onMoveDown,
  onDelete,
  onResizeStart,
  showDragHandle = true,
  canMoveUp = true,
  canMoveDown = true,
  sx,
  isEditing = false,
  readOnly = false,
  className,
}: NodeShellProps) {
  const theme = useTheme();
  const [hovered, setHovered] = useState(false);

  return (
    <Box
      className={className}
      position="relative"
      sx={{
        ...sx,
        outline: selected ? '2px solid' : 'none',
        outlineColor: selected ? 'primary.main' : 'transparent',
        outlineOffset: 2,
        transition: 'outline-color 120ms ease',
        '&:hover': {
          '& .node-shell-drag-handle': { opacity: 1 },
          '& .node-shell-controls': { opacity: 1 },
          '& .node-shell-resize-handle': { opacity: 1 },
        },
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {children}

      {/* Drag handle - left side, vertically centered */}
      {showDragHandle && !isEditing && !readOnly && (
        <Tooltip title="Переместить блок">
          <Box
            className="node-shell-drag-handle"
            role="button"
            tabIndex={-1}
            aria-label="Переместить блок"
            sx={{
              position: 'absolute',
              left: -28,
              top: '50%',
              transform: 'translateY(-50%)',
              cursor: 'grab',
              zIndex: 10,
              opacity: (hovered || selected) ? 1 : 0,
              transition: 'opacity 120ms ease',
              width: 20,
              height: 20,
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              bgcolor: 'background.paper',
              border: '1px solid',
              borderColor: 'divider',
              boxShadow: 1,
              color: 'text.secondary',
              '&:active': { cursor: 'grabbing' },
              '&:focus-visible': { opacity: 1, outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 1 },
            }}
          >
            <DragIndicatorIcon fontSize="small" />
          </Box>
        </Tooltip>
      )}

      {/* Top-right controls: Move Up + Delete */}
      {!readOnly && (
        <Box className="node-shell-controls" sx={{
          position: 'absolute',
          top: 8,
          right: 8,
          display: 'flex',
          flexDirection: 'column',
          gap: 0.5,
          zIndex: 10,
          opacity: (hovered || selected) ? 1 : 0,
          transition: 'opacity 120ms ease',
        }}>
          {onMoveUp && canMoveUp && (
            <Tooltip title="Переместить вверх">
              <IconButton
                size="small"
                aria-label="Переместить вверх"
                onClick={(event) => {
                  event.stopPropagation();
                  onMoveUp?.();
                }}
                onPointerDownCapture={(event) => event.stopPropagation()}
                onMouseDownCapture={(event) => event.stopPropagation()}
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
                <MoveTopIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
          <Tooltip title="Удалить">
            <IconButton
              size="small"
              aria-label="Удалить"
              color="error"
              onClick={(event) => {
                event.stopPropagation();
                onDelete();
              }}
              onPointerDownCapture={(event) => event.stopPropagation()}
              onMouseDownCapture={(event) => event.stopPropagation()}
              sx={{
                p: 0.4,
                borderRadius: '50%',
                bgcolor: 'background.paper',
                border: '1px solid',
                borderColor: 'divider',
                boxShadow: 1,
                '&:hover': { color: 'error.main', bgcolor: alpha(theme.palette.error.main, 0.08) },
                '&:focus-visible': { outline: '2px solid', outlineColor: 'error.main', outlineOffset: 1 },
              }}
            >
              <DeleteIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      )}

      {/* Resize handle - bottom right */}
      {onResizeStart && !isEditing && !readOnly && (
        <Box
          onMouseDown={onResizeStart}
          className="node-shell-resize-handle"
          sx={{
            position: 'absolute',
            bottom: -4,
            right: -4,
            width: 12,
            height: 12,
            borderRadius: '50%',
            bgcolor: 'primary.main',
            border: '2px solid',
            borderColor: 'background.paper',
            cursor: 'nwse-resize',
            zIndex: 10,
            opacity: (hovered || selected) ? 1 : 0.6,
            transition: 'opacity 120ms ease',
            '&:hover': { opacity: 1 },
          }}
        />
      )}
    </Box>
  );
});

NodeShell.displayName = 'NodeShell';

export default NodeShell;

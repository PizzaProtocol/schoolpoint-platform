import type { ReactNode } from 'react';
import type { SxProps, Theme } from '@mui/material/styles';
import { IconButton, Tooltip } from '@mui/material';
import {
  Visibility as ShowIcon,
  VisibilityOff as HideIcon,
} from '@mui/icons-material';

export interface RetellBlockToggleProps {
  /** Whether the block is currently hidden (action becomes «Показать текст»). */
  hidden: boolean;
  onToggle: () => void;
  testId?: string;
  sx?: SxProps<Theme>;
}

/**
 * Teacher-only eye/eye-off toggle used in lesson/retell mode. The same
 * button hides a visible block and reveals a hidden one; it is never rendered
 * for a student.
 */
export function RetellBlockToggle({
  hidden,
  onToggle,
  testId,
  sx,
}: RetellBlockToggleProps): ReactNode {
  const label = hidden ? 'Показать текст' : 'Скрыть текст';
  return (
    <Tooltip title={label}>
      <IconButton
        type="button"
        size="small"
        className="nodrag nopan"
        aria-label={label}
        data-testid={testId}
        data-retell-hidden={hidden ? 'true' : 'false'}
        // Capture-phase stops keep React Flow's node drag from starting on the
        // wrapper before React dispatches the button's own bubble handlers.
        onPointerDownCapture={(event) => event.stopPropagation()}
        onMouseDownCapture={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}
        onMouseDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          onToggle();
        }}
        sx={{
          p: 0.5,
          borderRadius: '50%',
          bgcolor: 'background.paper',
          border: '1px solid',
          borderColor: 'divider',
          boxShadow: 1,
          color: 'text.secondary',
          '&:hover': { color: 'primary.main', bgcolor: 'action.hover' },
          ...sx,
        }}
      >
        {hidden ? <ShowIcon fontSize="small" /> : <HideIcon fontSize="small" />}
      </IconButton>
    </Tooltip>
  );
}

import type { ReactNode } from 'react';
import {
  Divider,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
} from '@mui/material';
import {
  West as DockLeftIcon,
  East as DockRightIcon,
  South as DockBottomIcon,
  OpenInNew as FreeIcon,
  PushPin as PinIcon,
  PushPinOutlined as PinOutlinedIcon,
  RestartAlt as ResetIcon,
} from '@mui/icons-material';

import type { DockEdge } from './toolbarState';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ToolbarSettingsMenuProps {
  /** Anchor element for the Menu (the ⋮ button). */
  readonly anchorEl: HTMLElement | null;
  /** Whether the menu is open. */
  readonly open: boolean;
  /** Close the menu. */
  readonly onClose: () => void;
  /** Whether the toolbar is currently docked to an edge. */
  readonly isDocked: boolean;
  /** Current dock edge (or 'free' when floating). */
  readonly dockEdge: DockEdge;
  /** Whether the toolbar position is pinned (drag-locked). */
  readonly isPinned: boolean;
  /** Dock the toolbar to the given edge. Pass 'free' to undock. */
  readonly onDockTo: (edge: DockEdge) => void;
  /** Toggle the pinned state. */
  readonly onTogglePin: () => void;
  /** Reset the toolbar to its default position. */
  readonly onResetPosition: () => void;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const DOCK_OPTIONS: {
  edge: DockEdge;
  label: string;
  icon: ReactNode;
}[] = [
  { edge: 'left', label: 'Слева', icon: <DockLeftIcon fontSize="small" /> },
  { edge: 'right', label: 'Справа', icon: <DockRightIcon fontSize="small" /> },
  { edge: 'bottom', label: 'Снизу', icon: <DockBottomIcon fontSize="small" /> },
  { edge: 'free', label: 'Свободное', icon: <FreeIcon fontSize="small" /> },
];

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/**
 * Context menu for toolbar position and behaviour settings.
 *
 * Stateless / controlled: receives all state via props, reports mutations
 * through callbacks. Renders a MUI `<Menu>` anchored to the ⋮ button.
 */
export function ToolbarSettingsMenu({
  anchorEl,
  open,
  onClose,
  isDocked,
  dockEdge,
  isPinned,
  onDockTo,
  onTogglePin,
  onResetPosition,
}: ToolbarSettingsMenuProps): ReactNode {
  const handleDockSelect = (edge: DockEdge): void => {
    onDockTo(edge);
    onClose();
  };

  const handleTogglePin = (): void => {
    onTogglePin();
    onClose();
  };

  const handleReset = (): void => {
    onResetPosition();
    onClose();
  };

  return (
    <Menu
      anchorEl={anchorEl}
      open={open}
      onClose={onClose}
      anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      transformOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      disableRestoreFocus
      slotProps={{ paper: { sx: { maxHeight: 320, width: 220 } } }}
    >
      {/* ── Dock position ─────────────────────────────── */}
      <ListItemText
        primary="Расположение панели"
        slotProps={{
          primary: {
            sx: {
              fontSize: '0.7rem',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: 0.5,
              color: 'text.secondary',
              px: 2,
              pt: 0.75,
              pb: 0.25,
            },
          },
        }}
      />
      {DOCK_OPTIONS.map(({ edge, label, icon }) => {
        const active = isDocked ? dockEdge === edge : edge === 'free';
        return (
          <MenuItem
            key={edge}
            onClick={() => handleDockSelect(edge)}
            selected={active}
          >
            <ListItemIcon>{icon}</ListItemIcon>
            <ListItemText primary={label} />
          </MenuItem>
        );
      })}

      <Divider sx={{ my: 0.5 }} />

      {/* ── Pin toggle ─────────────────────────────────── */}
      <MenuItem onClick={handleTogglePin}>
        <ListItemIcon>
          {isPinned
            ? <PinIcon fontSize="small" />
            : <PinOutlinedIcon fontSize="small" />}
        </ListItemIcon>
        <ListItemText
          primary={isPinned ? 'Открепить панель' : 'Закрепить панель'}
        />
      </MenuItem>

      <Divider sx={{ my: 0.5 }} />

      {/* ── Reset position ─────────────────────────────── */}
      <MenuItem onClick={handleReset}>
        <ListItemIcon>
          <ResetIcon fontSize="small" />
        </ListItemIcon>
        <ListItemText primary="Сбросить положение" />
      </MenuItem>
    </Menu>
  );
}

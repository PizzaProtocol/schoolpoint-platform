import { Box, IconButton, Paper, Tooltip, alpha, type SxProps, type Theme } from '@mui/material';
import type { ReactNode } from 'react';
import {
  Add as AddIcon,
  CenterFocusStrong as FitViewIcon,
  ChevronLeft as CollapseIcon,
  ChevronRight as ExpandIcon,
  Remove as RemoveIcon,
} from '@mui/icons-material';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface CanvasControlsProps {
  /** Zoom in by one step. */
  readonly onZoomIn: () => void;
  /** Zoom out by one step. */
  readonly onZoomOut: () => void;
  /** Fit all content into the visible viewport. */
  readonly onFitView: () => void;
  /** Whether the controls are collapsed to a single expand button. */
  readonly isCollapsed?: boolean;
  /** Toggle between collapsed and expanded states. */
  readonly onToggleCollapse?: () => void;
  /** Disable zoom-in when max zoom is reached. */
  readonly maxZoomReached?: boolean;
  /** Disable zoom-out when min zoom is reached. */
  readonly minZoomReached?: boolean;
  /** Optional live zoom indicator (e.g. `<CanvasZoomLabel />`) rendered
   *  between Zoom In and Zoom Out. Pure display slot — no state lives here. */
  readonly zoomIndicator?: ReactNode;
  /** Extra CSS class on the root element. */
  readonly className?: string;
  /** MUI sx overrides for the root wrapper. */
  readonly sx?: SxProps<Theme>;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const BUTTON_SX: SxProps<Theme> = {
  width: 32,
  height: 32,
  borderRadius: 1.5,
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/**
 * Reusable viewport zoom controls for any canvas.
 *
 * Pure controlled component — no localStorage, no React Flow, no stores.
 * All state and callbacks arrive via props.
 *
 * Renders a vertical glassmorphic strip at bottom-left by default.
 * Use the `sx` prop to reposition (e.g. anchor bottom-right in the lesson
 * canvas with `{ left: 'auto', right: 24, bottom: 24 }`).
 *
 *   Expanded                   Collapsed
 *   ┌─────────┐               ┌─────────┐
 *   │    +    │  Zoom In      │    ›    │  Expand
 *   ├─────────┤               └─────────┘
 *   │  100%   │  Zoom indicator (optional `zoomIndicator` slot)
 *   ├─────────┤
 *   │    −    │  Zoom Out
 *   ├─────────┤
 *   │    ⛶    │  Fit View
 *   ├─────────┤
 *   │    ‹    │  Collapse
 *   └─────────┘
 */
export function CanvasControls({
  onZoomIn,
  onZoomOut,
  onFitView,
  isCollapsed = false,
  onToggleCollapse,
  maxZoomReached = false,
  minZoomReached = false,
  zoomIndicator,
  className,
  sx,
}: CanvasControlsProps) {
  return (
    <Box
      className={className}
      data-testid="canvas-controls"
      sx={{
        position: 'absolute',
        bottom: 24,
        left: 24,
        zIndex: 10,
        pointerEvents: 'auto',
        ...sx,
      }}
    >
      <Paper
        elevation={3}
        sx={{
          p: 0.5,
          borderRadius: 2,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 0.25,
          bgcolor: (theme) => alpha(theme.palette.background.paper, 0.85),
          backdropFilter: 'blur(8px)',
          WebkitBackdropFilter: 'blur(8px)',
          border: '1px solid',
          borderColor: 'divider',
          transition: 'all 200ms ease-in-out',
        }}
      >
        {isCollapsed ? (
          /* ── Collapsed: single expand button ────────────── */
          <Tooltip title="Развернуть панель навигации" placement="right" arrow>
            <IconButton
              size="small"
              aria-label="Развернуть панель навигации"
              data-testid="canvas-controls-toggle"
              onClick={onToggleCollapse}
              sx={BUTTON_SX}
            >
              <ExpandIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        ) : (
          <>
            {/* ── Zoom In ────────────────────────────────── */}
            <Tooltip title="Приблизить" placement="right" arrow>
              <span>
                <IconButton
                  size="small"
                  aria-label="Приблизить"
                  data-testid="canvas-zoom-in"
                  onClick={onZoomIn}
                  disabled={maxZoomReached}
                  sx={BUTTON_SX}
                >
                  <AddIcon fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>

            {/* ── Live zoom indicator (optional slot) ─────── */}
            {zoomIndicator}

            {/* ── Zoom Out ───────────────────────────────── */}
            <Tooltip title="Отдалить" placement="right" arrow>
              <span>
                <IconButton
                  size="small"
                  aria-label="Отдалить"
                  data-testid="canvas-zoom-out"
                  onClick={onZoomOut}
                  disabled={minZoomReached}
                  sx={BUTTON_SX}
                >
                  <RemoveIcon fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>

            {/* ── Fit View ───────────────────────────────── */}
            <Tooltip title="Показать всё" placement="right" arrow>
              <IconButton
                size="small"
                aria-label="Показать всё"
                data-testid="canvas-fit-view"
                onClick={onFitView}
                sx={BUTTON_SX}
              >
                <FitViewIcon fontSize="small" />
              </IconButton>
            </Tooltip>

            {/* ── Collapse toggle ────────────────────────── */}
            {onToggleCollapse && (
              <Tooltip title="Свернуть панель навигации" placement="right" arrow>
                <IconButton
                  size="small"
                  aria-label="Свернуть панель навигации"
                  data-testid="canvas-controls-toggle"
                  onClick={onToggleCollapse}
                  sx={BUTTON_SX}
                >
                  <CollapseIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
          </>
        )}
      </Paper>
    </Box>
  );
}

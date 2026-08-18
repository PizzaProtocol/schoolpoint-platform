import { useCallback, useState, type RefCallback } from 'react';
import type { ReactNode } from 'react';
import { Box, IconButton, Paper, Popover, Tooltip, Typography, useTheme } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { Add as AddIcon, Edit as PencilIcon, Mouse as MouseIcon, PanToolAlt as HandIcon, AutoFixNormal as EraserIcon } from '@mui/icons-material';
import { useCanvasTool, useCanvasTemporaryPan, useCanvasToolStore, useEraserSize, ERASER_SIZES, usePencilColor, PENCIL_COLORS } from '../model/canvasTool';
import type { CanvasTool, EraserSize, PencilColor } from '../model/canvasTool';

/**
 * Compact floating canvas tool palette (Task 5, UI rework 5.1).
 *
 * A small, vertical, icon-only Miro/Figma-style surface at the bottom-left of
 * the canvas, above (never touching) React Flow's zoom controls. It holds ONLY
 * tool state — block selection, viewport and layout stay where they belong
 * (editor store, React Flow, localStorage overlay). No permanent text, no
 * expand/collapse chrome, no duplicate add CTA: the existing «Добавить»
 * button stays the main add-block CTA, this palette's Add icon just opens its
 * menu. The active tool is expressed purely through accent background + icon
 * + subtle border; tooltips (with hotkey) appear only on hover.
 *
 * Eraser size: when the eraser tool is active, clicking the eraser button
 * again opens a Popover with size options (8 / 16 / 32 / 64 px diameter).
 * The popover closes on size selection, tool switch, click-outside, or Escape.
 */

interface CanvasToolbarProps {
  /** Opens the existing Add-block toolbar (hotkey A / palette button). */
  onAddClick: () => void;
}

interface ToolDefinition {
  id: CanvasTool;
  label: string;
  hotkey: string;
  icon: ReactNode;
}

const TOOLS: readonly ToolDefinition[] = [
  { id: 'select', label: 'Выбор', hotkey: 'V', icon: <MouseIcon fontSize="small" /> },
  { id: 'hand', label: 'Рука', hotkey: 'H', icon: <HandIcon fontSize="small" /> },
  { id: 'pencil', label: 'Карандаш', hotkey: 'P', icon: <PencilIcon fontSize="small" /> },
  { id: 'eraser', label: 'Ластик', hotkey: 'E', icon: <EraserIcon fontSize="small" /> },
];

const BUTTON_SIZE = 36;

export function CanvasToolbar({ onAddClick }: CanvasToolbarProps): ReactNode {
  const theme = useTheme();
  const tool = useCanvasTool();
  const temporaryPan = useCanvasTemporaryPan();
  const eraserSize = useEraserSize();
  const pencilColor = usePencilColor();
  const accentBackground = alpha(theme.palette.primary.main, 0.12);
  const accentBorder = alpha(theme.palette.primary.main, 0.35);

  const [sizePanelOpen, setSizePanelOpen] = useState(false);
  const [eraserAnchor, setEraserAnchor] = useState<HTMLButtonElement | null>(null);
  const [colorPanelOpen, setColorPanelOpen] = useState(false);
  const [pencilAnchor, setPencilAnchor] = useState<HTMLButtonElement | null>(null);

  const eraserBtnRef: RefCallback<HTMLButtonElement> = useCallback((node) => {
    setEraserAnchor(node);
  }, []);

  const pencilBtnRef: RefCallback<HTMLButtonElement> = useCallback((node) => {
    setPencilAnchor(node);
  }, []);

  const closeSizePanel = useCallback((): void => {
    setSizePanelOpen(false);
  }, []);

  const selectTool = useCallback((next: CanvasTool): void => {
    useCanvasToolStore.getState().setTool(next);
    setSizePanelOpen(false);
    setColorPanelOpen(false);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }, []);

  const handleEraserClick = useCallback((): void => {
    const current = useCanvasToolStore.getState().tool;
    if (current !== 'eraser') {
      // Switch to eraser — open panel immediately so user can pick size.
      useCanvasToolStore.getState().setTool('eraser');
      setSizePanelOpen(true);
    } else {
      // Already eraser — toggle the size panel.
      setSizePanelOpen((prev) => !prev);
    }
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }, []);

  const selectEraserSize = useCallback((size: EraserSize): void => {
    useCanvasToolStore.getState().setEraserSize(size);
    setSizePanelOpen(false);
  }, []);

  const closeColorPanel = useCallback((): void => {
    setColorPanelOpen(false);
  }, []);

  const handlePencilClick = useCallback((): void => {
    const current = useCanvasToolStore.getState().tool;
    if (current !== 'pencil') {
      useCanvasToolStore.getState().setTool('pencil');
      setColorPanelOpen(true);
    } else {
      setColorPanelOpen((prev) => !prev);
    }
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }, []);

  const selectPencilColor = useCallback((color: PencilColor): void => {
    useCanvasToolStore.getState().setPencilColor(color);
    setColorPanelOpen(false);
  }, []);

  const tooltipTitle = (label: string, hotkey: string): ReactNode => (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      <Typography variant="body2">{label}</Typography>
      <Box component="kbd" sx={{ fontSize: '0.7rem', bgcolor: 'action.hover', borderRadius: 0.5, px: 0.5 }}>
        {hotkey}
      </Box>
    </Box>
  );

  return (
    <>
      <Paper
        data-canvas-toolbar
        elevation={2}
        sx={{
          position: 'absolute',
          left: 12,
          bottom: 120,
          zIndex: 6,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 2,
          p: 0.5,
          borderRadius: 2,
          border: '1px solid',
          borderColor: 'divider',
          bgcolor: 'background.paper',
        }}
      >
        {TOOLS.map((definition) => {
          const active = tool === definition.id && !(definition.id === 'hand' && temporaryPan);
          const isEraser = definition.id === 'eraser';
          const isPencil = definition.id === 'pencil';
          return (
            <Tooltip
              key={definition.id}
              title={tooltipTitle(definition.label, definition.hotkey)}
              placement="right"
              arrow
            >
              <IconButton
                ref={isEraser ? eraserBtnRef : isPencil ? pencilBtnRef : undefined}
                aria-label={definition.label}
                aria-pressed={active}
                aria-expanded={isEraser ? sizePanelOpen : isPencil ? colorPanelOpen : undefined}
                onClick={isEraser ? handleEraserClick : isPencil ? handlePencilClick : () => selectTool(definition.id)}
                size="small"
                sx={{
                  width: BUTTON_SIZE,
                  height: BUTTON_SIZE,
                  borderRadius: 1.5,
                  color: active ? 'primary.main' : 'text.primary',
                  bgcolor: active ? accentBackground : 'transparent',
                  border: '1px solid',
                  borderColor: active ? accentBorder : 'transparent',
                  position: 'relative',
                  '&:hover': {
                    bgcolor: active ? alpha(theme.palette.primary.main, 0.18) : 'action.hover',
                  },
                  transition: 'background-color 120ms ease, color 120ms ease, border-color 120ms ease',
                }}
              >
                {definition.icon}
                {isPencil && active && (
                  <Box
                    sx={{
                      position: 'absolute',
                      bottom: 2,
                      right: 2,
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      bgcolor: pencilColor,
                      border: `1px solid ${theme.palette.divider}`,
                    }}
                  />
                )}
              </IconButton>
            </Tooltip>
          );
        })}

        <Tooltip title={tooltipTitle('Добавить блок', 'A')} placement="right" arrow>
          <IconButton
            aria-label="Добавить блок"
            onClick={onAddClick}
            size="small"
            sx={{
              width: BUTTON_SIZE,
              height: BUTTON_SIZE,
              borderRadius: 1.5,
              color: 'text.primary',
              '&:hover': { bgcolor: 'action.hover' },
              transition: 'background-color 120ms ease, color 120ms ease',
            }}
          >
            <AddIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Paper>

      {/* Eraser size panel — horizontal, slides out from the eraser button. */}
      <Popover
        open={sizePanelOpen}
        anchorEl={eraserAnchor}
        onClose={closeSizePanel}
        anchorOrigin={{ vertical: 'center', horizontal: 'right' }}
        transformOrigin={{ vertical: 'center', horizontal: 'left' }}
        slotProps={{
          paper: {
            sx: {
              mt: 0,
              py: 1,
              px: 1,
              borderRadius: 3,
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: 'background.paper',
              boxShadow: 2,
              animation: sizePanelOpen ? 'eraserPanelIn 180ms cubic-bezier(0.2,0.8,0.2,1) forwards' : undefined,
              '@keyframes eraserPanelIn': {
                from: { opacity: 0, transform: 'translateX(-10px) scale(0.96)' },
                to: { opacity: 1, transform: 'translateX(0) scale(1)' },
              },
            },
          },
        }}
      >
        <Box sx={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 0.5 }}>
          {ERASER_SIZES.map((size) => {
            const selected = eraserSize === size;
            return (
              <IconButton
                key={size}
                aria-label={`Размер ластика ${size} пикселей`}
                aria-pressed={selected}
                onClick={() => selectEraserSize(size)}
                size="small"
                sx={{
                  width: 44,
                  height: 44,
                  borderRadius: '50%',
                  color: selected ? 'primary.main' : 'text.secondary',
                  bgcolor: selected ? accentBackground : 'transparent',
                  border: '1px solid',
                  borderColor: selected ? accentBorder : 'transparent',
                  fontSize: '0.65rem',
                  fontWeight: selected ? 700 : 400,
                  '&:hover': {
                    bgcolor: selected ? alpha(theme.palette.primary.main, 0.18) : 'action.hover',
                    transform: 'scale(1.05)',
                  },
                  transition: 'background-color 120ms ease, color 120ms ease, border-color 120ms ease, transform 120ms ease',
                }}
              >
                {size}
              </IconButton>
            );
          })}
        </Box>
      </Popover>

      {/* Pencil color panel — horizontal, slides out from the pencil button. */}
      <Popover
        open={colorPanelOpen}
        anchorEl={pencilAnchor}
        onClose={closeColorPanel}
        anchorOrigin={{ vertical: 'center', horizontal: 'right' }}
        transformOrigin={{ vertical: 'center', horizontal: 'left' }}
        slotProps={{
          paper: {
            sx: {
              mt: 0,
              py: 1,
              px: 1,
              borderRadius: 3,
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: 'background.paper',
              boxShadow: 2,
              animation: colorPanelOpen ? 'pencilPanelIn 180ms cubic-bezier(0.2,0.8,0.2,1) forwards' : undefined,
              '@keyframes pencilPanelIn': {
                from: { opacity: 0, transform: 'translateX(-10px) scale(0.96)' },
                to: { opacity: 1, transform: 'translateX(0) scale(1)' },
              },
            },
          },
        }}
      >
        <Box sx={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 0.5 }}>
          {PENCIL_COLORS.map((color) => {
            const selected = pencilColor === color;
            return (
              <IconButton
                key={color}
                aria-label={`Цвет ${color}`}
                aria-pressed={selected}
                onClick={() => selectPencilColor(color)}
                size="small"
                sx={{
                  width: 36,
                  height: 36,
                  borderRadius: '50%',
                  bgcolor: color,
                  border: selected
                    ? `2px solid ${theme.palette.primary.main}`
                    : `1px solid ${theme.palette.divider}`,
                  boxShadow: selected ? `0 0 0 2px ${theme.palette.background.paper}` : 'none',
                  '&:hover': {
                    bgcolor: color,
                    transform: 'scale(1.1)',
                  },
                  transition: 'transform 120ms ease, box-shadow 120ms ease',
                }}
              />
            );
          })}
        </Box>
      </Popover>
    </>
  );
}

import { useCallback, useEffect, useRef, useState, type RefCallback, type ReactNode } from 'react';
import {
  Box,
  Divider,
  IconButton,
  Paper,
  Portal,
  Popover,
  Tooltip,
  Menu,
  MenuItem,
  ListItemIcon,
  ListItemText,
  useTheme,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import {
  Add as AddIcon,
  Edit as PencilIcon,
  Mouse as MouseIcon,
  PanToolAlt as HandIcon,
  AutoFixNormal as EraserIcon,
  DragIndicator as GripIcon,
  ChevronLeft as CollapseIcon,
  MoreVert as MoreIcon,
  AutoAwesome as AiIcon,
  Upload as UploadIcon,
  LibraryMusic as LibraryIcon,
  NoteOutlined as NoteOutlinedIcon,
} from '@mui/icons-material';

import { ToolbarToolButton } from './ToolbarToolButton';
import { ToolbarSettingsMenu } from './ToolbarSettingsMenu';
import { AddBlockPopover } from './AddBlockPopover';
import { useDraggableToolbar } from './useDraggableToolbar';
import { setPendingAudioFile, requestAudioPick } from '../audioPickRequest';
import type { AddBlockTool, EditorContext } from './blockToolTypes';

// ── Sticky note color palette ─────────────────────────────
/**
 * Order of sticky note colors for the flyout palette.
 * Mirrors STICKY_NOTE_COLORS from lesson-editor model.
 */
const COLOR_ORDER: readonly [
  'SUNSHINE',
  'LAVENDER',
  'SKY',
  'MINT',
  'ROSE',
  'CLOUD',
] = [
  'SUNSHINE',
  'LAVENDER',
  'SKY',
  'MINT',
  'ROSE',
  'CLOUD',
];

/** Hex values for each sticky note color (mirrors STICKY_NOTE_COLORS). */
const STICKY_NOTE_COLOR_HEX: Record<string, string> = {
  SUNSHINE: '#FFE58A',
  LAVENDER: '#DCCEFF',
  SKY: '#BFE6FF',
  MINT: '#BCEEDC',
  ROSE: '#FFD1DF',
  CLOUD: '#E5E7EB',
};

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type EditorTool = 'select' | 'hand' | 'pencil' | 'eraser' | 'ai' | 'sticky';

export interface EditorToolbarProps {
  /** Required editor context for filtering available block tools. */
  readonly editorContext: EditorContext;
  /** Currently active canvas tool. */
  readonly activeTool?: EditorTool;
  /** Called when the user picks a different canvas tool. */
  readonly onToolChange?: (tool: EditorTool) => void;
  /** Called when the user selects a block tool from the add-menu. May return the created block id. */
  readonly onAddBlock: (tool: AddBlockTool) => string | null | void;
  /** Disable the entire toolbar (e.g. read-only mode). */
  readonly disabled?: boolean;
  /** Current pencil stroke color (shown as badge on pencil button). */
  readonly pencilColor?: string;
  /** Called when the user picks a new pencil color. */
  readonly onPencilColorChange?: (color: string) => void;
  /** Current eraser diameter in screen pixels. */
  readonly eraserSize?: number;
  /** Called when the user picks a new eraser size. */
  readonly onEraserSizeChange?: (size: number) => void;
  /**
   * Imperatively open the add-block menu (e.g. triggered by hotkey A).
   * When this prop changes from `undefined` → `true` the menu opens.
   * The parent is responsible for toggling it back to `false` after consumption.
   */
  readonly openAddMenu?: boolean;
  /** Called once when the menu opens via `openAddMenu` so the parent can reset the flag. */
  readonly onAddMenuOpened?: () => void;
  /**
   * Imperatively open the sticky note color palette (e.g. from '+' menu or hotkey S).
   * When this prop changes from `undefined` → `true` the palette opens.
   * The parent is responsible for toggling it back to `false` after consumption.
   */
  readonly openStickyPalette?: boolean;
  /** Called once when the sticky palette opens via `openStickyPalette`. */
  readonly onStickyPaletteOpened?: () => void;
  /** Called when the user selects a sticky note color from the flyout. */
  readonly onStickyNoteColorSelect?: (color: string, event?: { clientX: number; clientY: number }) => void;
  /** Whether sticky note placement mode is active. */
  readonly stickyNotePlacementActive?: boolean;
  /** The currently pending sticky note color (for visual indication in palette). */
  readonly pendingStickyColor?: string | null;
  /** Optional CSS class for the toolbar Paper. */
  readonly className?: string;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Estimated editor header height (px). Toolbar cannot be dragged under it. */
const HEADER_HEIGHT = 64;
/** Toolbar width when expanded. Used for clamping calculations. */
const TOOLBAR_WIDTH = 56;
/** Sticky palette dimensions used to keep the flyout inside the viewport. */
const PALETTE_WIDTH = 136;
const PALETTE_HEIGHT = 184;
/** Max toolbar height when fully expanded with all tools. */
const TOOLBAR_MAX_HEIGHT = 400;

/** Eraser size presets — DIAMETER in screen pixels. */
const ERASER_SIZES = [8, 16, 32, 64] as const;
type EraserSize = (typeof ERASER_SIZES)[number];

/** Pencil drawing color presets (canonical #RRGGBB). */
const PENCIL_COLORS = [
  '#000000',
  '#FFFFFF',
  '#EF4444',
  '#F97316',
  '#FACC15',
  '#22C55E',
  '#3B82F6',
  '#8B5CF6',
  '#EC4899',
] as const;

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/**
 * Unified canvas toolbar used by every editor on the platform.
 *
 * Renders a draggable, collapsible, dockable vertical strip:
 *
 *   ┌──────────┐
 *   │  ──────  │  ← drag handle
 *   │  Select  │  V
 *   │  Pan     │  H
 *   │  Pencil  │  P  (with color badge)
 *   │  Eraser  │  E  (with size popover)
 *   │  AI      │  (future)
 *   ├──────────┤
 *   │  Add (+) │  → opens block-creation menu
 *   ├──────────┤
 *   │ Collapse │  T
 *   │ Pin      │
 *   │ Dock L/R/B
 *   │ Reset    │
 *   └──────────┘
 *
 * The toolbar is fully controlled: all state arrives via props, all
 * mutations go through callbacks. It knows NOTHING about Zustand,
 * React Flow, or DOM nodes.
 */
export function EditorToolbar({
  editorContext,
  activeTool = 'select',
  onToolChange,
  onAddBlock,
  disabled = false,
  pencilColor = '#5c6bc0',
  onPencilColorChange,
  eraserSize = 32,
  onEraserSizeChange,
  openAddMenu: openAddMenuProp,
  onAddMenuOpened,
  openStickyPalette,
  onStickyPaletteOpened,
  onStickyNoteColorSelect,
  stickyNotePlacementActive = false,
  pendingStickyColor = null,
  className,
}: EditorToolbarProps): ReactNode {
  const theme = useTheme();
  const accentBackground = alpha(theme.palette.primary.main, 0.12);
  const accentBorder = alpha(theme.palette.primary.main, 0.35);

  const [audioMenuAnchor, setAudioMenuAnchor] = useState<HTMLElement | null>(null);
  const audioFileInputRef = useRef<HTMLInputElement | null>(null);

  // ── Block menu state ────────────────────────────────────
  const [addMenuAnchor, setAddMenuAnchor] = useState<HTMLButtonElement | null>(null);

  // ── Imperative add-menu open (for hotkey A) ─────────────
  const addButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (openAddMenuProp && !disabled) {
      setAddMenuAnchor(addButtonRef.current);
      onAddMenuOpened?.();
    }
  }, [openAddMenuProp, disabled, onAddMenuOpened]);

  // ── Draggable toolbar hook ──────────────────────────────
  const containerRef = useRef<HTMLDivElement>(null);
  const [measuredHeight, setMeasuredHeight] = useState(TOOLBAR_MAX_HEIGHT);
  const measureRef: RefCallback<HTMLDivElement> = useCallback((node) => {
    if (node != null) {
      containerRef.current = node;
      const ro = new ResizeObserver((entries) => {
        for (const entry of entries) {
          setMeasuredHeight(entry.contentRect.height);
        }
      });
      ro.observe(node);
      setMeasuredHeight(node.getBoundingClientRect().height);
      return () => ro.disconnect();
    }
    return undefined;
  }, []);

  const {
    position,
    isCollapsed,
    isPinned,
    isDocked,
    dockEdge,
    isDragging,
    dragHandleProps,
    toggleCollapsed,
    togglePinned,
    dockTo,
    resetToDefault,
  } = useDraggableToolbar(HEADER_HEIGHT, TOOLBAR_WIDTH, measuredHeight);

  const openPaletteToLeft =
    dockEdge === 'right' ||
    (typeof window !== 'undefined' &&
      position.x + TOOLBAR_WIDTH + 8 + PALETTE_WIDTH > window.innerWidth - 8);
  const paletteLeft = openPaletteToLeft
    ? Math.max(8, position.x - PALETTE_WIDTH - 8)
    : position.x + TOOLBAR_WIDTH + 8;
  const paletteTop =
    typeof window !== 'undefined'
      ? Math.min(
          Math.max(HEADER_HEIGHT + 8, position.y),
          window.innerHeight - PALETTE_HEIGHT - 16,
        )
      : position.y + 40;

  // ── Global hotkey: T toggles collapsed state ────────────
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      const target = e.target;
      if (target instanceof HTMLElement) {
        const tag = target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (target.isContentEditable) return;
      }
      if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        toggleCollapsed();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleCollapsed]);

  // ── Eraser size popover ─────────────────────────────────
  const [sizePanelOpen, setSizePanelOpen] = useState(false);
  const [eraserAnchor, setEraserAnchor] = useState<HTMLButtonElement | null>(null);

  // ── Sticky note color palette flyout ─────────────────────
  const [stickyPanelOpen, setStickyPanelOpen] = useState(false);

  const closeStickyPanel = useCallback((): void => {
    setStickyPanelOpen(false);
  }, [setStickyPanelOpen]);

  const eraserBtnRef: RefCallback<HTMLButtonElement> = useCallback((node) => {
    setEraserAnchor(node);
  }, []);

  const closeSizePanel = useCallback((): void => {
    setSizePanelOpen(false);
  }, []);

  const handleEraserClick = useCallback((): void => {
    setStickyPanelOpen(false);
    if (activeTool !== 'eraser') {
      onToolChange?.('eraser');
      setSizePanelOpen(true);
    } else {
      setSizePanelOpen((prev) => !prev);
    }
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }, [activeTool, onToolChange, setStickyPanelOpen]);

  const selectEraserSize = useCallback((size: EraserSize): void => {
    onEraserSizeChange?.(size);
    setSizePanelOpen(false);
  }, [onEraserSizeChange]);

  // ── Pencil color popover ────────────────────────────────
  const [colorPanelOpen, setColorPanelOpen] = useState(false);
  const [pencilAnchor, setPencilAnchor] = useState<HTMLButtonElement | null>(null);

  const pencilBtnRef: RefCallback<HTMLButtonElement> = useCallback((node) => {
    setPencilAnchor(node);
  }, []);

  const closeColorPanel = useCallback((): void => {
    setColorPanelOpen(false);
  }, []);

  const handlePencilClick = useCallback((): void => {
    setStickyPanelOpen(false);
    if (activeTool !== 'pencil') {
      onToolChange?.('pencil');
      setColorPanelOpen(true);
    } else {
      setColorPanelOpen((prev) => !prev);
    }
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }, [activeTool, onToolChange, setStickyPanelOpen]);

  const selectPencilColor = useCallback((color: string): void => {
    onPencilColorChange?.(color);
    setColorPanelOpen(false);
  }, [onPencilColorChange]);

  // ── Imperative sticky palette open (for '+' menu) ─────────
  useEffect(() => {
    if (openStickyPalette && !disabled) {
      setSizePanelOpen(false);
      setColorPanelOpen(false);
      setStickyPanelOpen(true);
      onStickyPaletteOpened?.();
    }
  }, [openStickyPalette, disabled, onStickyPaletteOpened]);

  // ── Global hotkey: S toggles sticky palette ───────────────
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      const target = e.target;
      if (target instanceof HTMLElement) {
        const tag = target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (target.isContentEditable) return;
      }
      if (
        disabled ||
        e.repeat ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        (e.key !== 's' && e.key !== 'S')
      ) {
        return;
      }

      e.preventDefault();
      setSizePanelOpen(false);
      setColorPanelOpen(false);
      onToolChange?.('sticky');
      setStickyPanelOpen((prev) => !prev);
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [disabled, onToolChange]);

  // ── Click outside to close sticky palette ─────────────────
  useEffect(() => {
    if (!stickyPanelOpen) return;
    const handlePointerDown = (e: PointerEvent): void => {
      const target = e.target;
      if (!(target instanceof Element)) return;
      if (!target.closest('[data-sticky-palette]') && !target.closest('[data-toolbar-button]')) {
        closeStickyPanel();
      }
    };
    window.addEventListener('pointerdown', handlePointerDown, true);
    return () => window.removeEventListener('pointerdown', handlePointerDown, true);
  }, [stickyPanelOpen, closeStickyPanel]);

  const handleStickyClick = useCallback(
    (e: React.MouseEvent<HTMLElement>): void => {
      e.preventDefault();
      e.stopPropagation();

      if (disabled) return;

      setSizePanelOpen(false);
      setColorPanelOpen(false);
      onToolChange?.('sticky');
      setStickyPanelOpen((prev) => !prev);
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    },
    [disabled, onToolChange, setStickyPanelOpen],
  );

  // ── Tool selection ──────────────────────────────────────
  const selectTool = useCallback((next: EditorTool): void => {
    onToolChange?.(next);
    setSizePanelOpen(false);
    setColorPanelOpen(false);
    setStickyPanelOpen(false);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }, [onToolChange, setStickyPanelOpen]);

  // ── Add-block menu ──────────────────────────────────────
  const handleCloseAddMenu = useCallback(() => {
    setAddMenuAnchor(null);
  }, []);

  // ── Settings menu ───────────────────────────────────────
  const [settingsMenuAnchor, setSettingsMenuAnchor] = useState<HTMLButtonElement | null>(null);
  const moreMenuAnchorRef = useRef<HTMLButtonElement | null>(null);

  const handleSelectBlockTool = useCallback(
    (tool: AddBlockTool) => {
      if (tool === 'AUDIO') {
        // Open source menu instead of immediate creation
        setAudioMenuAnchor(addButtonRef.current);
        return;
      }
      handleCloseAddMenu();
      onAddBlock(tool);
    },
    [onAddBlock, handleCloseAddMenu, addButtonRef, setAudioMenuAnchor],
  );

  const handleNativeAudioFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      setPendingAudioFile(file);
      onAddBlock('AUDIO');
    },
    [onAddBlock],
  );

  const handleAudioSourceSelect = useCallback(
    (source: 'upload' | 'existing') => {
      setAudioMenuAnchor(null);
      handleCloseAddMenu();
      if (source === 'upload') {
        audioFileInputRef.current?.click();
        return;
      }
      const blockId = onAddBlock('AUDIO');
      requestAudioPick(typeof blockId === 'string' && blockId.length > 0 ? blockId : undefined, 'existing');
    },
    [onAddBlock, handleCloseAddMenu, setAudioMenuAnchor],
  );

  // ── Tool definitions ────────────────────────────────────
  const isHandTemp = activeTool === 'hand'; // simplified: no temporary pan concept in shared

  const toolButtons: Array<{
    id: EditorTool;
    label: string;
    hotkey: string;
    icon: ReactNode;
    ref?: RefCallback<HTMLButtonElement>;
    onClick: (e: React.MouseEvent<HTMLElement>) => void;
    badge?: ReactNode;
  }> = [
    { id: 'select', label: 'Выбор', hotkey: 'V', icon: <MouseIcon fontSize="small" />, onClick: () => selectTool('select') },
    { id: 'hand', label: 'Рука', hotkey: 'H', icon: <HandIcon fontSize="small" />, onClick: () => selectTool('hand') },
    { id: 'pencil', label: 'Карандаш', hotkey: 'P', icon: <PencilIcon fontSize="small" />, ref: pencilBtnRef, onClick: handlePencilClick,
      badge: activeTool === 'pencil' ? (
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
      ) : undefined,
    },
    { id: 'eraser', label: 'Ластик', hotkey: 'E', icon: <EraserIcon fontSize="small" />, ref: eraserBtnRef, onClick: handleEraserClick },
    {
      id: 'sticky',
      label: 'Стикер',
      hotkey: 'S',
      icon: <NoteOutlinedIcon fontSize="small" />,
      onClick: handleStickyClick,
    },
    { id: 'ai', label: 'AI помощник', hotkey: '', icon: <AiIcon fontSize="small" />, onClick: () => selectTool('ai') },
  ];

  // ── Render: Collapsed pill ──────────────────────────────
  const activeDef = toolButtons.find((t) => t.id === activeTool) ?? toolButtons[0];

  return (
    <Portal>
      <>
        {/* ── Collapsed state: standalone compact trigger pill ── */}
        {isCollapsed ? (
          <Tooltip title="Развернуть панель инструментов (T)" placement="right" arrow>
            <Box
              data-canvas-toolbar
              data-collapsed-pill
              {...dragHandleProps}
              onClick={toggleCollapsed}
              sx={{
                position: 'fixed',
                left: position.x,
                top: position.y,
                zIndex: 1200,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 44,
                height: 44,
                borderRadius: 2,
                bgcolor: alpha(theme.palette.background.paper, 0.95),
                border: '2px solid',
                borderColor: isDragging ? 'primary.main' : alpha(theme.palette.primary.main, 0.4),
                boxShadow: isDragging
                  ? '0 4px 24px rgba(0,0,0,0.4)'
                  : '0 2px 12px rgba(0,0,0,0.25)',
                backdropFilter: 'blur(12px)',
                WebkitBackdropFilter: 'blur(12px)',
                color: 'primary.main',
                cursor: isPinned ? 'default' : isDragging ? 'grabbing' : 'grab',
                touchAction: 'none',
                userSelect: 'none',
                transition: isDragging
                  ? 'none'
                  : 'left 200ms cubic-bezier(0.4,0,0.2,1), top 200ms cubic-bezier(0.4,0,0.2,1), box-shadow 120ms ease, border-color 120ms ease, transform 120ms ease',
                willChange: isDragging ? 'left, top' : 'auto',
                '&:hover': {
                  bgcolor: alpha(theme.palette.background.paper, 1),
                  borderColor: 'primary.main',
                  boxShadow: '0 4px 20px rgba(0,0,0,0.35)',
                  transform: 'scale(1.05)',
                },
              }}
            >
              {activeDef.icon}
            </Box>
          </Tooltip>
        ) : (
          /* ── Expanded state: full toolbar ── */
          <Paper
            ref={measureRef}
            data-canvas-toolbar
            elevation={4}
            className={className}
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).closest('[data-toolbar-button]') == null) {
                dragHandleProps.onPointerDown(e);
              }
            }}
            sx={{
              position: 'fixed',
              left: position.x,
              top: position.y,
              zIndex: 1200,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 0.5,
              p: 0.5,
              borderRadius: 2,
              border: '1px solid',
              borderColor: isDragging ? 'primary.main' : 'divider',
              bgcolor: alpha(theme.palette.background.paper, 0.95),
              backdropFilter: 'blur(12px)',
              WebkitBackdropFilter: 'blur(12px)',
              boxShadow: isDragging ? '0 4px 24px rgba(0,0,0,0.4)' : '0 2px 12px rgba(0,0,0,0.2)',
              transition: isDragging ? 'none' : 'left 200ms cubic-bezier(0.4,0,0.2,1), top 200ms cubic-bezier(0.4,0,0.2,1), box-shadow 120ms ease, border-color 120ms ease',
              willChange: isDragging ? 'left, top' : 'auto',
              maxHeight: '80vh',
              overflowY: 'auto',
              overflowX: 'hidden',
              '&::-webkit-scrollbar': { width: 4 },
              '&::-webkit-scrollbar-thumb': { bgcolor: 'action.hover', borderRadius: 2 },
            }}
          >
            {/* Drag handle */}
            <Box
              data-drag-handle
              {...dragHandleProps}
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 28,
                height: 20,
                borderRadius: 1,
                color: 'text.secondary',
                mb: 0.25,
                '&:hover': { color: 'text.primary', bgcolor: 'action.hover' },
                transition: 'color 120ms ease, background-color 120ms ease',
              }}
            >
              <GripIcon sx={{ fontSize: 16 }} />
            </Box>

            <Divider sx={{ width: '80%', my: 0.25 }} />

            {/* Tool buttons */}
            {toolButtons.map((definition) => {
              const isStickySelected = definition.id === 'sticky' && Boolean(stickyNotePlacementActive || stickyPanelOpen);
              const active =
                (activeTool === definition.id && !(definition.id === 'hand' && isHandTemp)) ||
                (definition.id === 'hand' && isHandTemp) ||
                isStickySelected;
              return (
                <Box key={definition.id} data-toolbar-button>
                  <ToolbarToolButton
                    label={definition.label}
                    hotkey={definition.hotkey}
                    active={active}
                    icon={definition.icon}
                    badge={definition.badge}
                    onClick={definition.onClick}
                    ref={definition.ref}
                  />
                </Box>
              );
            })}

            {/* Add block button */}
            <Box data-toolbar-button>
              <ToolbarToolButton
                label="Добавить блок"
                hotkey="A"
                icon={<AddIcon fontSize="small" />}
                onClick={() => {
                  if (!disabled) {
                    setAddMenuAnchor(addButtonRef.current);
                  }
                }}
                ref={addButtonRef}
              />
            </Box>

            <Divider sx={{ width: '80%', my: 0.25 }} />

            {/* ── Footer: Collapse + More Settings ── */}
            <Box data-toolbar-button sx={{ display: 'flex', gap: 0.25 }}>
              <Tooltip title="Свернуть панель (T)" placement="right" arrow>
                <IconButton
                  aria-label="Свернуть панель инструментов"
                  size="small"
                  onClick={toggleCollapsed}
                  sx={{
                    width: 28,
                    height: 28,
                    borderRadius: 1,
                    color: 'text.secondary',
                    '&:hover': { color: 'text.primary', bgcolor: 'action.hover' },
                    transition: 'color 120ms ease, background-color 120ms ease',
                  }}
                >
                  <CollapseIcon sx={{ fontSize: 16 }} />
                </IconButton>
              </Tooltip>

              <Tooltip title="Настройки панели" placement="right" arrow>
                <IconButton
                  ref={moreMenuAnchorRef}
                  aria-label="Настройки панели инструментов"
                  aria-haspopup="menu"
                  size="small"
                  onClick={(e) => setSettingsMenuAnchor(e.currentTarget)}
                  sx={{
                    width: 28,
                    height: 28,
                    borderRadius: 1,
                    color: 'text.secondary',
                    '&:hover': { color: 'text.primary', bgcolor: 'action.hover' },
                    transition: 'color 120ms ease, background-color 120ms ease',
                  }}
                >
                  <MoreIcon sx={{ fontSize: 16 }} />
                </IconButton>
              </Tooltip>
            </Box>
          </Paper>
        )}

        {/* ── Settings menu ──────────────────────────── */}
        <ToolbarSettingsMenu
          anchorEl={settingsMenuAnchor}
          open={settingsMenuAnchor != null}
          onClose={() => setSettingsMenuAnchor(null)}
          isDocked={isDocked}
          dockEdge={dockEdge}
          isPinned={isPinned}
          onDockTo={dockTo}
          onTogglePin={togglePinned}
          onResetPosition={resetToDefault}
        />

        {/* ── Eraser size panel ─────────────────────────── */}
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
                animation: sizePanelOpen
                  ? 'eraserPanelIn 180ms cubic-bezier(0.2,0.8,0.2,1) forwards'
                  : undefined,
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
                    transition:
                      'background-color 120ms ease, color 120ms ease, border-color 120ms ease, transform 120ms ease',
                  }}
                >
                  {size}
                </IconButton>
              );
            })}
          </Box>
        </Popover>

        {/* ── Pencil color panel ─────────────────────────── */}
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
                animation: colorPanelOpen
                  ? 'pencilPanelIn 180ms cubic-bezier(0.2,0.8,0.2,1) forwards'
                  : undefined,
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
                    '&:hover': { bgcolor: color, transform: 'scale(1.1)' },
                    transition: 'transform 120ms ease, box-shadow 120ms ease',
                  }}
                />
              );
            })}
          </Box>
        </Popover>

        {/* ── Sticky note color palette flyout ───────────────────── */}
        {/* We use a Paper positioned relative to the toolbar instead of a Popover to avoid
             focus/aria-hidden conflicts and allow imperative opening from '+' menu or hotkey. */}
        {stickyPanelOpen && (
          <Paper
            data-sticky-palette
            elevation={8}
            sx={{
              position: 'fixed',
              left: paletteLeft,
              top: paletteTop,
              zIndex: 1300,
              p: 1.5,
              borderRadius: '12px',
              boxShadow: '0 8px 24px rgba(0,0,0,0.18)',
              bgcolor: 'background.paper',
              border: '1px solid',
              borderColor: 'divider',
              minWidth: 'fit-content',
            }}
          >
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 1.25 }}>
              {COLOR_ORDER.map((colorKey) => {
                const isPending = pendingStickyColor === colorKey;
                return (
                  <Box
                    key={colorKey}
                    component="button"
                    type="button"
                    tabIndex={0}
                    role="menuitemradio"
                    aria-checked={isPending}
                    aria-label={STICKY_NOTE_COLOR_HEX[colorKey] ? `Выбрать цвет ${colorKey}` : colorKey}
                    onClick={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      onStickyNoteColorSelect?.(colorKey, { clientX: e.clientX, clientY: e.clientY });
                      closeStickyPanel();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') closeStickyPanel();
                    }}
                    sx={{
                      width: 44,
                      height: 44,
                      minWidth: 44,
                      minHeight: 44,
                      bgcolor: STICKY_NOTE_COLOR_HEX[colorKey],
                      borderRadius: '2px',
                      border: '1px solid',
                      borderColor: 'rgba(0,0,0,0.08)',
                      boxShadow: '0 2px 4px rgba(0,0,0,0.12)',
                      cursor: 'pointer',
                      transition: 'transform 0.12s ease, box-shadow 0.12s ease',
                      '&:hover': {
                        transform: 'translateY(-2px)',
                        boxShadow: '0 6px 12px rgba(0,0,0,0.18)',
                      },
                      '&:focus-visible': {
                        outline: '2px solid',
                        outlineColor: 'primary.main',
                        outlineOffset: 2,
                      },
                    }}
                  />
                );
              })}
            </Box>
          </Paper>
        )}

        {/* ── Block-creation menu ─────────────────────────── */}
        <AddBlockPopover
          anchorEl={addMenuAnchor}
          open={addMenuAnchor != null}
          onClose={handleCloseAddMenu}
          editorContext={editorContext}
          onSelect={handleSelectBlockTool}
          disabled={disabled}
        />

        <Menu
          anchorEl={audioMenuAnchor}
          open={Boolean(audioMenuAnchor)}
          onClose={() => setAudioMenuAnchor(null)}
          anchorOrigin={{ vertical: 'center', horizontal: 'right' }}
          transformOrigin={{ vertical: 'center', horizontal: 'left' }}
          slotProps={{
            paper: { sx: { minWidth: 220, borderRadius: 2, boxShadow: 3 } },
          }}
        >
          <MenuItem onClick={() => handleAudioSourceSelect('upload')}>
            <ListItemIcon>
              <UploadIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText primary="Загрузить с компьютера" />
          </MenuItem>
          <MenuItem onClick={() => handleAudioSourceSelect('existing')}>
            <ListItemIcon>
              <LibraryIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText primary="Выбрать из упражнения" />
          </MenuItem>
        </Menu>

        <input
          ref={audioFileInputRef}
          type="file"
          accept="audio/*,.mp3,.wav,.ogg,.m4a,.weba"
          style={{ display: 'none' }}
          onChange={handleNativeAudioFileChange}
        />
      </>
    </Portal>
  );
}

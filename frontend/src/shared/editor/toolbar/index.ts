// ── Types ──────────────────────────────────────────────────
export type { AddBlockTool, BlockToolCategory, BlockToolDefinition, EditorContext } from './blockToolTypes';

// ── Registry ───────────────────────────────────────────────
export { BLOCK_TOOL_REGISTRY, BLOCK_TOOL_CATEGORIES, getBlocksForContext } from './blockToolRegistry';

// ── Toolbar state persistence ──────────────────────────────
export { loadToolbarState, saveToolbarState, DEFAULT_TOOLBAR_STATE } from './toolbarState';
export type { ToolbarState, DockEdge } from './toolbarState';

// ── Draggable toolbar hook ─────────────────────────────────
export { useDraggableToolbar } from './useDraggableToolbar';

// ── Components ─────────────────────────────────────────────
export { EditorToolbar } from './EditorToolbar';
export type { EditorToolbarProps, EditorTool } from './EditorToolbar';

export { ToolbarToolButton } from './ToolbarToolButton';

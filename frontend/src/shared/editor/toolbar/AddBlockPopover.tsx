import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Box,
  Chip,
  Divider,
  InputAdornment,
  ListSubheader,
  MenuItem,
  Menu,
  TextField,
} from '@mui/material';
import {
  Search as SearchIcon,
  Clear as ClearIcon,
} from '@mui/icons-material';

import { BLOCK_TOOL_CATEGORIES, getBlocksForContext } from './blockToolRegistry';
import type { AddBlockTool, BlockToolCategory, BlockToolDefinition, EditorContext } from './blockToolTypes';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface AddBlockPopoverProps {
  /** Anchor element for the Menu. */
  readonly anchorEl: HTMLElement | null;
  /** Whether the menu is open. */
  readonly open: boolean;
  /** Close the menu. */
  readonly onClose: () => void;
  /** Editor context to filter available blocks. */
  readonly editorContext: EditorContext;
  /** Called when the user selects a block tool. */
  readonly onSelect: (tool: AddBlockTool) => void;
  /** Whether block creation is disabled. */
  readonly disabled?: boolean;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Category rendering order. */
const CATEGORY_ORDER: BlockToolCategory[] = ['CONTENT', 'INTERACTIVE', 'MEDIA', 'SPECIAL'];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Group definitions by category, preserving array order.
 */
function groupByCategory(
  definitions: readonly BlockToolDefinition[],
): Map<BlockToolCategory, BlockToolDefinition[]> {
  const grouped = new Map<BlockToolCategory, BlockToolDefinition[]>();
  for (const def of definitions) {
    const arr = grouped.get(def.category) ?? [];
    arr.push(def);
    grouped.set(def.category, arr);
  }
  return grouped;
}

/**
 * Check whether a block matches the given search query.
 * Matches against label, description, and keywords.
 */
function blockMatchesQuery(block: BlockToolDefinition, query: string): boolean {
  const q = query.toLowerCase();
  if (block.fallbackLabel.toLowerCase().includes(q)) return true;
  if (block.fallbackDescription?.toLowerCase().includes(q)) return true;
  if (block.keywords?.some((kw) => kw.toLowerCase().includes(q))) return true;
  return false;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/**
 * Add-block menu with integrated search and keyboard navigation.
 *
 * Two modes:
 * - **Empty query** → grouped by category
 * - **Active query** → flat list with "РЕЗУЛЬТАТЫ ПОИСКА" header
 *
 * Keyboard: ArrowDown/ArrowUp to navigate, Enter to select, Escape to close.
 */
export function AddBlockPopover({
  anchorEl,
  open,
  onClose,
  editorContext,
  onSelect,
  disabled = false,
}: AddBlockPopoverProps): ReactNode {
  // ── State ──────────────────────────────────────────────
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // ── Available blocks for this context ───────────────────
  const availableBlocks = useMemo(
    () => getBlocksForContext(editorContext),
    [editorContext],
  );

  // ── Filtered blocks ────────────────────────────────────
  const filteredBlocks = useMemo(() => {
    const q = query.trim();
    if (!q) return availableBlocks;
    return availableBlocks.filter((block) => blockMatchesQuery(block, q));
  }, [availableBlocks, query]);

  // ── Grouped view (only when no search query) ───────────
  const grouped = useMemo(() => {
    if (query.trim()) return null;
    return groupByCategory(filteredBlocks);
  }, [filteredBlocks, query]);

  // ── Flat list of selectable items for keyboard nav ──────
  const flatItems = useMemo(() => {
    if (grouped) {
      // In grouped mode, flatten all blocks in category order
      const items: BlockToolDefinition[] = [];
      for (const cat of CATEGORY_ORDER) {
        const blocks = grouped.get(cat);
        if (blocks) items.push(...blocks);
      }
      return items;
    }
    return filteredBlocks;
  }, [grouped, filteredBlocks]);

  // ── Auto-focus search input on open ────────────────────
  useEffect(() => {
    if (open) {
      // Small delay to ensure the popover DOM is mounted
      const timer = setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 50);
      return () => clearTimeout(timer);
    }
    // Reset query when menu closes
    setQuery('');
    setActiveIndex(0);
  }, [open]);

  // ── Keep active index in bounds ────────────────────────
  useEffect(() => {
    if (activeIndex >= flatItems.length) {
      setActiveIndex(Math.max(0, flatItems.length - 1));
    }
  }, [activeIndex, flatItems.length]);

  // ── Scroll active item into view ───────────────────────
  useEffect(() => {
    if (!listRef.current) return;
    const el = listRef.current.querySelector(`[data-block-index="${activeIndex}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  // ── Handlers ───────────────────────────────────────────
  const handleSelect = useCallback(
    (tool: AddBlockTool) => {
      onClose();
      onSelect(tool);
    },
    [onClose, onSelect],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          setActiveIndex((prev) => (prev + 1) % Math.max(1, flatItems.length));
          break;
        case 'ArrowUp':
          e.preventDefault();
          setActiveIndex((prev) => (prev - 1 + flatItems.length) % Math.max(1, flatItems.length));
          break;
        case 'Enter':
          e.preventDefault();
          if (flatItems.length > 0) {
            handleSelect(flatItems[activeIndex].key);
          }
          break;
        case 'Escape':
          e.preventDefault();
          onClose();
          break;
      }
    },
    [flatItems, activeIndex, handleSelect, onClose],
  );

  const handleClearQuery = useCallback(() => {
    setQuery('');
    setActiveIndex(0);
    inputRef.current?.focus();
  }, []);

  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setQuery(e.target.value);
    setActiveIndex(0);
  }, []);

  // ── Compute the running flat index for a given category + offset ────
  let runningIndex = 0;

  return (
    <Menu
      anchorEl={anchorEl}
      open={open}
      onClose={onClose}
      anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      transformOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      disableRestoreFocus
      slotProps={{
        paper: {
          sx: { maxHeight: 420, width: 280 },
          onKeyDown: handleKeyDown,
        },
      }}
    >
      {/* ── Search input ──────────────────────────────────── */}
      <Box sx={{ px: 1.5, pt: 1, pb: 0.5 }}>
        <TextField
          inputRef={inputRef}
          size="small"
          placeholder="Поиск инструментов..."
          value={query}
          onChange={handleInputChange}
          fullWidth
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" sx={{ color: 'text.secondary' }} />
                </InputAdornment>
              ),
              endAdornment: query ? (
                <InputAdornment position="end">
                  <ClearIcon
                    fontSize="small"
                    sx={{ color: 'text.secondary', cursor: 'pointer' }}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleClearQuery();
                    }}
                  />
                </InputAdornment>
              ) : undefined,
            },
          }}
          sx={{
            '& .MuiInputBase-root': {
              fontSize: '0.85rem',
              bgcolor: 'action.hover',
              borderRadius: 1.5,
            },
          }}
        />
      </Box>

      <Divider sx={{ my: 0.5 }} />

      {/* ── Results ───────────────────────────────────────── */}
      <Box ref={listRef} sx={{ overflowY: 'auto', maxHeight: 340 }}>
        {grouped ? (
          /* ── Grouped by category ──────────────────────────── */
          CATEGORY_ORDER.map((category) => {
            const tools = grouped.get(category);
            if (!tools || tools.length === 0) return null;

            const meta = BLOCK_TOOL_CATEGORIES[category];
            const categoryStartIndex = runningIndex;

            return (
              <div key={category}>
                <ListSubheader
                  sx={{
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: 0.5,
                    color: 'text.secondary',
                    lineHeight: '28px',
                    bgcolor: 'background.paper',
                  }}
                >
                  {meta.fallbackLabel}
                </ListSubheader>
                {tools.map((def) => {
                  const itemIndex = categoryStartIndex + tools.indexOf(def);
                  const isActive = itemIndex === activeIndex;
                  runningIndex++;
                  return (
                    <BlockMenuItem
                      key={def.key}
                      block={def}
                      active={isActive}
                      index={itemIndex}
                      disabled={disabled}
                      onClick={() => handleSelect(def.key)}
                    />
                  );
                })}
              </div>
            );
          })
        ) : filteredBlocks.length > 0 ? (
          /* ── Flat search results ──────────────────────────── */
          <>
            <ListSubheader
              sx={{
                fontSize: '0.7rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: 0.5,
                color: 'text.secondary',
                lineHeight: '28px',
                bgcolor: 'background.paper',
              }}
            >
              Результаты поиска
            </ListSubheader>
            {filteredBlocks.map((def, i) => (
              <BlockMenuItem
                key={def.key}
                block={def}
                active={i === activeIndex}
                index={i}
                disabled={disabled}
                onClick={() => handleSelect(def.key)}
              />
            ))}
          </>
        ) : (
          /* ── Empty state ──────────────────────────────────── */
          <Box sx={{ py: 3, px: 2, textAlign: 'center' }}>
            <Chip
              label="Инструменты не найдены"
              size="small"
              variant="outlined"
              sx={{ fontSize: '0.8rem' }}
            />
          </Box>
        )}
      </Box>
    </Menu>
  );
}

// ---------------------------------------------------------------------------
// Sub-component: BlockMenuItem
// ---------------------------------------------------------------------------

interface BlockMenuItemProps {
  readonly block: BlockToolDefinition;
  readonly active: boolean;
  readonly index: number;
  readonly disabled: boolean;
  readonly onClick: () => void;
}

function BlockMenuItem({ block, active, index, disabled, onClick }: BlockMenuItemProps): ReactNode {
  const Icon = block.icon;
  return (
    <MenuItem
      data-block-index={index}
      selected={active}
      disabled={disabled}
      onClick={onClick}
      sx={{
        mx: 0.5,
        borderRadius: 1,
        gap: 1,
      }}
    >
      <Icon fontSize="small" />
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Box sx={{ fontSize: '0.875rem', lineHeight: 1.3 }}>{block.fallbackLabel}</Box>
        {block.fallbackDescription && (
          <Box sx={{ fontSize: '0.75rem', color: 'text.secondary', lineHeight: 1.3 }}>
            {block.fallbackDescription}
          </Box>
        )}
      </Box>
    </MenuItem>
  );
}

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Box, Typography } from '@mui/material';
import type { MathCommandItem } from './mathCommands';
import { CommandPreview } from './MathCommandHelp';

const MONO = 'ui-monospace, SFMono-Regular, Menlo, monospace';
const VIEWPORT_MARGIN = 8;
const ANCHOR_GAP = 4;
const MAX_WIDTH = 300;

export const MATH_AUTOCOMPLETE_LISTBOX_ID = 'math-autocomplete-listbox';

interface AutocompletePosition {
  top: number;
  left: number;
}

/**
 * Inline command autocomplete for the MATH editor.
 *
 * A small, purely presentational suggestion popup anchored to the formula
 * input. It is portaled directly to `document.body` so it is never clipped by
 * the node/canvas. Every entry shows the KaTeX preview rendered by the real
 * renderer (autocomplete preview === final MathNode rendering), the insertable
 * command and its Russian name.
 *
 * The parent (MathBlockEditor) owns the detection/keyboard logic and drives
 * this component: `open`/`items`/`selectedIndex` in, `onPick`/`onClose` out.
 * Pointers on entries are prevented from stealing focus — the caret stays in
 * the formula field and a click commits exactly like Enter.
 */

export function MathAutocomplete({
  open,
  items,
  selectedIndex,
  anchorEl,
  onPick,
  onClose,
}: {
  open: boolean;
  items: readonly MathCommandItem[];
  selectedIndex: number;
  anchorEl: HTMLElement | null;
  /** Commit the item at the given index (Enter / Tab / click). */
  onPick(index: number): void;
  /** Close without committing (Escape / outside click). */
  onClose(): void;
}): ReactNode {
  const panelRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<AutocompletePosition | null>(null);

  useLayoutEffect(() => {
    if (!open || anchorEl == null || !anchorEl.isConnected || panelRef.current == null) {
      setPosition(null);
      return;
    }

    const updatePosition = () => {
      const panel = panelRef.current;
      if (panel == null || !anchorEl.isConnected) return;

      const anchorRect = anchorEl.getBoundingClientRect();
      const panelRect = panel.getBoundingClientRect();
      const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
      const viewportHeight = document.documentElement.clientHeight || window.innerHeight;

      const availableBelow = viewportHeight - anchorRect.bottom - ANCHOR_GAP - VIEWPORT_MARGIN;
      const availableAbove = anchorRect.top - ANCHOR_GAP - VIEWPORT_MARGIN;
      const placeAbove = panelRect.height > availableBelow && availableAbove > availableBelow;

      const preferredTop = placeAbove
        ? anchorRect.top - panelRect.height - ANCHOR_GAP
        : anchorRect.bottom + ANCHOR_GAP;
      const maxTop = Math.max(VIEWPORT_MARGIN, viewportHeight - panelRect.height - VIEWPORT_MARGIN);
      const maxLeft = Math.max(VIEWPORT_MARGIN, viewportWidth - panelRect.width - VIEWPORT_MARGIN);

      setPosition({
        top: Math.min(Math.max(preferredTop, VIEWPORT_MARGIN), maxTop),
        left: Math.min(Math.max(anchorRect.left, VIEWPORT_MARGIN), maxLeft),
      });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, anchorEl, items.length]);

  useEffect(() => {
    if (!open || anchorEl == null) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;

      const panelContainsTarget = panelRef.current?.contains(target) === true;
      const anchorContainsTarget = anchorEl.contains(target);

      if (!panelContainsTarget && !anchorContainsTarget) {
        onClose();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [open, anchorEl, onClose]);

  if (!open || anchorEl == null || !anchorEl.isConnected) {
    return null;
  }

  return createPortal(
    <Box
      ref={panelRef}
      id={MATH_AUTOCOMPLETE_LISTBOX_ID}
      role="listbox"
      aria-label="Команды формул"
      style={{
        position: 'fixed',
        top: position?.top ?? 0,
        left: position?.left ?? 0,
        visibility: position == null ? 'hidden' : 'visible',
      }}
      sx={{
        zIndex: (theme) => theme.zIndex.modal + 10,
        width: MAX_WIDTH,
        maxWidth: 'calc(100vw - 16px)',
        maxHeight: 'min(320px, calc(100dvh - 16px))',
        overflowY: 'auto',
        py: 0.5,
        borderRadius: 1.5,
        bgcolor: 'background.paper',
        color: 'text.primary',
        boxShadow: 8,
      }}
    >
      {items.map((item, index) => {
        const selected = index === selectedIndex;
        return (
          <Box
            key={item.command + item.name}
            id={`math-autocomplete-option-${index}`}
            role="option"
            aria-selected={selected}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onPick(index)}
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1.25,
              px: 1.25,
              py: 0.5,
              minHeight: 40,
              cursor: 'pointer',
              bgcolor: selected ? 'action.selected' : undefined,
              '&:hover': { bgcolor: 'action.hover' },
            }}
          >
            <Box
              sx={{
                flexShrink: 0,
                minWidth: 44,
                display: 'flex',
                justifyContent: 'center',
                color: 'text.primary',
              }}
            >
              <CommandPreview latex={item.preview} />
            </Box>
            <Box sx={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
              <Box
                component="code"
                sx={{
                  fontSize: 12,
                  fontFamily: MONO,
                  color: 'text.primary',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {item.command}
              </Box>
              <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {item.name}
              </Typography>
            </Box>
          </Box>
        );
      })}
    </Box>,
    document.body,
  );
}

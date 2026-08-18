import type { ReactNode } from 'react';
import { Box, Popover, Typography } from '@mui/material';
import type { MathCommandItem } from './mathCommands';
import { CommandPreview } from './MathCommandHelp';

const MONO = 'ui-monospace, SFMono-Regular, Menlo, monospace';

export const MATH_AUTOCOMPLETE_LISTBOX_ID = 'math-autocomplete-listbox';

/**
 * Inline command autocomplete for the MATH editor.
 *
 * A small, purely presentational suggestion popup anchored to the formula
 * input (portal → never clipped by the node/canvas). Every entry shows the
 * KaTeX preview rendered by the real renderer (autocomplete preview ===
 * final MathNode rendering), the insertable command and its Russian name.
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
  return (
    <Popover
      open={open}
      anchorEl={anchorEl}
      onClose={onClose}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      // The suggestions are driven entirely from the formula input's
      // keyboard/pointers — the popup must NEVER take focus. Popover is
      // Modal-based and its FocusTrap steals focus on open by default
      // (disableAutoFocus=false); stealing it blurs the textarea, which
      // ends the canvas editing session. The popup is presentational only.
      disableAutoFocus
      disableEnforceFocus
      disableRestoreFocus
      slotProps={{
        paper: {
          sx: { width: 300, maxWidth: 'min(90vw, 320px)', borderRadius: 1.5, mt: 0.5 },
        },
      }}
    >
      <Box
        id={MATH_AUTOCOMPLETE_LISTBOX_ID}
        role="listbox"
        aria-label="Команды формул"
        sx={{ py: 0.5, maxHeight: 320, overflowY: 'auto' }}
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
      </Box>
    </Popover>
  );
}

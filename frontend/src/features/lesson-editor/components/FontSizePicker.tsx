import { useState } from 'react';
import { Box, Button, Popover, TextField, Tooltip, Typography } from '@mui/material';
import { ArrowDropDown as ArrowIcon } from '@mui/icons-material';
import { TEXT_TOOLBAR_MENU_Z_INDEX } from './toolbarLayers';

/** Backend range: integer px only. */
export const FONT_SIZE_MIN = 8;
export const FONT_SIZE_MAX = 96;

/** Preset sizes offered by the picker (all canonical integers). */
export const FONT_SIZE_PRESETS: readonly number[] = [12, 14, 16, 18, 20, 24, 28, 32, 36, 48];

export interface FontSizePickerProps {
  /** Uniform integer size | undefined (no size) | 'mixed'. */
  size: number | undefined | 'mixed';
  /** Apply a canonical integer size (8..96) to the selection. */
  onChange(value: number): void;
  /** Remove the size from the selection. */
  onClear(): void;
  /** Report popover open state to the toolbar (keeps the bar mounted on blur). */
  onOpenChange?(open: boolean): void;
}

function parseSizeDraft(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return undefined;
  const value = Number(trimmed);
  if (!Number.isInteger(value) || value < FONT_SIZE_MIN || value > FONT_SIZE_MAX) return undefined;
  return value;
}

/**
 * Size button + popover: preset values, a strict integer input (8..96) and a
 * "no size" option. '24px', '24.5', 7 and 97 are rejected — only integers.
 */
export function FontSizePicker({ size, onChange, onClear, onOpenChange }: FontSizePickerProps): React.JSX.Element {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const [draft, setDraft] = useState('');
  const open = Boolean(anchorEl);
  const parsed = parseSizeDraft(draft);

  const openPicker = (el: HTMLElement): void => {
    setDraft('');
    setAnchorEl(el);
    onOpenChange?.(true);
  };

  const closePicker = (): void => {
    setAnchorEl(null);
    onOpenChange?.(false);
  };

  const apply = (value: number): void => {
    closePicker();
    onChange(value);
  };

  const label = size === 'mixed' ? '—' : size ?? 'Авто';

  return (
    <>
      <Tooltip title="Размер шрифта">
        <Button
          size="small"
          aria-label="Размер шрифта"
          data-state={size === undefined ? 'none' : String(size)}
          onClick={(event) => openPicker(event.currentTarget)}
          sx={{
            // Compact control: bounded width, fixed 32px height (matches the
            // toolbar IconButtons) — never a wide button for the size picker.
            minWidth: 64,
            maxWidth: 76,
            height: 32,
            px: 0.75,
            py: 0,
            color: 'text.primary',
            textTransform: 'none',
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: 1,
            fontVariantNumeric: 'tabular-nums',
            fontSize: 13,
          }}
        >
          <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.15, lineHeight: 1 }}>
            {label}
            <ArrowIcon fontSize="small" />
          </Box>
        </Button>
      </Tooltip>
      <Popover
        open={open}
        anchorEl={anchorEl}
        onClose={closePicker}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        sx={{ zIndex: TEXT_TOOLBAR_MENU_Z_INDEX }}
      >
        <Box sx={{ p: 1.5, width: 200 }}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.25 }}>
            {FONT_SIZE_PRESETS.map((value) => (
              <Box
                key={value}
                component="button"
                type="button"
                aria-label={`Размер ${value}`}
                onClick={() => apply(value)}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  width: '100%',
                  px: 1,
                  py: 0.5,
                  border: 'none',
                  borderRadius: 0.5,
                  bgcolor: 'transparent',
                  cursor: 'pointer',
                  textAlign: 'left',
                  fontVariantNumeric: 'tabular-nums',
                  '&:hover': { bgcolor: 'action.hover' },
                }}
              >
                <Typography component="span" sx={{ fontSize: value === 48 ? 20 : Math.round(value / 2 + 4), lineHeight: 1.4 }}>
                  {value}
                </Typography>
                {size === value ? <Box component="span" sx={{ color: 'primary.main' }}>✓</Box> : null}
              </Box>
            ))}
          </Box>
          <Box sx={{ display: 'flex', gap: 1, mt: 1.25, alignItems: 'center' }}>
            <TextField
              size="small"
              placeholder="8–96"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && parsed != null) apply(parsed);
                if (event.key === 'Escape') closePicker();
              }}
              slotProps={{ htmlInput: { 'aria-label': 'Размер в пикселях', inputMode: 'numeric', spellCheck: false } }}
              sx={{ flex: 1 }}
            />
            <Button size="small" disabled={parsed == null} onClick={() => parsed != null && apply(parsed)}>
              Применить
            </Button>
          </Box>
          <Button
            size="small"
            onClick={() => {
              closePicker();
              onClear();
            }}
            sx={{ mt: 0.75 }}
          >
            Без размера
          </Button>
        </Box>
      </Popover>
    </>
  );
}
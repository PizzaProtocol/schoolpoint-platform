import { useState } from 'react';
import { Box, Button, IconButton, Popover, TextField, Tooltip } from '@mui/material';

/** Canonical #RRGGBB only — named colors / rgb() / hsl() / 3-digit hex are rejected. */
export const HEX_COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;

/** Fixed swatch set offered by the picker (canonical uppercase #RRGGBB). */
export const TEXT_COLOR_PRESETS: readonly string[] = [
  '#000000',
  '#FFFFFF',
  '#FF0000',
  '#FF7A00',
  '#FFD600',
  '#00A651',
  '#00AEEF',
  '#0066FF',
  '#7B61FF',
  '#FF2D92',
];

export interface TextColorPickerProps {
  /** Uniform canonical color | undefined (no color) | 'mixed'. */
  color: string | undefined | 'mixed';
  /** Apply a canonical #RRGGBB color to the selection. */
  onChange(color: string): void;
  /** Remove the color from the selection. */
  onClear(): void;
  /** Report popover open state to the toolbar (keeps the bar mounted on blur). */
  onOpenChange?(open: boolean): void;
}

/**
 * Color button + popover: preset swatches, a strict custom HEX input and a
 * "no color" option. The applied value is ALWAYS canonical #RRGGBB; the input
 * never auto-expands 3-digit hex and never accepts named colors.
 */
export function TextColorPicker({ color, onChange, onClear, onOpenChange }: TextColorPickerProps): React.JSX.Element {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const [hexInput, setHexInput] = useState('');
  const open = Boolean(anchorEl);
  const valid = HEX_COLOR_PATTERN.test(hexInput);

  const openPicker = (el: HTMLElement): void => {
    setHexInput(typeof color === 'string' ? color : '');
    setAnchorEl(el);
    onOpenChange?.(true);
  };

  const closePicker = (): void => {
    setAnchorEl(null);
    onOpenChange?.(false);
  };

  const apply = (value: string): void => {
    closePicker();
    onChange(value);
  };

  const bar = (
    <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.35 }}>
      <Box
        component="span"
        sx={{
          fontSize: 13,
          lineHeight: 1,
          fontWeight: 600,
          color: typeof color === 'string' ? color : 'inherit',
        }}
      >
        A
      </Box>
      <Box
        sx={{
          width: 14,
          height: 2.5,
          borderRadius: 0.5,
          bgcolor: typeof color === 'string' ? color : 'transparent',
          backgroundImage: color === 'mixed' ? 'linear-gradient(90deg, #000000 50%, #FFFFFF 50%)' : undefined,
          border: '1px solid',
          borderColor: color === undefined ? 'divider' : 'transparent',
        }}
      />
    </Box>
  );

  return (
    <>
      <Tooltip title="Цвет текста">
        <IconButton
          size="small"
          aria-label="Цвет текста"
          data-state={color === undefined ? 'none' : color}
          onClick={(event) => openPicker(event.currentTarget)}
          sx={{ width: 32, height: 32, minWidth: 32, p: 0.5 }}
        >
          {bar}
        </IconButton>
      </Tooltip>
      <Popover
        open={open}
        anchorEl={anchorEl}
        onClose={closePicker}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      >
        <Box sx={{ p: 1.5, width: 240 }}>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 0.75 }}>
            {TEXT_COLOR_PRESETS.map((hex) => (
              <Box
                key={hex}
                component="button"
                type="button"
                aria-label={`Цвет ${hex}`}
                onClick={() => apply(hex)}
                sx={{
                  width: 34,
                  height: 26,
                  borderRadius: 0.5,
                  bgcolor: hex,
                  border: '1px solid',
                  borderColor: color === hex ? 'primary.main' : 'rgba(0, 0, 0, 0.18)',
                  outline: color === hex ? '2px solid' : 'none',
                  outlineColor: 'primary.main',
                  outlineOffset: 1,
                  cursor: 'pointer',
                  p: 0,
                }}
              />
            ))}
          </Box>
          <Box sx={{ display: 'flex', gap: 1, mt: 1.25, alignItems: 'center' }}>
            <TextField
              size="small"
              placeholder="#RRGGBB"
              value={hexInput}
              onChange={(event) => setHexInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && valid) apply(hexInput);
                if (event.key === 'Escape') closePicker();
              }}
              slotProps={{ htmlInput: { 'aria-label': 'Hex-код цвета', maxLength: 7, spellCheck: false } }}
              sx={{ flex: 1 }}
            />
            <Button size="small" disabled={!valid} onClick={() => apply(hexInput)}>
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
            Без цвета
          </Button>
        </Box>
      </Popover>
    </>
  );
}
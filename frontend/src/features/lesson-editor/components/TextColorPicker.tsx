import { useState } from 'react';
import { Box, Button, IconButton, Popover, TextField, Tooltip } from '@mui/material';
import { TEXT_TOOLBAR_MENU_Z_INDEX } from './toolbarLayers';

/** Canonical #RRGGBB only — named colors / rgb() / hsl() / 3-digit hex are rejected. */
export const HEX_COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;

/** Extended swatch set offered by the picker (canonical uppercase #RRGGBB).
 *  Matches Google Docs / Notion style palettes: 4 rows × 10 cols = 40 colors.
 */
export const TEXT_COLOR_PRESETS: readonly string[] = [
  // Row 1: Grayscale
  '#000000', '#434343', '#666666', '#999999', '#B7B7B7', '#CCCCCC', '#D9D9D9', '#EFEFEF', '#F3F3F3', '#FFFFFF',
  // Row 2: Bright colors
  '#980000', '#FF0000', '#FF9900', '#FFFF00', '#00FF00', '#00FFFF', '#4A86E8', '#0000FF', '#9900FF', '#FF00FF',
  // Row 3: Pastel colors
  '#E6B8AF', '#F4CCCC', '#FCE5CD', '#FFF2CC', '#D9EAD3', '#D0E0E3', '#C9DAF8', '#CFE2F3', '#D9D2E9', '#EAD1DC',
  // Row 4: Medium colors
  '#DD7E6B', '#EA9999', '#F9CB9C', '#FFE599', '#B6D7A8', '#A2C4C9', '#A4C2F4', '#9FC5E8', '#B4A7D6', '#D5A6BD',
  // Row 5: Darker colors
  '#CC4125', '#E06666', '#F6B26B', '#FFD966', '#93C47D', '#76A5AF', '#6D9EEB', '#6FA8DC', '#8E7CC3', '#C27BA0',
  // Row 6: Deep colors
  '#A61C00', '#CC0000', '#E69138', '#F1C232', '#6AA84F', '#45818E', '#3C78D8', '#3D85C6', '#674EA7', '#A64D79',
  // Legacy swatches kept for backwards compatibility with saved/UI presets.
  '#00AEEF', '#00A651', '#0066FF', '#7B61FF', '#FF2D92', '#FF7A00', '#FFD600',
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
  /** Optional mousedown hook — the parent editor snapshots its live selection here. */
  onMouseDown?(event: React.MouseEvent<HTMLElement>): void;
}

/**
 * Color button + popover: preset swatches, a strict custom HEX input and a
 * "no color" option. The applied value is ALWAYS canonical #RRGGBB; the input
 * never auto-expands 3-digit hex and never accepts named colors.
 */
export function TextColorPicker({ color, onChange, onClear, onOpenChange, onMouseDown }: TextColorPickerProps): React.JSX.Element {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const [hexInput, setHexInput] = useState('');
  const open = Boolean(anchorEl);
  const valid = HEX_COLOR_PATTERN.test(hexInput);

  const openPicker = (event: React.MouseEvent<HTMLElement>): void => {
    event.preventDefault();
    setHexInput(typeof color === 'string' ? color : '');
    setAnchorEl(event.currentTarget);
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

  const handleSwatchClick = (event: React.MouseEvent<HTMLButtonElement>, value: string): void => {
    event.preventDefault();
    apply(value);
  };

  const handleClearClick = (event: React.MouseEvent<HTMLButtonElement>): void => {
    event.preventDefault();
    closePicker();
    onClear();
  };

  const handleApplyCustomClick = (event: React.MouseEvent<HTMLButtonElement>): void => {
    event.preventDefault();
    if (valid) apply(hexInput);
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
          onMouseDown={(event) => {
            event.preventDefault();
            onMouseDown?.(event);
          }}
          onClick={openPicker}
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
        sx={{ zIndex: TEXT_TOOLBAR_MENU_Z_INDEX }}
        slotProps={{ paper: { sx: { width: 340, p: 1.5 } } }}
      >
        <Box sx={{ p: 1.5, width: 340 }}>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(10, 1fr)', gap: 0.5 }}>
            {TEXT_COLOR_PRESETS.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Цвет ${hex}`}
                aria-pressed={color === hex}
                onMouseDown={(event) => {
                  event.preventDefault();
                }}
                onClick={(event) => handleSwatchClick(event, hex)}
                style={{
                  width: 28,
                  height: 22,
                  borderRadius: 4,
                  backgroundColor: hex,
                  border: color === hex ? '2px solid' : '1px solid',
                  borderColor: color === hex ? '#90caf9' : 'rgba(255, 255, 255, 0.24)',
                  boxSizing: 'border-box',
                  cursor: 'pointer',
                  padding: 0,
                  outline: 'none',
                  backgroundImage: 'none',
                  appearance: 'none',
                  WebkitAppearance: 'none',
                  display: 'block',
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
            <Button size="small" disabled={!valid} onClick={handleApplyCustomClick}>
              Применить
            </Button>
          </Box>
          <Button
            size="small"
            onClick={handleClearClick}
            sx={{ mt: 0.75, width: '100%' }}
          >
            Без цвета
          </Button>
        </Box>
      </Popover>
    </>
  );
}

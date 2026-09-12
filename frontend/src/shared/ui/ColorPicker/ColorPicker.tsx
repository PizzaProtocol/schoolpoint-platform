import { useState, useRef, useEffect, useCallback } from 'react';
import { HexColorPicker, HexColorInput } from 'react-colorful';
import {
  Box,
  ClickAwayListener,
  IconButton,
  Paper,
  Popover,
  Typography,
} from '@mui/material';
import { Close as CloseIcon } from '@mui/icons-material';

/** Canonical #RRGGBB pattern — rejects 3-digit hex, named colors, rgb(). */
export const HEX_PATTERN = /^#[0-9A-Fa-f]{6}$/;

function normalizeHex(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('#')) return null;
  const hex = trimmed.length === 4
    ? '#' + trimmed[1] + trimmed[1] + trimmed[2] + trimmed[2] + trimmed[3] + trimmed[3]
    : trimmed;
  return HEX_PATTERN.test(hex) ? hex.toUpperCase() : null;
}

export interface ColorPickerProps {
  /** Current color as #RRGGBB or null (no color). */
  value: string | null;
  /** Called with normalized #RRGGBB or null when cleared. */
  onChange: (value: string | null) => void;
  disabled?: boolean;
  /** Label shown next to the swatch and used as aria-label. */
  label?: string;
  size?: 'small' | 'medium';
}

export function ColorPicker({
  value,
  onChange,
  disabled = false,
  label,
  size = 'small',
}: ColorPickerProps): React.JSX.Element {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const [localHex, setLocalHex] = useState(value ?? '#4ADE80');
  const triggerRef = useRef<HTMLDivElement>(null);

  const open = Boolean(anchorEl);

  useEffect(() => {
    setLocalHex(value ?? '#4ADE80');
  }, [value, open]);

  const openPopover = useCallback(() => {
    if (!disabled) setAnchorEl(triggerRef.current);
  }, [disabled]);

  const closePopover = useCallback(() => {
    setAnchorEl(null);
  }, []);

  const handlePickerChange = useCallback((hex: string) => {
    const normalized = normalizeHex(hex);
    if (normalized) {
      setLocalHex(normalized);
      onChange(normalized);
    }
  }, [onChange]);

  const handleHexInputChange = useCallback((hex: string) => {
    const normalized = normalizeHex(hex);
    if (normalized) {
      setLocalHex(normalized);
      onChange(normalized);
    }
  }, [onChange]);

  const handleClear = useCallback(() => {
    onChange(null);
    setLocalHex('#4ADE80');
    closePopover();
  }, [onChange, closePopover]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Escape') closePopover();
  }, [closePopover]);

  const triggerHeight = size === 'small' ? 32 : 40;
  const swatchSize = size === 'small' ? 20 : 24;

  return (
    <>
      <Box>
        {label && (
          <Typography
            variant="caption"
            sx={{
              display: 'block',
              mb: 0.5,
              fontWeight: 500,
              color: 'text.secondary',
              fontSize: '0.75rem',
            }}
          >
            {label}
          </Typography>
        )}

        <Paper
          ref={triggerRef}
          role="button"
          tabIndex={disabled ? -1 : 0}
          aria-label={label || 'Выбрать цвет'}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={openPopover}
          onKeyDown={(e: React.KeyboardEvent) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openPopover();
            }
          }}
          elevation={0}
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            px: 1,
            height: triggerHeight,
            borderRadius: 1,
            border: '1px solid',
            borderColor: 'divider',
            cursor: disabled ? 'default' : 'pointer',
            opacity: disabled ? 0.5 : 1,
            bgcolor: 'background.paper',
            transition: 'border-color 150ms, box-shadow 150ms',
            '&:hover': disabled ? {} : {
              borderColor: 'text.secondary',
            },
            '&:focus-visible': {
              outline: '2px solid',
              outlineColor: 'primary.main',
              outlineOffset: -1,
            },
          }}
        >
          <Box
            sx={{
              width: swatchSize,
              height: swatchSize,
              borderRadius: 0.5,
              bgcolor: value || 'grey.300',
              border: '1px solid',
              borderColor: value ? 'action.active' : 'action.disabled',
              flexShrink: 0,
              backgroundImage: value ? 'none' : 'linear-gradient(45deg, #ccc 25%, transparent 25%, transparent 75%, #ccc 75%, #ccc), linear-gradient(45deg, #ccc 25%, transparent 25%, transparent 75%, #ccc 75%, #ccc)',
              backgroundSize: '8px 8px',
              backgroundPosition: '0 0, 4px 4px',
            }}
          />
          <Typography
            variant="body2"
            sx={{
              fontFamily: 'monospace',
              fontSize: size === 'small' ? '0.8125rem' : '0.875rem',
              fontWeight: 500,
              color: value ? 'text.primary' : 'text.secondary',
              userSelect: 'none',
            }}
          >
            {value ? value.toUpperCase() : '—'}
          </Typography>
        </Paper>
      </Box>

      <Popover
        open={open}
        anchorEl={anchorEl}
        onClose={closePopover}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        slotProps={{
          paper: {
            sx: {
              borderRadius: 2,
              overflow: 'hidden',
              mt: 0.5,
            },
          },
        }}
      >
        <ClickAwayListener onClickAway={closePopover}>
          <Box
            sx={{ width: 220, p: 1.5 }}
            onKeyDown={handleKeyDown}
          >
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
              <Typography variant="caption" sx={{ fontWeight: 600, color: 'text.secondary' }}>
                Цвет
              </Typography>
              <IconButton size="small" onClick={closePopover} aria-label="Закрыть">
                <CloseIcon fontSize="small" />
              </IconButton>
            </Box>

            <Box
              sx={{
                '& .react-colorful': {
                  width: '100%',
                  height: 160,
                  borderRadius: 1,
                },
                '& .react-colorful__saturation': {
                  borderRadius: '8px 8px 0 0',
                },
                '& .react-colorful__hue': {
                  height: 14,
                  borderRadius: '0 0 8px 8px',
                  mt: '2px',
                },
                '& .react-colorful__pointer': {
                  width: 18,
                  height: 18,
                },
              }}
            >
              <HexColorPicker
                color={localHex}
                onChange={handlePickerChange}
              />
            </Box>

            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1.5 }}>
              <Box
                sx={{
                  width: 28,
                  height: 28,
                  borderRadius: 0.75,
                  bgcolor: localHex,
                  border: '1px solid',
                  borderColor: 'action.active',
                  flexShrink: 0,
                }}
              />
              <HexColorInput
                color={localHex}
                onChange={handleHexInputChange}
                prefixed
                style={{
                  flex: 1,
                  fontFamily: 'monospace',
                  fontSize: '0.8125rem',
                  padding: '6px 10px',
                  borderRadius: 8,
                  border: '1px solid',
                  borderColor: 'inherit',
                  outline: 'none',
                  background: 'transparent',
                  color: 'inherit',
                }}
                aria-label="HEX-код цвета"
              />
            </Box>

            {value && (
              <Box
                component="button"
                type="button"
                onClick={handleClear}
                sx={{
                  display: 'block',
                  width: '100%',
                  mt: 1,
                  py: 0.5,
                  border: 'none',
                  bgcolor: 'transparent',
                  color: 'text.secondary',
                  cursor: 'pointer',
                  fontSize: '0.75rem',
                  fontFamily: 'inherit',
                  '&:hover': { color: 'text.primary' },
                }}
              >
                Убрать цвет
              </Box>
            )}
          </Box>
        </ClickAwayListener>
      </Popover>
    </>
  );
}

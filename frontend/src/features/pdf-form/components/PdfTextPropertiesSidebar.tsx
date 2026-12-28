import React, { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Drawer,
  Typography,
  IconButton,
  TextField,
  Divider,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import type { PdfExerciseField } from '../model/types';
import { MIN_FONT_SIZE_PT, MAX_FONT_SIZE_PT, clampFontSizePt } from '../model/pdfFieldConstraints';

export interface PdfTextPropertiesSidebarProps {
  field: PdfExerciseField | null;
  open: boolean;
  onClose: () => void;
  onFontSizeChange: (fontSize: number) => void;
  onTextColorChange: (color: string) => void;
}

const DEFAULT_FONT_SIZE = 16;
const DEFAULT_TEXT_COLOR = '#000000';
const MIN_FONT_SIZE = MIN_FONT_SIZE_PT;
const MAX_FONT_SIZE = MAX_FONT_SIZE_PT;

function normalizeHex(color: string): string | null {
  if (!color) return null;
  let c = color.trim();
  if (!c.startsWith('#')) c = '#' + c;
  const hex = c.slice(1).replace(/[^0-9a-fA-F]/g, '');
  if (hex.length === 3) return '#' + hex.split('').map(ch => ch + ch).join('').toLowerCase();
  if (hex.length === 6) return '#' + hex.toLowerCase();
  return null;
}

export function PdfTextPropertiesSidebar({
  field,
  open,
  onClose,
  onFontSizeChange,
  onTextColorChange,
}: PdfTextPropertiesSidebarProps): React.JSX.Element {
  const [localFontSize, setLocalFontSize] = useState<string>(String(field?.fontSize ?? DEFAULT_FONT_SIZE));
  const [localColor, setLocalColor] = useState<string>(field?.textColor ?? DEFAULT_TEXT_COLOR);

  useEffect(() => {
    setLocalFontSize(String(field?.fontSize ?? DEFAULT_FONT_SIZE));
    setLocalColor(field?.textColor ?? DEFAULT_TEXT_COLOR);
  }, [field?.id, field?.fontSize, field?.textColor]);

  const handleFontSizeChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value;
      setLocalFontSize(raw);
      const num = Number(raw);
      if (raw === '' || Number.isNaN(num)) return;
      const clamped = clampFontSizePt(num);
      if (clamped !== num && raw !== String(clamped)) {
        // still allow typing, but only commit clamped on valid number
      }
      onFontSizeChange(clamped);
    },
    [onFontSizeChange]
  );

  const handleFontSizeBlur = useCallback(() => {
    const num = Number(localFontSize);
    if (localFontSize === '' || Number.isNaN(num)) {
      setLocalFontSize(String(field?.fontSize ?? DEFAULT_FONT_SIZE));
      return;
    }
    const clamped = clampFontSizePt(num);
    setLocalFontSize(String(clamped));
    onFontSizeChange(clamped);
  }, [localFontSize, field?.fontSize, onFontSizeChange]);

  const handleColorPickerChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const val = e.target.value;
      setLocalColor(val);
      const normalized = normalizeHex(val);
      if (normalized) onTextColorChange(normalized);
      else onTextColorChange(val);
    },
    [onTextColorChange]
  );

  const handleHexInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value;
      setLocalColor(raw);
      const normalized = normalizeHex(raw);
      if (normalized) onTextColorChange(normalized);
    },
    [onTextColorChange]
  );

  const handleHexBlur = useCallback(() => {
    const normalized = normalizeHex(localColor);
    if (normalized) {
      setLocalColor(normalized);
      onTextColorChange(normalized);
    } else {
      setLocalColor(field?.textColor ?? DEFAULT_TEXT_COLOR);
    }
  }, [localColor, field?.textColor, onTextColorChange]);

  const previewFontSize = field?.fontSize ?? DEFAULT_FONT_SIZE;
  const previewColor = field?.textColor ?? DEFAULT_TEXT_COLOR;

  return (
    <Drawer
      anchor="right"
      open={open}
      variant="persistent"
      PaperProps={{
        sx: {
          width: 320,
          borderLeft: '1px solid',
          borderColor: 'divider',
          bgcolor: 'background.paper',
          display: 'flex',
          flexDirection: 'column',
        },
      }}
      sx={{
        width: open ? 320 : 0,
        flexShrink: 0,
        '& .MuiDrawer-paper': {
          width: 320,
          boxSizing: 'border-box',
        },
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: 2, py: 1.5, borderBottom: '1px solid', borderColor: 'divider', flexShrink: 0 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>Настройки текста</Typography>
        <IconButton size="small" onClick={onClose} aria-label="Закрыть настройки текста">
          <CloseIcon fontSize="small" />
        </IconButton>
      </Box>

      <Box sx={{ flex: 1, overflowY: 'auto', p: 2, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
        {!field ? (
          <Typography variant="body2" color="text.secondary">Выберите текстовое поле</Typography>
        ) : (
          <>
            <Box>
              <Typography variant="caption" sx={{ fontWeight: 600, display: 'block', mb: 0.75 }}>Размер текста</Typography>
              <TextField
                label="Размер текста"
                type="number"
                value={localFontSize}
                onChange={handleFontSizeChange}
                onBlur={handleFontSizeBlur}
                inputProps={{ min: MIN_FONT_SIZE, max: MAX_FONT_SIZE, step: 1 }}
                size="small"
                fullWidth
                InputProps={{ endAdornment: <Typography variant="caption" color="text.secondary">px</Typography> }}
              />
            </Box>

            <Box>
              <Typography variant="caption" sx={{ fontWeight: 600, display: 'block', mb: 0.75 }}>Цвет текста</Typography>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                <Box sx={{ position: 'relative', width: 36, height: 36, borderRadius: 1, overflow: 'hidden', border: '1px solid', borderColor: 'divider', flexShrink: 0 }}>
                  <input
                    aria-label="Цвет текста"
                    type="color"
                    value={normalizeHex(localColor) ?? DEFAULT_TEXT_COLOR}
                    onChange={handleColorPickerChange}
                    style={{ width: '100%', height: '100%', border: 'none', padding: 0, cursor: 'pointer' }}
                  />
                </Box>
                <TextField
                  value={localColor}
                  onChange={handleHexInputChange}
                  onBlur={handleHexBlur}
                  size="small"
                  fullWidth
                  placeholder="#000000"
                  inputProps={{ pattern: '^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$' }}
                />
              </Box>
            </Box>

            <Divider />

            <Box>
              <Typography variant="caption" sx={{ fontWeight: 600, display: 'block', mb: 1 }}>Предпросмотр</Typography>
              <Box
                data-testid="pdf-text-preview"
                sx={{
                  border: '1px solid',
                  borderColor: 'divider',
                  borderRadius: 1,
                  p: 1.5,
                  bgcolor: 'background.default',
                  minHeight: 48,
                  display: 'flex',
                  alignItems: 'center',
                  overflow: 'hidden',
                }}
              >
                <span
                  style={{
                    fontSize: `${previewFontSize}px`,
                    color: previewColor,
                    fontFamily: 'Helvetica, Arial, sans-serif',
                    lineHeight: '1.2',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  Aa
                </span>
              </Box>
            </Box>
          </>
        )}
      </Box>
    </Drawer>
  );
}

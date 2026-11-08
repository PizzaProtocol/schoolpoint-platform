import React, { useState } from 'react';
import { Box, IconButton, MenuItem, Popover, ToggleButton, Tooltip } from '@mui/material';
import { useEditorStore } from '../../model/editorStore';
import {
  FormatBold as BoldIcon,
  FormatAlignLeft as AlignLeftIcon,
  FormatAlignCenter as AlignCenterIcon,
  FormatAlignRight as AlignRightIcon,
  KeyboardArrowUp as ArrowUpIcon,
  KeyboardArrowDown as ArrowDownIcon,
  DeleteOutline as DeleteIcon,
} from '@mui/icons-material';
import type { StickyNoteBlock, StickyNoteBlockData, StickyNoteColor } from '../../model/types';
import {
  STICKY_NOTE_COLORS,
  STICKY_NOTE_MIN_FONT_SIZE,
  STICKY_NOTE_MAX_FONT_SIZE,
} from '../../model/constants';

export interface StickyNoteToolbarProps {
  block: StickyNoteBlock;
  onUpdateData: (patch: Partial<StickyNoteBlockData>) => void;
  onResizeBlock?: (width: number, height: number) => void;
  width?: number;
  height?: number;
}

const SWATCH_SIZE = 20;
const BUTTON_SIZE = 32;
const FONT_SIZE_PRESETS = [10, 12, 14, 16, 18, 24, 32, 40, 48, 64, 128] as const;
const STICKER_SIZE_PRESETS = [
  { label: 'S', size: 160 },
  { label: 'M', size: 220 },
  { label: 'L', size: 320 },
] as const;

const COLOR_ORDER: readonly StickyNoteColor[] = [
  'SUNSHINE',
  'LAVENDER',
  'SKY',
  'MINT',
  'ROSE',
  'CLOUD',
];

/**
 * Contextual formatting toolbar for sticky notes.
 * Shows color palette, font size, bold, and text alignment controls.
 * Positioned absolutely above the sticky note when focused.
 */
export const StickyNoteToolbar: React.FC<StickyNoteToolbarProps> = ({
  block,
  onUpdateData,
  onResizeBlock,
  width,
  height,
}) => {
  const { data } = block;
  const [fontMenuAnchor, setFontMenuAnchor] = useState<HTMLElement | null>(null);
  const [sizeMenuAnchor, setSizeMenuAnchor] = useState<HTMLElement | null>(null);
  const currentWidth = width ?? data.width;
  const currentHeight = height ?? data.height;
  const currentSizePreset =
    currentWidth <= 180 && currentHeight <= 180
      ? 'S'
      : currentWidth >= 280 && currentHeight >= 280
        ? 'L'
        : 'M';

  const handleColorChange = (color: StickyNoteColor) => {
    if (data.color !== color) {
      onUpdateData({ color });
    }
  };

  const handleFontSizeChange = (delta: number) => {
    const newSize = Math.min(
      STICKY_NOTE_MAX_FONT_SIZE,
      Math.max(STICKY_NOTE_MIN_FONT_SIZE, data.fontSize + delta)
    );
    if (newSize !== data.fontSize) {
      onUpdateData({ fontSize: newSize });
    }
  };

  const handleFontSizeSelect = (size: number) => {
    const clampedSize = Math.min(
      STICKY_NOTE_MAX_FONT_SIZE,
      Math.max(STICKY_NOTE_MIN_FONT_SIZE, size),
    );
    if (clampedSize !== data.fontSize) onUpdateData({ fontSize: clampedSize });
    setFontMenuAnchor(null);
  };

  const handleStickerSizeSelect = (size: number) => {
    if (onResizeBlock) onResizeBlock(size, size);
    else onUpdateData({ width: size, height: size });
    setSizeMenuAnchor(null);
  };

  const handleFontWeightToggle = () => {
    const newWeight = data.fontWeight === 'BOLD' ? 'NORMAL' : 'BOLD';
    onUpdateData({ fontWeight: newWeight });
  };

  const handleTextAlignChange = (align: StickyNoteBlockData['textAlign']) => {
    if (data.textAlign !== align) {
      onUpdateData({ textAlign: align });
    }
  };

  return (
    <div
      className="nodrag nopan"
      onPointerDownCapture={(e) => e.stopPropagation()}
      onMouseDownCapture={(e) => e.stopPropagation()}
      style={{
        position: 'absolute',
        bottom: '100%',
        left: '50%',
        transform: 'translateX(-50%)',
        marginBottom: 28,
        zIndex: 30,
        backgroundColor: '#ffffff',
        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.14), 0 2px 6px rgba(0, 0, 0, 0.08)',
        borderRadius: 12,
        padding: '6px 10px',
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        minWidth: 'max-content',
        border: '1px solid rgba(0, 0, 0, 0.08)',
      }}
      data-testid="sticky-note-toolbar"
    >
      {/* Color Palette */}
      <Box
        component="div"
        role="group"
        aria-label="Цвет стикера"
        sx={{ display: 'flex', alignItems: 'center', gap: 4, px: 1, borderRight: 1, borderColor: 'divider' }}
      >
        {COLOR_ORDER.map((colorKey) => {
          const color = STICKY_NOTE_COLORS[colorKey];
          const isActive = data.color === colorKey;
          return (
            <Tooltip key={colorKey} title={color.label}>
              <button
                type="button"
                data-color-key={colorKey}
                onClick={() => handleColorChange(colorKey)}
                style={{
                  width: SWATCH_SIZE,
                  height: SWATCH_SIZE,
                  borderRadius: '50%',
                  backgroundColor: color.hex,
                  border: isActive ? '3px solid #1F2937' : '1px solid rgba(0, 0, 0, 0.1)',
                  cursor: 'pointer',
                  padding: 0,
                  boxSizing: 'border-box',
                  transition: 'transform 0.1s ease, boxShadow 0.1s ease',
                  boxShadow: isActive ? '0 0 0 2px #fff, 0 0 0 4px #1F2937' : 'none',
                }}
                onMouseOver={(e) => {
                  e.currentTarget.style.transform = 'scale(1.1)';
                }}
                onMouseOut={(e) => {
                  e.currentTarget.style.transform = 'scale(1)';
                }}
                aria-label={color.label}
                aria-pressed={isActive}
              />
            </Tooltip>
          );
        })}
      </Box>

      {/* Font Size */}
      <Box
        component="div"
        role="group"
        aria-label="Размер шрифта"
        sx={{ display: 'flex', alignItems: 'center', gap: 0.5, pr: 1, borderRight: 1, borderColor: 'divider' }}
      >
        <Box sx={{ fontSize: 14, fontWeight: 600, color: '#111827', px: 0.5, userSelect: 'none' }}>
          Aa
        </Box>
        <Tooltip title="Выбрать размер шрифта">
          <button
            type="button"
            data-testid="font-size-display"
            aria-label="Выбрать размер шрифта"
            onClick={(event) => setFontMenuAnchor(event.currentTarget)}
            style={{
              height: 30,
              minWidth: 42,
              padding: '0 8px',
              borderRadius: 6,
              border: fontMenuAnchor ? '2px solid #3B82F6' : '1px solid rgba(0,0,0,0.15)',
              backgroundColor: fontMenuAnchor ? 'rgba(59, 130, 246, 0.08)' : '#F9FAFB',
              color: '#111827',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {data.fontSize}
          </button>
        </Tooltip>
        <Box sx={{ display: 'flex', flexDirection: 'column', ml: 0.25 }}>
          <Tooltip title="Увеличить размер шрифта" placement="top">
            <span>
              <IconButton
                size="small"
                onClick={() => handleFontSizeChange(2)}
                disabled={data.fontSize >= STICKY_NOTE_MAX_FONT_SIZE}
                aria-label="Увеличить размер шрифта"
                sx={{ p: '1px', color: '#374151', height: 15, width: 20 }}
              >
                <ArrowUpIcon sx={{ fontSize: 16 }} />
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title="Уменьшить размер шрифта" placement="bottom">
            <span>
              <IconButton
                size="small"
                onClick={() => handleFontSizeChange(-2)}
                disabled={data.fontSize <= STICKY_NOTE_MIN_FONT_SIZE}
                aria-label="Уменьшить размер шрифта"
                sx={{ p: '1px', color: '#374151', height: 15, width: 20 }}
              >
                <ArrowDownIcon sx={{ fontSize: 16 }} />
              </IconButton>
            </span>
          </Tooltip>
        </Box>
        <Popover
          open={fontMenuAnchor != null}
          anchorEl={fontMenuAnchor}
          onClose={() => setFontMenuAnchor(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
          transformOrigin={{ vertical: 'top', horizontal: 'left' }}
          disableRestoreFocus
          slotProps={{
            paper: {
              sx: {
                mt: 1,
                borderRadius: '10px',
                bgcolor: '#fff',
                color: '#111827',
                boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
                minWidth: 76,
                maxHeight: 240,
                overflowY: 'auto',
                py: 0.5,
              },
            },
          }}
        >
          {FONT_SIZE_PRESETS.map((size) => (
            <MenuItem
              key={size}
              selected={data.fontSize === size}
              disabled={size < STICKY_NOTE_MIN_FONT_SIZE || size > STICKY_NOTE_MAX_FONT_SIZE}
              onClick={() => handleFontSizeSelect(size)}
              sx={{
                justifyContent: 'center',
                fontSize: 14,
                fontWeight: data.fontSize === size ? 700 : 400,
                color: '#111827',
                py: 0.75,
                '&.Mui-selected': { bgcolor: 'rgba(59, 130, 246, 0.12)' },
              }}
            >
              {size}
            </MenuItem>
          ))}
        </Popover>
      </Box>

      {/* Bold Toggle */}
      <Box
        component="div"
        role="group"
        aria-label="Жирность текста"
        sx={{ display: 'flex', alignItems: 'center', gap: 2, px: 1, borderRight: 1, borderColor: 'divider' }}
      >
        <Tooltip title={data.fontWeight === 'BOLD' ? 'Убрать жирность' : 'Сделать жирным'}>
          <ToggleButton
            value="BOLD"
            size="small"
            selected={data.fontWeight === 'BOLD'}
            onClick={handleFontWeightToggle}
            aria-label={data.fontWeight === 'BOLD' ? 'Убрать жирность' : 'Сделать жирным'}
            aria-pressed={data.fontWeight === 'BOLD'}
            sx={{
              width: BUTTON_SIZE,
              height: BUTTON_SIZE,
              minWidth: BUTTON_SIZE,
              p: 0.5,
              border: 'none',
              boxShadow: 'none',
              color: '#374151',
              '&.Mui-selected': {
                backgroundColor: 'rgba(25, 118, 210, 0.12)',
                color: 'rgb(25, 118, 210)',
                '&:hover': {
                  backgroundColor: 'rgba(25, 118, 210, 0.16)',
                },
              },
              '&:hover': {
                backgroundColor: 'action.hover',
              },
            }}
          >
            <BoldIcon fontSize="small" />
          </ToggleButton>
        </Tooltip>
      </Box>

      {/* Text Align */}
      <Box
        component="div"
        role="group"
        aria-label="Выравнивание текста"
        sx={{ display: 'flex', alignItems: 'center', gap: 2 }}
      >
        <Tooltip title="По левому краю">
          <ToggleButton
            value="LEFT"
            size="small"
            selected={data.textAlign === 'LEFT'}
            onClick={() => handleTextAlignChange('LEFT')}
            aria-label="По левому краю"
            aria-pressed={data.textAlign === 'LEFT'}
            sx={{
              width: BUTTON_SIZE,
              height: BUTTON_SIZE,
              minWidth: BUTTON_SIZE,
              p: 0.5,
              border: 'none',
              boxShadow: 'none',
              color: '#374151',
              '&.Mui-selected': {
                backgroundColor: 'rgba(25, 118, 210, 0.12)',
                color: 'rgb(25, 118, 210)',
                '&:hover': {
                  backgroundColor: 'rgba(25, 118, 210, 0.16)',
                },
              },
              '&:hover': {
                backgroundColor: 'action.hover',
              },
            }}
          >
            <AlignLeftIcon fontSize="small" />
          </ToggleButton>
        </Tooltip>
        <Tooltip title="По центру">
          <ToggleButton
            value="CENTER"
            size="small"
            selected={data.textAlign === 'CENTER'}
            onClick={() => handleTextAlignChange('CENTER')}
            aria-label="По центру"
            aria-pressed={data.textAlign === 'CENTER'}
            sx={{
              width: BUTTON_SIZE,
              height: BUTTON_SIZE,
              minWidth: BUTTON_SIZE,
              p: 0.5,
              border: 'none',
              boxShadow: 'none',
              color: '#374151',
              '&.Mui-selected': {
                backgroundColor: 'rgba(25, 118, 210, 0.12)',
                color: 'rgb(25, 118, 210)',
                '&:hover': {
                  backgroundColor: 'rgba(25, 118, 210, 0.16)',
                },
              },
              '&:hover': {
                backgroundColor: 'action.hover',
              },
            }}
          >
            <AlignCenterIcon fontSize="small" />
          </ToggleButton>
        </Tooltip>
        <Tooltip title="По правому краю">
          <ToggleButton
            value="RIGHT"
            size="small"
            selected={data.textAlign === 'RIGHT'}
            onClick={() => handleTextAlignChange('RIGHT')}
            aria-label="По правому краю"
            aria-pressed={data.textAlign === 'RIGHT'}
            sx={{
              width: BUTTON_SIZE,
              height: BUTTON_SIZE,
              minWidth: BUTTON_SIZE,
              p: 0.5,
              border: 'none',
              boxShadow: 'none',
              color: '#374151',
              '&.Mui-selected': {
                backgroundColor: 'rgba(25, 118, 210, 0.12)',
                color: 'rgb(25, 118, 210)',
                '&:hover': {
                  backgroundColor: 'rgba(25, 118, 210, 0.16)',
                },
              },
              '&:hover': {
                backgroundColor: 'action.hover',
              },
            }}
          >
            <AlignRightIcon fontSize="small" />
          </ToggleButton>
        </Tooltip>
      </Box>

      <Box
        component="div"
        role="group"
        aria-label="Размер стикера"
        sx={{ display: 'flex', alignItems: 'center', pr: 1, borderRight: 1, borderColor: 'divider' }}
      >
        <Tooltip title="Размер стикера (S / M / L)">
          <button
            type="button"
            aria-label={`Размер стикера: ${currentSizePreset}`}
            onClick={(event) => setSizeMenuAnchor(event.currentTarget)}
            style={{
              width: 34,
              height: 30,
              borderRadius: 6,
              border: sizeMenuAnchor ? '2px solid #3B82F6' : '1px solid rgba(0,0,0,0.15)',
              backgroundColor: sizeMenuAnchor ? 'rgba(59, 130, 246, 0.08)' : '#F9FAFB',
              color: '#111827',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {currentSizePreset}
          </button>
        </Tooltip>
        <Popover
          open={sizeMenuAnchor != null}
          anchorEl={sizeMenuAnchor}
          onClose={() => setSizeMenuAnchor(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
          transformOrigin={{ vertical: 'top', horizontal: 'center' }}
          disableRestoreFocus
          slotProps={{
            paper: {
              sx: {
                mt: 1,
                borderRadius: '10px',
                bgcolor: '#fff',
                color: '#111827',
                boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
                py: 0.5,
              },
            },
          }}
        >
          {STICKER_SIZE_PRESETS.map((preset) => (
            <MenuItem
              key={preset.label}
              selected={currentSizePreset === preset.label}
              onClick={() => handleStickerSizeSelect(preset.size)}
              sx={{
                fontSize: 13,
                fontWeight: currentSizePreset === preset.label ? 700 : 500,
                color: '#111827',
                gap: 1.5,
              }}
            >
              <strong>{preset.label}</strong>
              <span style={{ color: '#6B7280', fontSize: 12 }}>{preset.size}×{preset.size}</span>
            </MenuItem>
          ))}
        </Popover>
      </Box>

      {/* Delete */}
      <Tooltip title="Удалить стикер">
        <IconButton
          size="small"
          aria-label="Удалить стикер"
          onClick={(e) => {
            // Prevent event propagation that may select or edit the block
            e.stopPropagation();
            e.preventDefault();
            if (useEditorStore.getState().readOnly) return;
            if (block) {
              useEditorStore.getState().selectBlock(null);
              useEditorStore.getState().deleteBlock(block.id);
            }
          }}
          sx={{ color: '#374151', padding: '4px' }}
        >
          <DeleteIcon fontSize="small" />
        </IconButton>
      </Tooltip>
    </div>
  );
};
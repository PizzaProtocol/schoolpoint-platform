import React from 'react';
import { Box, Divider, IconButton, Select, Tooltip, Typography } from '@mui/material';
import { ANNOTATION_COLORS } from '../model/annotationTypes';
import { TEXT_BOX_FONT_SIZE_OPTIONS } from '../model/textBoxLogic';

interface TextBoxStyleControlsProps {
  /** Effective color: selected TEXT_BOX wins, else the tool style for new boxes. */
  effectiveColor: string;
  /** Effective font size in pt: selected TEXT_BOX wins, else the tool style. */
  effectiveFontSize: number;
  /** Dual-write: tool style for new boxes + immediate update of the selected box. */
  onColorChange: (color: string) => void;
  /** Dual-write: tool style for new boxes + immediate update of the selected box. */
  onFontSizeChange: (fontSize: number) => void;
}

/**
 * Shared TEXT_BOX color + font-size controls for IMAGE surfaces
 * (InteractiveImageCard, ImageQuestionComposer).
 *
 * Same SSOT and semantics as the PDF toolbar (`PdfToolbar` text block +
 * `PdfFormEditor` dual-write): `ANNOTATION_COLORS` swatches with the active
 * one pressed, `Размер:` native dropdown over `TEXT_BOX_FONT_SIZE_OPTIONS`
 * (+ fallback for non-preset sizes). Font size stays pt; display scaling is
 * the rendering layer's job. PDF components are untouched.
 */
export function TextBoxStyleControls({
  effectiveColor,
  effectiveFontSize,
  onColorChange,
  onFontSizeChange,
}: TextBoxStyleControlsProps): React.JSX.Element {
  return (
    <>
      <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
      <Box
        data-testid="image-text-colors"
        sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}
        role="toolbar"
        aria-label="Цвет текста"
      >
        {ANNOTATION_COLORS.map((c) => {
          const isActive = effectiveColor?.toLowerCase() === c.value.toLowerCase();
          return (
            <Tooltip key={c.value} title={c.label} placement="bottom">
              <span>
                <IconButton
                  size="small"
                  aria-label={`Color ${c.label}`}
                  aria-pressed={isActive}
                  onClick={() => onColorChange(c.value)}
                  sx={{ width: 18, height: 18, p: 0, bgcolor: c.value, border: isActive ? '2px solid' : '1px solid', borderColor: isActive ? 'primary.main' : 'divider', '&:hover': { bgcolor: c.value, opacity: 0.85 } }}
                />
              </span>
            </Tooltip>
          );
        })}
      </Box>
      <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
      <Box
        data-testid="image-text-size-input"
        sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}
        role="toolbar"
        aria-label="Размер шрифта"
      >
        <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.7rem' }}>
          Размер:
        </Typography>
        <Select
          native
          size="small"
          value={effectiveFontSize}
          aria-label="Размер шрифта в пунктах"
          onChange={(e) => {
            const next = Number(e.target.value);
            if (Number.isFinite(next) && next !== effectiveFontSize) {
              onFontSizeChange(next);
            }
          }}
          sx={{ fontSize: '0.78rem', '& .MuiNativeSelect-select': { py: 0.25, pr: 3 } }}
        >
          {TEXT_BOX_FONT_SIZE_OPTIONS.map((size) => (
            <option key={size} value={size}>
              {`${size} pt`}
            </option>
          ))}
          {!(TEXT_BOX_FONT_SIZE_OPTIONS as readonly number[]).includes(effectiveFontSize) && (
            <option value={effectiveFontSize}>
              {`${effectiveFontSize} pt`}
            </option>
          )}
        </Select>
      </Box>
    </>
  );
}

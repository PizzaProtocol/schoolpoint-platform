import React from 'react';
import { Box, Typography, ButtonBase, Tooltip } from '@mui/material';
import { motion } from 'framer-motion';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { ACCENT_PALETTES } from '../managers/AccentColorManager';
import type { AccentColor } from '../types/preferences.types';

const ACCENT_KEYS = {
  GREEN: 'preferences.accentGreen',
  BLUE: 'preferences.accentBlue',
  ORANGE: 'preferences.accentOrange',
  PURPLE: 'preferences.accentPurple',
  PINK: 'preferences.accentPink',
  RED: 'preferences.accentRed',
} as const;

interface AccentColorSelectorProps {
  value: AccentColor;
  onChange: (color: AccentColor) => void;
}

export const AccentColorSelector: React.FC<AccentColorSelectorProps> = ({ value, onChange }) => {
  const { t } = useTranslation();

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: 'repeat(6, 1fr)',
        gap: 2,
        maxWidth: 480,
      }}
    >
      {(Object.keys(ACCENT_PALETTES) as AccentColor[]).map((color) => {
        const palette = ACCENT_PALETTES[color];
        const active = value === color;
        const label = t(ACCENT_KEYS[color]);
        return (
          <Tooltip key={color} title={label} arrow placement="top">
            <ButtonBase
              onClick={() => onChange(color)}
              aria-label={`${label} accent color`}
              aria-pressed={active}
              focusRipple
              sx={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 1,
                p: 1.5,
                borderRadius: '12px',
                border: '2px solid',
                borderColor: active ? palette.primary : 'divider',
                backgroundColor: active ? `${palette.primary}10` : 'transparent',
                transition: 'all 200ms ease',
                '&:hover': {
                  borderColor: palette.primary,
                  backgroundColor: `${palette.primary}08`,
                },
                '&:focus-visible': {
                  outline: '2px solid',
                  outlineColor: palette.primary,
                  outlineOffset: 2,
                },
              }}
            >
              <motion.div
                animate={active ? { scale: [1, 1.15, 1] } : { scale: 1 }}
                transition={{ duration: 0.3 }}
              >
                <Box
                  sx={{
                    width: 32,
                    height: 32,
                    borderRadius: '50%',
                    backgroundColor: palette.primary,
                    border: active ? '2px solid' : 'none',
                    borderColor: 'background.paper',
                    boxShadow: active ? `0 0 0 2px ${palette.primary}` : 'none',
                  }}
                />
              </motion.div>
              <Typography
                variant="caption"
                sx={{
                  fontWeight: active ? 600 : 400,
                  color: active ? 'text.primary' : 'text.secondary',
                  fontSize: 11,
                }}
              >
                {label}
              </Typography>
            </ButtonBase>
          </Tooltip>
        );
      })}
    </Box>
  );
};

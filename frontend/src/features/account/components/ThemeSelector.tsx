import React from 'react';
import { Box, Typography, ButtonBase } from '@mui/material';
import { tokens } from '../../../shared/design-system/tokens';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import type { ThemeMode } from '../types/preferences.types';

const THEMES = [
  { value: 'LIGHT' as ThemeMode, labelKey: 'profile.preferences.themeLight', descriptionKey: 'profile.preferences.themeLightDescription', icon: '☀️' },
  { value: 'DARK' as ThemeMode, labelKey: 'profile.preferences.themeDark', descriptionKey: 'profile.preferences.themeDarkDescription', icon: '🌙' },
  { value: 'SYSTEM' as ThemeMode, labelKey: 'profile.preferences.themeSystem', descriptionKey: 'profile.preferences.themeSystemDescription', icon: '💻' },
] as const;

interface ThemeSelectorProps {
  value: ThemeMode;
  onChange: (theme: ThemeMode) => void;
}

export const ThemeSelector: React.FC<ThemeSelectorProps> = ({ value, onChange }) => {
  const { t } = useTranslation();

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)' },
        gap: 2,
      }}
    >
      {THEMES.map((theme) => {
        const active = value === theme.value;
        return (
          <ButtonBase
            key={theme.value}
            onClick={() => onChange(theme.value)}
            aria-label={t(theme.labelKey)}
            aria-pressed={active}
            focusRipple
            sx={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'flex-start',
              textAlign: 'left',
              flexDirection: 'column',
              width: '100%',
              p: 1.5,
              borderRadius: '12px',
              border: '1.5px solid',
              borderColor: active ? 'primary.main' : 'divider',
              backgroundColor: active ? tokens.brand.primarySoft : 'background.paper',
              transition: `all ${tokens.motion.base}ms ease`,
              '&:hover': {
                borderColor: active ? 'primary.main' : 'text.disabled',
              },
              '&:focus-visible': {
                outline: '2px solid',
                outlineColor: 'primary.main',
                outlineOffset: 2,
              },
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 0.5 }}>
              <Box
                sx={{
                  fontSize: '18px',
                  lineHeight: 1,
                  color: active ? 'primary.main' : 'text.secondary',
                }}
              >
                {theme.icon}
              </Box>
              <Typography
                variant="body2"
                sx={{
                  fontWeight: 600,
                  color: active ? 'primary.main' : 'text.primary',
                  lineHeight: 1.2,
                }}
              >
                {t(theme.labelKey)}
              </Typography>
            </Box>
            <Typography
              variant="caption"
              sx={{
                color: active ? 'text.primary' : 'text.secondary',
                lineHeight: 1.3,
              }}
            >
              {t(theme.descriptionKey)}
            </Typography>
          </ButtonBase>
        );
      })}
    </Box>
  );
};

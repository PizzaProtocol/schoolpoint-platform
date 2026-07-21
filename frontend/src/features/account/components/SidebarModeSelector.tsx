import React from 'react';
import { Box, Typography, ButtonBase } from '@mui/material';
import { tokens } from '../../../shared/design-system/tokens';
import { useTranslation } from '../../../shared/i18n/useTranslation';

const OPTIONS = [
  { value: false as const, labelKey: 'profile.preferences.sidebarExpanded', descriptionKey: 'profile.preferences.sidebarExpandedDescription', icon: '◀▶' },
  { value: true as const, labelKey: 'profile.preferences.sidebarCollapsed', descriptionKey: 'profile.preferences.sidebarCollapsedDescription', icon: '▶◀' },
] as const;

interface SidebarModeSelectorProps {
  value: boolean;
  onChange: (collapsed: boolean) => void;
}

export const SidebarModeSelector: React.FC<SidebarModeSelectorProps> = ({ value, onChange }) => {
  const { t } = useTranslation();

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' },
        gap: 2,
      }}
    >
      {OPTIONS.map((opt) => {
        const active = value === opt.value;
        return (
          <ButtonBase
            key={String(opt.value)}
            onClick={() => onChange(opt.value)}
            aria-label={t(opt.labelKey)}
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
                  fontSize: '14px',
                  lineHeight: 1,
                  color: active ? 'primary.main' : 'text.secondary',
                }}
              >
                {opt.icon}
              </Box>
              <Typography
                variant="body2"
                sx={{
                  fontWeight: 600,
                  color: active ? 'primary.main' : 'text.primary',
                  lineHeight: 1.2,
                }}
              >
                {t(opt.labelKey)}
              </Typography>
            </Box>
            <Typography
              variant="caption"
              sx={{
                color: active ? 'text.primary' : 'text.secondary',
                lineHeight: 1.3,
              }}
            >
              {t(opt.descriptionKey)}
            </Typography>
          </ButtonBase>
        );
      })}
    </Box>
  );
};

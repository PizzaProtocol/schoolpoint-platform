import React from 'react';
import { Box, Typography, ButtonBase } from '@mui/material';
import { tokens } from '../../../shared/design-system/tokens';
import type { DateFormat } from '../types/preferences.types';

interface DateFormatOption {
  value: DateFormat;
  example: string;
  label: string;
}

const FORMATS: DateFormatOption[] = [
  { value: 'DD_MM_YYYY', example: '31.12.2026', label: 'DD.MM.YYYY' },
  { value: 'MM_DD_YYYY', example: '12/31/2026', label: 'MM/DD/YYYY' },
  { value: 'YYYY_MM_DD', example: '2026-12-31', label: 'YYYY-MM-DD' },
];

interface DateFormatSelectorProps {
  value: DateFormat;
  onChange: (format: DateFormat) => void;
}

export const DateFormatSelector: React.FC<DateFormatSelectorProps> = ({ value, onChange }) => (
  <Box
    sx={{
      display: 'grid',
      gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' },
      gap: 2,
    }}
  >
    {FORMATS.map((fmt) => {
      const active = value === fmt.value;
      return (
        <ButtonBase
          key={fmt.value}
          onClick={() => onChange(fmt.value)}
          aria-label={fmt.label}
          aria-pressed={active}
          focusRipple
          sx={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            width: '100%',
            p: 2,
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
          <Typography
            variant="body1"
            sx={{
              fontWeight: 600,
              fontSize: '1.1rem',
              color: active ? 'primary.main' : 'text.primary',
              mb: 0.5,
              fontFamily: 'monospace',
            }}
          >
            {fmt.example}
          </Typography>
          <Typography
            variant="caption"
            sx={{
              color: active ? 'text.primary' : 'text.secondary',
              fontFamily: 'monospace',
            }}
          >
            {fmt.label}
          </Typography>
        </ButtonBase>
      );
    })}
  </Box>
);

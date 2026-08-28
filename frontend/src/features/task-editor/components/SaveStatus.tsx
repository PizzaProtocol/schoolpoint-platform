import type { ReactNode } from 'react';
import { Box, Typography, alpha, useTheme } from '@mui/material';
import { ErrorOutline as ErrorIcon, CheckCircle as CheckIcon, Save as SaveIcon } from '@mui/icons-material';
import type { SaveState } from '../model/editorStore';

interface SaveStatusProps {
  state: SaveState;
  lastError?: string | null;
}

const STATE_CONFIG: Record<SaveState, { label: string; icon: ReactNode; color: string }> = {
  idle: { label: '', icon: null, color: 'text.secondary' },
  unsaved: { label: 'Не сохранено', icon: null, color: 'warning.main' },
  saving: { label: 'Сохранение...', icon: <SaveIcon sx={{ fontSize: 14 }} />, color: 'text.secondary' },
  saved: { label: 'Сохранено', icon: <CheckIcon sx={{ fontSize: 14 }} />, color: 'success.main' },
  error: { label: 'Ошибка', icon: <ErrorIcon sx={{ fontSize: 14 }} />, color: 'error.main' },
  creating: { label: 'Создание...', icon: <SaveIcon sx={{ fontSize: 14 }} />, color: 'text.secondary' },
};

export function SaveStatus({ state, lastError }: SaveStatusProps): ReactNode {
  const theme = useTheme();
  const config = STATE_CONFIG[state];
  console.log('[TASK SAVE STATUS] render', { state, lastError, label: config.label });

  if (lastError) {
    return (
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          px: 1.5,
          py: 0.75,
          borderRadius: 1.5,
          bgcolor: alpha(theme.palette.error.main, 0.15),
          border: '1px solid',
          borderColor: alpha(theme.palette.error.main, 0.4),
          color: '#ffffff',
          boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
        }}
      >
        <ErrorIcon sx={{ fontSize: 18, color: theme.palette.error.light }} />
        <Typography
          variant="caption"
          sx={{
            color: '#ffffff',
            fontWeight: 500,
            fontSize: '0.8125rem',
            lineHeight: 1.2,
          }}
        >
          {lastError}
        </Typography>
      </Box>
    );
  }

  if (!config.label) return null;

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, color: config.color }}>
      {config.icon}
      <Typography variant="caption" sx={{ fontWeight: 500 }}>
        {config.label}
      </Typography>
    </Box>
  );
}

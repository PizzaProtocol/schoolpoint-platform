import React from 'react';
import { Box, Typography, Stack } from '@mui/material';
import { useTranslation } from '../../../../../shared/i18n/useTranslation';

interface ContentRendererProps {
  details: Record<string, unknown>;
}

export const ContentRenderer: React.FC<ContentRendererProps> = ({ details }) => {
  const { t } = useTranslation();
  const items: { label: string; value: unknown }[] = [];

  for (const [key, value] of Object.entries(details)) {
    if (key === 'schema') continue;
    items.push({ label: key, value });
  }

  if (items.length === 0) {
    return <Typography variant="body2" color="text.disabled">{t('audit.noDetails')}</Typography>;
  }

  return (
    <Stack spacing={0.5}>
      {items.map((item) => (
        <Box key={item.label} sx={{ display: 'flex', gap: 1 }}>
          <Typography variant="caption" color="text.secondary" sx={{ minWidth: 80 }}>
            {item.label}:
          </Typography>
          <Typography variant="body2">
            {typeof item.value === 'string' || typeof item.value === 'number'
              ? String(item.value)
              : JSON.stringify(item.value)}
          </Typography>
        </Box>
      ))}
    </Stack>
  );
};

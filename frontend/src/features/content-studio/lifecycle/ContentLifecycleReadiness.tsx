import React from 'react';
import { Box, LinearProgress, Typography } from '@mui/material';
import type { ContentViewModel } from './types';

export interface ContentLifecycleReadinessProps {
  /** Модель жизненного цикла — готовность уже вычислена из чеклиста. */
  model: ContentViewModel;
}

export const ContentLifecycleReadiness: React.FC<ContentLifecycleReadinessProps> = ({ model }) => {
  const { done, total, percent } = model.readiness;
  if (total === 0) return null;

  const isReady = percent != null && percent === 100;

  return (
    <Box sx={{ width: '100%', maxWidth: 380, display: 'flex', flexDirection: 'column', gap: 0.75 }}>
      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
        Готовность к публикации
      </Typography>
      <LinearProgress
        variant={percent != null ? 'determinate' : 'indeterminate'}
        value={percent ?? 0}
        color={isReady ? 'success' : 'warning'}
        sx={{ height: 3, borderRadius: 2 }}
      />
      <Typography
        variant="body2"
        sx={{
          fontWeight: 600,
          lineHeight: 1.35,
          color: isReady ? 'success.main' : 'text.primary',
        }}
      >
        {isReady ? 'Контент готов на 100%' : `${done} из ${total} требований выполнено`}
      </Typography>
    </Box>
  );
};

export default ContentLifecycleReadiness;
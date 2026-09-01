import React from 'react';
import { Box, Typography } from '@mui/material';
import type { ContentViewModel } from './types';

interface ContentLifecycleContextProps {
  /** Готовая модель жизненного цикла (компонент только отображает её). */
  model: ContentViewModel;
}

/**
 * Context Block раскрытой карточки — показывает только действительно полезную
 * информацию, которой нет в бейдже статуса: контекст версии (первая версия,
 * основано на опубликованной, есть неопубликованные изменения). Следующий шаг
 * (Action Hint) отображается отдельным компонентом над Primary Action.
 * <p>
 * Если сообщать нечего, компонент не рендерится вовсе — пустое место
 * не создаётся.
 */
export const ContentLifecycleContext: React.FC<ContentLifecycleContextProps> = ({ model }) => {
  if (model.context == null) return null;

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        gap: 0.5,
        px: 1.5,
        py: 1,
        borderRadius: 1,
        bgcolor: 'action.hover',
      }}
    >
      <Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1.4 }}>
        {model.context}
      </Typography>
    </Box>
  );
};

export default ContentLifecycleContext;
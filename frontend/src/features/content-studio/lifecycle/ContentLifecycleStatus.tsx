import React from 'react';
import { Box, Chip, Typography } from '@mui/material';
import type { ContentViewModel } from './types';

interface ContentLifecycleStatusProps {
  /** Готовая модель жизненного цикла (компонент ничего не вычисляет сам). */
  model: ContentViewModel;
}

/**
 * Компактный статус жизненного цикла контента: бейдж состояния и номер версии.
 * <p>
 * Отображается в центральной зоне Header: одна строка, без дополнительных
 * подсказок (следующий шаг и пояснение раскрываются в баннере карточки).
 * Чисто презентационный: рендерит только готовую модель ({@link ContentViewModel}).
 */
export const ContentLifecycleStatus: React.FC<ContentLifecycleStatusProps> = ({ model }) => {
  const version = model.currentVersion ?? model.version;

  return (
    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
      <Chip size="small" variant="outlined" color={model.badge.color} label={model.badge.label} />
      {version != null && (
        <Typography
          variant="caption"
          component="span"
          color="text.secondary"
          sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}
        >
          v{version}
        </Typography>
      )}
    </Box>
  );
};

export default ContentLifecycleStatus;
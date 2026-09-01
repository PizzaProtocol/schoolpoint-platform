import React from 'react';
import { Box, Button, Typography } from '@mui/material';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import type { ContentViewModel } from './types';

export interface ContentLifecycleHintProps {
  /** Текущая модель жизненного цикла — компонент только рендерит nextStep. */
  model: ContentViewModel;
  /**
   * Обработчик перехода к действию (например, «Создать первый урок»).
   * Если задан — следующий шаг рендерится как настоящая кнопка (CTA).
   * Если нет — шаг показывается обычным текстом, но визуально оформленным
   * как следующий шаг.
   */
  onAction?: () => void;
}

/**
 * Следующий шаг (Next Step) карточки контента.
 * <p>
 * Когда для действия существует маршрут или обработчик ({@link onAction}) —
 * шаг становится активным элементом (кнопкой). Иначе рендерится как
 * визуально выделенный «следующий шаг» без стрелки: переход невозможен,
 * поэтому стрелка лишь создавала бы ложное ожидание навигации. Не рендерится,
 * если шага нет.
 */
export const ContentLifecycleHint: React.FC<ContentLifecycleHintProps> = ({ model, onAction }) => {
  if (!model.nextStep) return null;

  if (onAction) {
    return (
      <Button
        size="small"
        variant="outlined"
        color="primary"
        endIcon={<ArrowForwardIcon />}
        onClick={onAction}
        sx={{ alignSelf: 'flex-start', textTransform: 'none', px: 1.5, minHeight: 30 }}
      >
        {model.nextStep}
      </Button>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.25 }}>
      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
        Следующий шаг
      </Typography>
      <Typography
        variant="body2"
        sx={{
          color: 'primary.main',
          fontWeight: 600,
          lineHeight: 1.35,
        }}
      >
        {model.nextStep}
      </Typography>
    </Box>
  );
};

export default ContentLifecycleHint;
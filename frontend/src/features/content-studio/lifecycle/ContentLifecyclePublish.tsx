import React from 'react';
import { Box, Button, Tooltip, Typography } from '@mui/material';
import PublishIcon from '@mui/icons-material/Publish';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import { checklistItemShortLabel } from './checklistLabels';
import type { ContentViewModel } from './types';

export interface ContentLifecyclePublishProps {
  /** Готовая модель жизненного цикла (компонент только рендерит её конфигурацию). */
  model: ContentViewModel;
  /** Выполняется ли операция публикации в текущий момент. */
  isPending?: boolean;
  onPublish?: () => void;
  /** Компактный размер для Header карточки (Primary Action). */
  compact?: boolean;
  /**
   * Показывать ли чеклист во всплывающей подсказке при недоступной публикации.
   * На детальной странице readiness показана отдельной секцией — подсказка
   * отключается, чтобы не дублировать информацию.
   */
  showChecklistTooltip?: boolean;
}

/** Контекстные причины статуса, не связанные с контентом (без чеклиста). */
function buildStatusReasons(model: ContentViewModel): string[] {
  const reasons: string[] = [];
  if (model.status === 'PUBLISHED' && !model.hasUnpublishedChanges) {
    reasons.push('Нет неопубликованных изменений');
  }
  if (model.status === 'ARCHIVED') {
    reasons.push('Контент в архиве — публикация недоступна');
  }
  return reasons;
}

/**
 * Главное действие карточки контента — «Опубликовать».
 * <p>
 * Кнопка всегда остаётся на месте и всегда выглядит как Primary CTA карточки
 * (дизайн-система, цвет Primary): когда публикация сейчас невозможна, она
 * disabled, но сохраняет идентичность главного действия — приглушённая версия
 * той же кнопки, а не второстепенный нейтральный контрол. Когда публикация
 * становится доступной, кнопка автоматически возвращается к полной акцентной
 * заливке (главный акцент карточки).
 * <p>
 * При наведении на недоступную кнопку открывается компактный чеклист
 * «Готовность к публикации»: выполненные пункты зелёные, невыполненные — нет.
 * Индикатор прогресса здесь не дублируется — он уже показан в блоке
 * готовности (Task 6).
 */
export const ContentLifecyclePublish: React.FC<ContentLifecyclePublishProps> = ({
  model,
  isPending = false,
  onPublish,
  compact = false,
  showChecklistTooltip = true,
}) => {
  const disabled = isPending || !model.canPublish || !model.publishAvailable;
  const statusReasons = buildStatusReasons(model);
  const showChecklist = !isPending && model.publishBlockers.length > 0 && model.status !== 'ARCHIVED';
  const showTooltip = showChecklistTooltip && (showChecklist || statusReasons.length > 0);

  return (
    <Box sx={{ display: 'inline-flex' }}>
      <Tooltip
        disableHoverListener={!showTooltip}
        title={
          showTooltip ? (
            <Box sx={{ minWidth: 240, maxWidth: 320 }}>
              <Typography variant="caption" sx={{ fontWeight: 700, display: 'block', mb: 0.75 }}>
                Готовность к публикации
              </Typography>
              {showChecklist && (
                <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none' }}>
                  {model.checklist.map((item) => (
                    <Box
                      key={item.key}
                      component="li"
                      sx={{ display: 'flex', alignItems: 'center', gap: 0.75, py: 0.4 }}
                    >
                      {item.done ? (
                        <CheckCircleIcon sx={{ fontSize: 16, color: 'success.main', flexShrink: 0 }} />
                      ) : (
                        <RadioButtonUncheckedIcon sx={{ fontSize: 16, color: 'text.disabled', flexShrink: 0 }} />
                      )}
                      <Typography
                        variant="caption"
                        sx={{
                          lineHeight: 1.35,
                          color: item.done ? 'text.primary' : 'text.secondary',
                          fontWeight: item.done ? 600 : 400,
                        }}
                      >
                        {checklistItemShortLabel(item)}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              )}
              {statusReasons.map((reason) => (
                <Typography
                  key={reason}
                  variant="caption"
                  color="text.secondary"
                  sx={{ display: 'block', mt: showChecklist ? 0.75 : 0, lineHeight: 1.35 }}
                >
                  {reason}
                </Typography>
              ))}
            </Box>
          ) : null
        }
        placement="bottom-end"
        arrow
        slotProps={{ tooltip: { sx: { maxWidth: 340 } } }}
      >
        <span>
          <Button
            variant="contained"
            color="primary"
            size={compact ? 'small' : 'medium'}
            startIcon={<PublishIcon />}
            disabled={disabled}
            onClick={onPublish}
            sx={{
              textTransform: 'none',
              px: compact ? 1.5 : 2.25,
              minHeight: compact ? 30 : 38,
              fontWeight: 600,
              flexShrink: 0,
              boxShadow: disabled ? 0 : 1,
              ...(disabled && {
                // Первичное действие в приглушённом виде: та же Primary-кнопка,
                // но «фейд», чтобы было видно — это главный следующий шаг.
                backgroundColor: 'primary.main',
                color: 'primary.contrastText',
                opacity: 0.55,
                '&:hover': { backgroundColor: 'primary.main' },
              }),
            }}
          >
            Опубликовать
          </Button>
        </span>
      </Tooltip>
    </Box>
  );
};

export default ContentLifecyclePublish;
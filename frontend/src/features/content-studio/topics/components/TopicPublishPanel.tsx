import { Box, Button, Card, Chip, LinearProgress, Typography } from '@mui/material';
import PublishIcon from '@mui/icons-material/Publish';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import { checklistItemShortLabel } from '../../lifecycle/checklistLabels';
import type { ContentViewModel } from '../../lifecycle/types';

export interface TopicPublishPanelProps {
  /** Готовая модель жизненного цикла (панель только отображает её конфигурацию). */
  model: ContentViewModel;
  /** Выполняется ли публикация в данный момент (блокирует кнопку). */
  isPublishing?: boolean;
  /** Действие «Опубликовать». */
  onPublish?: () => void;
}

/**
 * Панель «Публикация» — нижняя панель рабочего пространства, завершение
 * рабочего процесса (Workspace → Footer → Publish). НЕ sticky: публикация —
 * финальный этап, она появляется после контента естественно и не перекрывает
 * растущий список. Минимальный контраст (фон страницы), меньший радиус (1),
 * плотные отступы (py 0.75, gap 0.5), чипы чек-листа вплотную друг к другу —
 * пункты воспринимаются как единый процесс.
 */
export const TopicPublishPanel: React.FC<TopicPublishPanelProps> = ({
  model,
  isPublishing = false,
  onPublish,
}) => {
  const { done, total, percent } = model.readiness;
  const isReady = percent === 100;
  const isDisabled = isPublishing || !isReady || !model.canPublish;
  const pending = model.checklist.filter((item) => !item.done);

  const statusReason =
    model.status === 'ARCHIVED'
      ? 'Контент в архиве — публикация недоступна'
      : null;
  /** Позитивный статус, когда все обязательные требования чеклиста выполнены. */
  const readyLabel =
    model.status === 'PUBLISHED' && !model.hasUnpublishedChanges
      ? 'Опубликовано'
      : 'Готово к публикации';

  return (
    <Card
      variant="outlined"
      sx={{
        borderRadius: 1,
        bgcolor: 'background.default',
      }}
    >
      <Box sx={{ px: 2, py: 0.75, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexShrink: 0 }}>
            <PublishIcon sx={{ fontSize: 16, color: 'text.secondary' }} />
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              Публикация
            </Typography>
          </Box>

          <Box sx={{ minWidth: 96, maxWidth: 200, flex: '1 1 96px' }}>
            <LinearProgress
              variant={percent != null ? 'determinate' : 'indeterminate'}
              value={percent ?? 0}
              color={isReady ? 'success' : 'warning'}
              sx={{ height: 3, borderRadius: 1 }}
            />
          </Box>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ flexShrink: 0, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}
          >
            {isReady ? 'готово' : `${done} из ${total}`}
          </Typography>

          <Box sx={{ flex: 1 }} />

          <Button
            variant="contained"
            color="primary"
            size="small"
            endIcon={<ArrowForwardIcon />}
            disabled={isDisabled}
            onClick={onPublish}
            sx={{ textTransform: 'none', fontWeight: 600, flexShrink: 0, px: 1.75, minHeight: 28 }}
          >
            Опубликовать
          </Button>
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25, flexWrap: 'wrap' }}>
          {model.checklist.map((item) => (
            <Chip
              key={item.key}
              size="small"
              variant="outlined"
              icon={
                item.done ? (
                  <CheckCircleIcon sx={{ fontSize: 14, color: 'success.main' }} />
                ) : (
                  <RadioButtonUncheckedIcon sx={{ fontSize: 14, color: 'text.disabled' }} />
                )
              }
              label={checklistItemShortLabel(item)}
              color={item.done ? 'success' : 'default'}
              sx={{
                height: 22,
                '& .MuiChip-label': {
                  fontSize: '0.75rem',
                  fontWeight: item.done ? 600 : 400,
                  px: 1,
                },
              }}
            />
          ))}

          <Box sx={{ flex: 1 }} />

          {pending.length > 0 && (
            <Typography
              variant="caption"
              color="warning.main"
              sx={{ fontWeight: 600, whiteSpace: 'nowrap', flexShrink: 0 }}
            >
              Не хватает: {pending.map((item) => checklistItemShortLabel(item)).join(', ')}
            </Typography>
          )}
          {isReady && !isPublishing && pending.length === 0 && model.status !== 'ARCHIVED' && (
            <Typography
              variant="caption"
              color="success.main"
              sx={{ fontWeight: 600, whiteSpace: 'nowrap', flexShrink: 0 }}
            >
              ✓ {readyLabel}
            </Typography>
          )}
          {model.status === 'ARCHIVED' && statusReason && (
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
              {statusReason}
            </Typography>
          )}
        </Box>
      </Box>
    </Card>
  );
};

export default TopicPublishPanel;
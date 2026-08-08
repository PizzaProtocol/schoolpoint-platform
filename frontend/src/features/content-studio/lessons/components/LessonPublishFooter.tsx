import { Box, Button, Card, Chip, LinearProgress, Typography } from '@mui/material';
import NavigateNextIcon from '@mui/icons-material/NavigateNext';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import { ContentLifecycleStatus } from '../../lifecycle/ContentLifecycleStatus';
import { checklistItemShortLabel } from '../../lifecycle/checklistLabels';
import type { ContentViewModel } from '../../lifecycle/types';

export interface LessonPublishFooterProps {
  /** Модель родительской темы — она несёт публикацию урока (ADR-014). */
  topicModel: ContentViewModel;
  /** Действие «Открыть тему» — публикация выполняется там. */
  onOpenTopic: () => void;
}

/**
 * Компактный футер «Публикация» на странице урока.
 * <p>
 * Урок не имеет собственного publish/archive (ADT: публикация на уровне темы),
 * поэтому футер честно отсылает к состоянию родительской темы: показывает её
 * готовность (чек-лист) и ведёт к теме, где выполняется публикация. Так
 * сохраняется единый паттерн страницы (Header → Workspace → sticky Publish),
 * не создавая ложных кнопок для несуществующего метода.
 */
export const LessonPublishFooter: React.FC<LessonPublishFooterProps> = ({ topicModel, onOpenTopic }) => {
  const { done, total, percent } = topicModel.readiness;
  const isReady = percent === 100;
  const pending = topicModel.checklist.filter((item) => !item.done);

  return (
    <Card
      variant="outlined"
      sx={{ borderRadius: 1, bgcolor: 'background.default' }}
    >
      <Box sx={{ px: 2, py: 0.75, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap' }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700, flexShrink: 0 }}>
            Публикация
          </Typography>
          <ContentLifecycleStatus model={topicModel} />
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
            endIcon={<NavigateNextIcon />}
            onClick={onOpenTopic}
            sx={{ textTransform: 'none', fontWeight: 600, flexShrink: 0, px: 1.75, minHeight: 28 }}
          >
            Открыть тему
          </Button>
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25, flexWrap: 'wrap' }}>
          {topicModel.checklist.map((item) => (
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
                '& .MuiChip-label': { fontSize: '0.75rem', fontWeight: item.done ? 600 : 400, px: 1 },
              }}
            />
          ))}
          <Box sx={{ flex: 1 }} />
          {pending.length > 0 && (
            <Typography variant="caption" color="warning.main" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
              Не хватает: {pending.map((item) => checklistItemShortLabel(item)).join(', ')}
            </Typography>
          )}
        </Box>
      </Box>
    </Card>
  );
};

export default LessonPublishFooter;
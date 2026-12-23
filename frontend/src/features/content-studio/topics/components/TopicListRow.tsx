import { Box, Typography } from '@mui/material';
import { ChevronRight as ChevronRightIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { ContentLifecycleStatus } from '../../lifecycle/ContentLifecycleStatus';
import { ContentLifecycleActions } from '../../lifecycle/ContentLifecycleActions';
import { buildTopicContentViewModel } from '../lifecycle';
import { contentTopicRoute } from '../../../../app/router/routes';
import { formatLessonsCount, formatExercisesCount } from '../../../../shared/utils/formatters';
import { formatDate } from '../../../../shared/utils/date-utils';
import { topicLessonsProgress } from '../utils/effectiveTarget';
import type { Topic } from '../types/Topic';

interface TopicListRowProps {
  topic: Topic;
  readOnly?: boolean;
  defaultLessonsPerTopic?: number | null;
  onEdit: (topic: Topic) => void;
  onDelete: (topic: Topic) => void;
  onArchive: (topicId: number) => void;
}

/**
 * Компактная строка темы для Topics List Page.
 * Только для поиска/выбора: название, статус, версия, счётчики, дата —
 * без больших карточек, progress bar и чеклистов. Клик открывает детали.
 */
export const TopicListRow: React.FC<TopicListRowProps> = ({
  topic,
  readOnly = false,
  defaultLessonsPerTopic,
  onEdit,
  onDelete,
  onArchive,
}) => {
  const navigate = useNavigate();
  const model = buildTopicContentViewModel(topic, { readOnly });
  const targetLabel = topic.targetLessonsCount != null
    ? `Цель: ${formatLessonsCount(topic.targetLessonsCount)}`
    : 'Цель: по умолчанию';
  const progress = topic.lessonCount != null
    ? topicLessonsProgress(topic, defaultLessonsPerTopic)
    : null;

  const metaParts = [
    topic.lessonCount != null ? formatLessonsCount(topic.lessonCount) : null,
    progress ? `Наполнение: ${progress.label}` : null,
    targetLabel,
    topic.activityCount != null ? formatExercisesCount(topic.activityCount) : null,
    topic.updatedAt ? `обновлено ${formatDate(topic.updatedAt)}` : null,
  ].filter((part): part is string => part != null);

  const openDetails = () => navigate(contentTopicRoute(topic.id));

  return (
    <Box
      role="button"
      tabIndex={0}
      onClick={openDetails}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openDetails();
        }
      }}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1.5,
        px: 2,
        py: 1.25,
        cursor: 'pointer',
        '&:hover': { bgcolor: 'action.hover' },
        '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: '-2px', borderRadius: 1 },
      }}
    >
      <Typography
        variant="body2"
        sx={{ minWidth: 24, textAlign: 'right', color: 'text.secondary', fontWeight: 600, flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}
      >
        {topic.sortOrder}.
      </Typography>

      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography
          variant="body1"
          sx={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
        >
          {topic.title}
        </Typography>
        {metaParts.length > 0 && (
          <Typography variant="caption" color="text.secondary" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'block' }}>
            {metaParts.join(' • ')}
          </Typography>
        )}
      </Box>

      <ContentLifecycleStatus model={model} />

      <Box onClick={(e) => e.stopPropagation()} sx={{ flexShrink: 0 }}>
        <ContentLifecycleActions
          model={model}
          onEdit={() => onEdit(topic)}
          onArchive={() => onArchive(topic.id)}
          onDelete={() => onDelete(topic)}
        />
      </Box>

      <ChevronRightIcon sx={{ fontSize: 18, color: 'text.disabled', flexShrink: 0 }} />
    </Box>
  );
};
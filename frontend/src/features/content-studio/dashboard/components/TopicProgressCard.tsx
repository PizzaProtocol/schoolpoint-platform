import React from 'react';
import { Box, LinearProgress, Paper, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { contentTopicRoute } from '../../../../app/router/routes';
import { effectiveTarget } from '../../topics/utils/effectiveTarget';
import { progressPercent } from '../utils/progress';
import type { Topic } from '../../topics/types/Topic';

interface TopicProgressCardProps {
  topics: Topic[];
  defaultLessonsPerTopic?: number | null;
  /**
   * Темы, прогресс которых уже показан в другом блоке Dashboard
   * (например, в «Продолжить работу»), чтобы не дублировать заголовки.
   */
  excludeTopicIds?: ReadonlySet<number>;
  limit?: number;
}

const DEFAULT_LIMIT = 5;

/**
 * Прогресс наполнения тем: lessonCount / effectiveTarget(topic, user).
 * Для темы с override используется targetLessonsCount, иначе — defaultLessonsPerTopic,
 * затем fallback 5.
 */
export const TopicProgressCard: React.FC<TopicProgressCardProps> = ({
  topics,
  defaultLessonsPerTopic,
  excludeTopicIds,
  limit = DEFAULT_LIMIT,
}) => {
  const { t } = useTranslation();

  const items = topics
    .filter((topic) => !excludeTopicIds?.has(topic.id))
    .filter((topic) => topic.lessonCount != null || topic.targetLessonsCount != null)
    .slice(0, limit);

  return (
    <Paper sx={{ p: 3, borderRadius: 2 }} data-testid="topic-progress-card">
      <Typography variant="h6" sx={{ fontWeight: 600, mb: 1.5 }}>
        {t('contentDashboard.progress.topicsTitle')}
      </Typography>

      {items.length === 0 ? (
        <Typography color="text.secondary">
          {t('contentDashboard.progress.topicsEmpty')}
        </Typography>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          {items.map((topic) => {
            const actual = topic.lessonCount ?? 0;
            const target = effectiveTarget(topic, defaultLessonsPerTopic);
            const percent = progressPercent(actual, target);
            return (
              <Box key={topic.id} data-testid={`topic-progress-${topic.id}`}>
                <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 1 }}>
                  <Typography
                    component={RouterLink}
                    to={contentTopicRoute(topic.id)}
                    variant="body2"
                    sx={{
                      fontWeight: 600,
                      color: 'text.primary',
                      textDecoration: 'none',
                      minWidth: 0,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      '&:hover': { color: 'primary.main', textDecoration: 'underline' },
                    }}
                  >
                    {topic.title}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0 }}>
                    {t('contentDashboard.progress.topicLessons', { actual, target })}
                    {' · '}
                    {t('contentDashboard.progress.percent', { percent })}
                  </Typography>
                </Box>
                <LinearProgress
                  variant="determinate"
                  value={percent}
                  sx={{ height: 6, borderRadius: 3, mt: 0.5 }}
                />
              </Box>
            );
          })}
        </Box>
      )}
    </Paper>
  );
};

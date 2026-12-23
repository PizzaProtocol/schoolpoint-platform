import React, { useMemo, useState } from 'react';
import { Box, Button, Chip, LinearProgress, Typography, alpha } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { contentLessonEditRoute } from '../../../../app/router/routes';
import type { LessonDraftResponse } from '../../lessons/types/LessonDraftResponse';
import type { Topic } from '../../topics/types/Topic';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { effectiveTarget } from '../../topics/utils/effectiveTarget';
import { progressPercent } from '../utils/progress';
import {
  hasSystemIssue,
  isContinueWorkingLesson,
  isStaleDraft,
  lessonDisplayTitle,
  lessonNextStep,
  lessonProgressText,
  lessonProgressView,
  lessonReadinessBadges,
} from '../readiness';

interface ContinueWorkingCardProps {
  items: LessonDraftResponse[];
  topicsById?: ReadonlyMap<number, Topic>;
  defaultLessonsPerTopic?: number | null;
}

const ACTUAL_LIMIT = 5;

export const ContinueWorkingCard: React.FC<ContinueWorkingCardProps> = ({
  items,
  topicsById,
  defaultLessonsPerTopic,
}) => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);

  const { actual, stale } = useMemo(() => {
    const working = items.filter(isContinueWorkingLesson);
    const actualItems = working
      .filter((l) => hasSystemIssue(l) || !isStaleDraft(l))
      .sort((a, b) => {
        const aIssue = hasSystemIssue(a) ? 0 : 1;
        const bIssue = hasSystemIssue(b) ? 0 : 1;
        if (aIssue !== bIssue) return aIssue - bIssue;
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
    const staleItems = working.filter((l) => !hasSystemIssue(l) && isStaleDraft(l));
    return { actual: actualItems, stale: staleItems };
  }, [items]);

  const visibleActual = actual.slice(0, ACTUAL_LIMIT);
  const visibleStale = expanded ? stale : [];

  const renderLesson = (lesson: LessonDraftResponse) => {
    const progress = lessonProgressView(lesson.readinessSummary);
    const text = lessonProgressText(lesson.readinessSummary);
    const required = lesson.readinessSummary?.required ?? 0;
    const nextStep = lessonNextStep(lesson.readinessSummary);
    const badges = lessonReadinessBadges(lesson.readinessSummary);
    const editRoute = contentLessonEditRoute(lesson.topicId, lesson.id);
    const openLesson = () => navigate(editRoute);
    const topic = topicsById?.get(lesson.topicId);
    const topicProgress = topic
      ? {
          actual: topic.lessonCount ?? 0,
          target: effectiveTarget(topic, defaultLessonsPerTopic),
        }
      : null;
    const topicPercent = topicProgress
      ? progressPercent(topicProgress.actual, topicProgress.target)
      : 0;

    return (
      <Box
        key={lesson.id}
        onClick={openLesson}
        sx={{
          cursor: 'pointer',
          p: 1.5,
          mb: 1,
          borderRadius: 1.5,
          border: '1px solid',
          borderColor: 'divider',
          transition: 'border-color 150ms ease, background-color 150ms ease',
          '&:hover': {
            borderColor: 'primary.main',
            bgcolor: (theme) => alpha(theme.palette.primary.main, 0.04),
          },
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 1 }}>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography
              variant="body2"
              sx={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
            >
              {lessonDisplayTitle(lesson.title)}
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
              {lesson.topicTitle}
            </Typography>
          </Box>
          <Button
            size="small"
            variant="outlined"
            onClick={(event) => {
              event.stopPropagation();
              openLesson();
            }}
            sx={{ flexShrink: 0, minWidth: 'auto', px: 1.25, py: 0.25, fontSize: '0.75rem' }}
          >
            Продолжить
          </Button>
        </Box>

        {badges.length > 0 && (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 0.75 }}>
            {badges.map((badge) => (
              <Chip
                key={badge.id}
                label={badge.label}
                color={badge.color}
                size="small"
                variant="outlined"
                sx={{ height: 20, fontSize: '0.65rem', fontWeight: 600 }}
              />
            ))}
          </Box>
        )}

        {progress != null && text != null && (
          <Box sx={{ mt: 0.75 }}>
            <Typography variant="caption" color="text.secondary">{text}</Typography>
            <LinearProgress
              variant="determinate"
              value={required === 0 ? 0 : progress.barValue}
              sx={{ height: 4, borderRadius: 2 }}
            />
          </Box>
        )}

        {topicProgress != null && (
          <Box sx={{ mt: 0.75 }} data-testid={`lesson-topic-progress-${lesson.id}`}>
            <Typography variant="caption" color="text.secondary">
              {t('contentDashboard.progress.topicLessons', {
                actual: topicProgress.actual,
                target: topicProgress.target,
              })}
              {' · '}
              {t('contentDashboard.progress.percent', { percent: topicPercent })}
            </Typography>
            <LinearProgress
              variant="determinate"
              value={topicPercent}
              sx={{ height: 4, borderRadius: 2, mt: 0.25 }}
            />
          </Box>
        )}

        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.75 }}>
          Следующий шаг: {nextStep}
        </Typography>
      </Box>
    );
  };

  if (visibleActual.length === 0 && stale.length === 0) {
    return (
      <Box>
        <Typography variant="h6">Продолжить работу</Typography>
        <Typography color="text.secondary">Нет тем, требующих доработки.</Typography>
      </Box>
    );
  }

  return (
    <Box>
      <Typography variant="h6" sx={{ mb: 1 }}>Продолжить работу</Typography>
      {visibleActual.map(renderLesson)}
      {stale.length > 0 && (
        <Box sx={{ mt: 1 }}>
          <Button size="small" onClick={() => setExpanded((v) => !v)}>
            {expanded ? 'Свернуть старые' : `Показать старые (${stale.length})`}
          </Button>
          {expanded && visibleStale.map(renderLesson)}
        </Box>
      )}
    </Box>
  );
};

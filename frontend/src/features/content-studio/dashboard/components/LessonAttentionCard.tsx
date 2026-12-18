import React, { useMemo, useState } from 'react';
import { Box, Button, LinearProgress, Typography } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { contentLessonEditRoute } from '../../../../app/router/routes';
import type { LessonDraftResponse } from '../../lessons/types/LessonDraftResponse';
import {
  hasSystemIssue,
  isStaleDraft,
  lessonDisplayTitle,
  lessonProgressText,
  lessonProgressView,
  needsLessonAttention,
} from '../readiness';

interface LessonAttentionCardProps {
  items: LessonDraftResponse[];
}

const PRIORITY_LIMIT = 5;

export const LessonAttentionCard: React.FC<LessonAttentionCardProps> = ({ items }) => {
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState(false);

  const { priority, stale } = useMemo(() => {
    const attention = items.filter((l) => needsLessonAttention(l));
    const priorityItems = attention
      .filter((l) => hasSystemIssue(l) || !isStaleDraft(l))
      .sort((a, b) => {
        const aIssue = hasSystemIssue(a) ? 0 : 1;
        const bIssue = hasSystemIssue(b) ? 0 : 1;
        if (aIssue !== bIssue) return aIssue - bIssue;
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
    const staleItems = attention.filter((l) => !hasSystemIssue(l) && isStaleDraft(l));
    return { priority: priorityItems, stale: staleItems };
  }, [items]);

  const visiblePriority = priority.slice(0, PRIORITY_LIMIT);
  const visibleStale = expanded ? stale : [];

  const renderLesson = (lesson: LessonDraftResponse) => {
    const progress = lessonProgressView(lesson.readinessSummary);
    const text = lessonProgressText(lesson.readinessSummary);
    const required = lesson.readinessSummary?.required ?? 0;
    return (
      <Box
        key={lesson.id}
        onClick={() => navigate(contentLessonEditRoute(lesson.topicId, lesson.id))}
        sx={{ cursor: 'pointer', p: 1, borderRadius: 1, '&:hover': { bgcolor: 'action.hover' } }}
      >
        <Typography>{lessonDisplayTitle(lesson.title)}</Typography>
        <Typography variant="caption" color="text.secondary">{lesson.topicTitle}</Typography>
        {progress != null && text != null && (
          <Box sx={{ mt: 0.5 }}>
            <Typography variant="caption" color="text.secondary">{text}</Typography>
            <LinearProgress
              variant="determinate"
              value={required === 0 ? 0 : progress.barValue}
              sx={{ height: 4, borderRadius: 2 }}
            />
          </Box>
        )}
      </Box>
    );
  };

  if (visiblePriority.length === 0 && stale.length === 0) {
    return (
      <Box>
        <Typography variant="h6">Требуют внимания</Typography>
        <Typography color="text.secondary">Нет уроков, требующих внимания.</Typography>
      </Box>
    );
  }

  return (
    <Box>
      <Typography variant="h6" sx={{ mb: 1 }}>Требуют внимания</Typography>
      {visiblePriority.map(renderLesson)}
      {stale.length > 0 && (
        <Box sx={{ mt: 1 }}>
          <Button size="small" onClick={() => setExpanded((v) => !v)}>
            {expanded ? 'Свернуть старые' : `Показать старые (${stale.length})`}
          </Button>
          {expanded && visibleStale.map(renderLesson)}
        </Box>
      )}
      <Button size="small" sx={{ mt: 1 }} onClick={() => navigate('/content/lessons')}>
        Все уроки →
      </Button>
    </Box>
  );
};

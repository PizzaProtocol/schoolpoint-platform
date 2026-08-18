import React from 'react';
import { Box, Paper, Typography, Button } from '@mui/material';
import { School as LessonIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { CONTENT_ROUTES, contentLessonEditRoute } from '../../../../app/router/routes';
import { formatDateTime } from '../../../../shared/utils/date-utils';
import type { LessonDraftResponse } from '../../lessons/types/LessonDraftResponse';

interface LessonDraftsCardProps {
  items: LessonDraftResponse[];
}

const UNTITLED_LABEL = 'Без названия';

/**
 * «Черновики уроков»: DRAFT-уроки текущего пользователя,
 * отсортированные по updatedAt DESC backend'ом.
 */
export const LessonDraftsCard: React.FC<LessonDraftsCardProps> = ({ items }) => {
  const navigate = useNavigate();

  if (items.length === 0) {
    return (
      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2, mt: 2 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>Черновики уроков</Typography>
        <Typography variant="body2" color="text.secondary">Нет черновиков</Typography>
      </Paper>
    );
  }

  return (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2, mt: 2 }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5 }}>Черновики уроков</Typography>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
        {items.map((lesson) => (
          <Box
            key={lesson.id}
            sx={{
              display: 'flex', alignItems: 'center', gap: 1.5, p: 1, borderRadius: 1,
              cursor: 'pointer', transition: 'background-color 150ms ease',
              '&:hover': { bgcolor: 'action.hover' },
            }}
            onClick={() => navigate(contentLessonEditRoute(lesson.topicId, lesson.id))}
          >
            <Box sx={{ color: 'warning.main', display: 'flex' }}>
              <LessonIcon fontSize="small" />
            </Box>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {lesson.title ?? UNTITLED_LABEL}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                {lesson.topicTitle}
              </Typography>
            </Box>
            <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0 }}>
              {formatDateTime(lesson.updatedAt)}
            </Typography>
          </Box>
        ))}
      </Box>
      <Button
        size="small"
        variant="text"
        sx={{ mt: 1, fontSize: '0.75rem' }}
        onClick={() => navigate(CONTENT_ROUTES.lessons)}
      >
        Все уроки →
      </Button>
    </Paper>
  );
};

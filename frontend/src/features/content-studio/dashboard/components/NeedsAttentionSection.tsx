import React from 'react';
import { Box, Paper, Typography, alpha } from '@mui/material';
import {
  EditNote as DraftIcon,
  RateReview as ReviewIcon,
  PlaylistRemove as NoExerciseIcon,
  QuizOutlined as NoTestIcon,
  ChevronRight as ArrowIcon,
  AutoAwesome as AiIcon,
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { CONTENT_ROUTES } from '../../../../app/router/routes';

interface AttentionConfig {
  label: string;
  count: number;
  icon: React.ReactNode;
  color: string;
  route: string;
  aiAction?: { label: string; route: string };
}

interface NeedsAttentionSectionProps {
  draftCount: number;
  reviewCount: number;
  noExerciseCount: number;
  noTestCount: number;
}

export const NeedsAttentionSection: React.FC<NeedsAttentionSectionProps> = ({
  draftCount, reviewCount, noExerciseCount, noTestCount,
}) => {
  const navigate = useNavigate();

  const items: AttentionConfig[] = [
    { label: 'Черновики', count: draftCount, icon: <DraftIcon />, color: 'warning.main', route: CONTENT_ROUTES.drafts },
    { label: 'На модерации', count: reviewCount, icon: <ReviewIcon />, color: 'info.main', route: CONTENT_ROUTES.suggestions },
    { label: 'Без упражнений', count: noExerciseCount, icon: <NoExerciseIcon />, color: 'error.main', route: `${CONTENT_ROUTES.lessons}?filter=no_exercises`, aiAction: { label: 'Сгенерировать AI', route: `${CONTENT_ROUTES.lessons}?ai=generate_exercises` } },
    { label: 'Без тестов', count: noTestCount, icon: <NoTestIcon />, color: 'error.light', route: `${CONTENT_ROUTES.lessons}?filter=no_tests`, aiAction: { label: 'Создать тест AI', route: `${CONTENT_ROUTES.lessons}?ai=generate_test` } },
  ];

  return (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 2 }}>Требует внимания</Typography>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
        {items.map((item) => (
          <Box key={item.label}>
            <Box
              sx={{
                display: 'flex', alignItems: 'center', gap: 1.5, p: 1.25, borderRadius: 1,
                cursor: 'pointer', transition: 'background-color 150ms ease',
                '&:hover': { bgcolor: 'action.hover' },
              }}
              onClick={() => navigate(item.route)}
            >
              <Box sx={{ color: item.color, display: 'flex', opacity: 0.8 }}>{item.icon}</Box>
              <Typography variant="body2" sx={{ flex: 1, fontWeight: 500 }}>{item.label}</Typography>
              <Typography variant="body2" sx={{ fontWeight: 700, color: item.color }}>
                {item.count}
              </Typography>
              <ArrowIcon sx={{ fontSize: 16, color: 'text.disabled' }} />
            </Box>
            {item.aiAction && (
              <Box
                sx={{
                  display: 'flex', alignItems: 'center', gap: 0.5, ml: 5, mb: 0.5,
                  px: 1, py: 0.5, borderRadius: 1,
                  cursor: 'pointer',
                  '&:hover': { bgcolor: (theme) => alpha(theme.palette.primary.main, 0.05) },
                }}
                onClick={(e) => { e.stopPropagation(); navigate(item.aiAction!.route); }}
              >
                <AiIcon sx={{ fontSize: 14, color: 'primary.main' }} />
                <Typography variant="caption" sx={{ color: 'primary.main', fontWeight: 600 }}>
                  {item.aiAction.label}
                </Typography>
              </Box>
            )}
          </Box>
        ))}
      </Box>
    </Paper>
  );
};

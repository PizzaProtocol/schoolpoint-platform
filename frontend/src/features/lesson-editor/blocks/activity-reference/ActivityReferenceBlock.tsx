import type { ReactNode } from 'react';
import { Box, Chip, CircularProgress, Typography } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { Quiz as QuizIcon } from '@mui/icons-material';
import type { ActivityReferenceBlock } from '../../model/types';
import type { BlockDefinition } from '../../registry/blockRegistry';
import { createActivityReferenceBlock } from '../../model/adapters';
import { useLessonEditorContext } from '../../components/LessonEditorContext';
import { useActivity } from '../../../content-studio/activities/hooks/useActivities';
import { ACTIVITY_TYPE_LABELS, DIFFICULTY_LABELS } from '../../../content-studio/activities/constants/activityLabels';

/**
 * Shared activity reference card renderer used by both the canvas node and
 * the preview renderer. Fetches live Activity data by activityId.
 */
export function ActivityReferenceCard({ block }: { block: ActivityReferenceBlock }): ReactNode {
  const theme = useTheme();
  const { lessonId } = useLessonEditorContext();
  const { data: activity, isLoading, error } = useActivity(lessonId, block.data.activityId);

  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 2, py: 1.5, minWidth: 240 }}>
        <CircularProgress size={16} />
        <Typography variant="body2" color="text.secondary">Загрузка...</Typography>
      </Box>
    );
  }

  if (error || !activity) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 2, py: 1.5, minWidth: 240, opacity: 0.6 }}>
        <QuizIcon fontSize="small" color="action" />
        <Typography variant="body2" color="text.secondary">Активность не найдена</Typography>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1.5,
        px: 2,
        py: 1.5,
        borderRadius: 1,
        border: '1px solid',
        borderColor: alpha(theme.palette.primary.main, 0.3),
        bgcolor: alpha(theme.palette.primary.main, 0.04),
        minWidth: 240,
        maxWidth: 400,
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 36,
          height: 36,
          borderRadius: 1,
          bgcolor: alpha(theme.palette.primary.main, 0.12),
          color: 'primary.main',
          flexShrink: 0,
        }}
      >
        <QuizIcon fontSize="small" />
      </Box>
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography
          variant="body2"
          sx={{
            fontWeight: 600,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {activity.title || 'Без названия'}
        </Typography>
        <Box sx={{ display: 'flex', gap: 0.5, mt: 0.5, flexWrap: 'wrap' }}>
          <Chip
            label={ACTIVITY_TYPE_LABELS[activity.activityType] ?? activity.activityType}
            size="small"
            sx={{ height: 20, fontSize: '0.7rem' }}
          />
          {activity.difficulty != null && (
            <Chip
              label={DIFFICULTY_LABELS[activity.difficulty] ?? activity.difficulty}
              size="small"
              variant="outlined"
              sx={{ height: 20, fontSize: '0.7rem' }}
            />
          )}
          {activity.basePoints != null && (
            <Chip
              label={`${activity.basePoints} баллов`}
              size="small"
              variant="outlined"
              sx={{ height: 20, fontSize: '0.7rem' }}
            />
          )}
          {activity.questionCount != null && activity.questionCount > 0 && (
            <Chip
              label={`${activity.questionCount} вопросов`}
              size="small"
              variant="outlined"
              sx={{ height: 20, fontSize: '0.7rem' }}
            />
          )}
        </Box>
      </Box>
    </Box>
  );
}

/** ACTIVITY_REFERENCE — embeds an activity card into the lesson canvas. */
export const activityReferenceBlockDefinition: BlockDefinition<ActivityReferenceBlock> = {
  type: 'ACTIVITY_REFERENCE',
  label: 'Активность',
  description: 'Ссылка на активность урока',
  icon: <QuizIcon fontSize="small" />,
  createDefault: () => createActivityReferenceBlock(0),
  render: (block) => <ActivityReferenceCard block={block} />,
  editor: undefined,
};

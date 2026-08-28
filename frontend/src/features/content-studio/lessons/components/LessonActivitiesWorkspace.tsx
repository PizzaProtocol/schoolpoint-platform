import React, { useState } from 'react';
import {
  Box, Typography, Button, IconButton, Chip, Skeleton, Card,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField, MenuItem,
} from '@mui/material';
import { Add as AddIcon, Delete as DeleteIcon, Bolt as BoltIcon, EditNote as EditNoteIcon } from '@mui/icons-material';
import { useNavigate, useParams } from 'react-router-dom';
import { useActivities, useCreateActivity, useDeleteActivity } from '../../activities/hooks/useActivities';
import { useQuestionsByActivity } from '../../questions/hooks/useQuestions';
import { ConfirmDialog } from '../../../../shared/design-system/components/ConfirmDialog';
import type { Activity, ActivityType, ContentDifficulty } from '../../activities/types/Activity';
import {
  ACTIVITY_TYPE_OPTIONS,
  ACTIVITY_TYPE_LABELS,
  DIFFICULTY_OPTIONS,
  DIFFICULTY_LABELS,
} from '../../activities/constants/activityLabels';

function formatPoints(points: number | null): string {
  if (points == null) return '—';
  const abs = Math.abs(points) % 100;
  const lastDigit = abs % 10;
  if (lastDigit === 1 && abs !== 11) return `${points} балл`;
  if (lastDigit >= 2 && lastDigit <= 4 && (abs < 10 || abs >= 20)) return `${points} балла`;
  return `${points} баллов`;
}

interface ActivityRowProps {
  activity: Activity;
  lessonId: number;
  readOnly: boolean;
  isLast: boolean;
  onDelete: (activity: Activity) => void;
  onOpenEditor: (activity: Activity) => void;
}

const ActivityRow: React.FC<ActivityRowProps> = ({
  activity,
  lessonId,
  readOnly,
  isLast,
  onDelete,
  onOpenEditor,
}) => {
  const { data: questions } = useQuestionsByActivity(lessonId, activity.id);
  const questionCount = questions?.length ?? 0;
  const isTask = activity.activityType === 'TASK';

  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 2,
        p: 1.5,
        borderBottom: isLast ? 'none' : '1px solid',
        borderColor: 'divider',
        '&:hover': { bgcolor: 'action.hover' },
        cursor: isTask ? 'pointer' : 'default',
      }}
      onClick={isTask ? () => onOpenEditor(activity) : undefined}
    >
      <Typography variant="body2" color="text.secondary" sx={{ minWidth: 24, fontWeight: 600 }}>
        {activity.sortOrder}
      </Typography>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="body1" sx={{ fontWeight: 500 }}>{activity.title}</Typography>
        {activity.description && (
          <Typography variant="caption" color="text.secondary" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'block' }}>
            {activity.description}
          </Typography>
        )}
        <Box sx={{ display: 'flex', gap: 0.5, mt: 0.5, flexWrap: 'wrap' }}>
          <Chip label={ACTIVITY_TYPE_LABELS[activity.activityType]} size="small" variant="outlined" />
          {activity.difficulty != null && (
            <Chip
              label={DIFFICULTY_LABELS[activity.difficulty]}
              size="small"
              variant="outlined"
              color={activity.difficulty === 'HARD' ? 'error' : activity.difficulty === 'EASY' ? 'success' : 'default'}
            />
          )}
          <Chip label={formatPoints(activity.basePoints)} size="small" variant="outlined" />
          {isTask && (
            <Chip
              label={questionCount > 0 ? `${questionCount} вопрос` : 'Содержимое не создано'}
              size="small"
              variant="outlined"
              color={questionCount > 0 ? 'success' : 'default'}
              sx={questionCount === 0 ? { fontStyle: 'italic', color: 'text.disabled' } : undefined}
            />
          )}
        </Box>
      </Box>
      {isTask && !readOnly && (
        <IconButton
          size="small"
          onClick={(e) => {
            e.stopPropagation();
            onOpenEditor(activity);
          }}
          aria-label="Редактировать содержимое"
          sx={{ flexShrink: 0 }}
        >
          <EditNoteIcon fontSize="small" />
        </IconButton>
      )}
      {!readOnly && (
        <IconButton size="small" color="error" onClick={() => onDelete(activity)}>
          <DeleteIcon fontSize="small" />
        </IconButton>
      )}
    </Box>
  );
};

interface LessonActivitiesWorkspaceProps {
  lessonId: number;
  readOnly?: boolean;
}

export const LessonActivitiesWorkspace: React.FC<LessonActivitiesWorkspaceProps> = ({ lessonId, readOnly = false }) => {
  const navigate = useNavigate();
  const { topicId: topicIdRaw } = useParams<{ topicId: string }>();
  const topicId = topicIdRaw != null ? Number(topicIdRaw) : null;

  const { data: activitiesData, isLoading } = useActivities(lessonId);
  const activities = activitiesData ?? [];
  const createActivity = useCreateActivity(lessonId);
  const deleteActivity = useDeleteActivity(lessonId);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Activity | null>(null);
  const [title, setTitle] = useState('');
  const [activityType, setActivityType] = useState<ActivityType>('TASK');
  const [description, setDescription] = useState('');
  const [difficulty, setDifficulty] = useState<ContentDifficulty>('MEDIUM');
  const [basePoints, setBasePoints] = useState<number>(10);

  const openAdd = () => {
    setTitle('');
    setDescription('');
    setActivityType('TASK');
    setDifficulty('MEDIUM');
    setBasePoints(10);
    setDialogOpen(true);
  };

  const isBasePointsValid = Number.isFinite(basePoints) && basePoints > 0;

  const handleCreate = () => {
    createActivity.mutate(
      {
        lessonId,
        title,
        description: description || null,
        activityType,
        difficulty,
        basePoints,
      },
      {
        onSuccess: () => {
          setDialogOpen(false);
          setTitle('');
          setDescription('');
          setActivityType('TASK');
          setDifficulty('MEDIUM');
          setBasePoints(10);
        },
      },
    );
  };

  const handleOpenTaskEditor = (activity: Activity) => {
    if (topicId != null) {
      navigate(`/content/topics/${topicId}/lessons/${lessonId}/activities/${activity.id}/edit`);
    }
  };

  const count = activities.length;

  return (
    <Card variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
      <Box sx={{ px: 2, py: 1.5, display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap' }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Активности</Typography>
        <Typography
          variant="body2"
          component="span"
          color="text.secondary"
          sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}
        >
          ({count})
        </Typography>
        <Box sx={{ flex: 1 }} />
        {!readOnly && (
          <Button
            size="small"
            variant="contained"
            startIcon={<AddIcon />}
            onClick={openAdd}
            sx={{ flexShrink: 0, minHeight: 28, px: 1.75 }}
          >
            {count > 0 ? 'Добавить упражнение' : 'Создать упражнение'}
          </Button>
        )}
      </Box>

      <Box sx={{ px: 2, pb: 2 }}>
        {isLoading ? (
          <Skeleton variant="rounded" height={56} />
        ) : (
          <Box sx={{ borderRadius: 1, border: '1px solid', borderColor: 'divider', overflow: 'hidden' }}>
            {count === 0 ? (
              <Box sx={{ px: 2, py: 2, display: 'flex', alignItems: 'center', gap: 1.5 }}>
                <BoltIcon sx={{ fontSize: 20, color: 'text.disabled', flexShrink: 0 }} />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.4 }}>
                    Пока нет упражнений
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.4, mt: 0.25 }}>
                    Создайте первое упражнение — оно появится в этом списке.
                  </Typography>
                </Box>
              </Box>
            ) : (
              activities.map((activity, idx) => (
                <ActivityRow
                  key={activity.id}
                  activity={activity}
                  lessonId={lessonId}
                  readOnly={readOnly}
                  isLast={idx === activities.length - 1}
                  onDelete={setDeleteTarget}
                  onOpenEditor={handleOpenTaskEditor}
                />
              ))
            )}
          </Box>
        )}
      </Box>

      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Создать упражнение</DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
            <TextField label="Название" value={title} onChange={(e) => setTitle(e.target.value)} fullWidth required />
            <TextField label="Описание" value={description} onChange={(e) => setDescription(e.target.value)} fullWidth multiline rows={2} />
            <TextField
              label="Тип"
              select
              value={activityType}
              onChange={(e) => setActivityType(e.target.value as ActivityType)}
              fullWidth
            >
              {ACTIVITY_TYPE_OPTIONS.map((option) => (
                <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>
              ))}
            </TextField>
            <TextField
              label="Сложность"
              select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as ContentDifficulty)}
              fullWidth
            >
              {DIFFICULTY_OPTIONS.map((opt) => (
                <MenuItem key={opt.value} value={opt.value}>{opt.label}</MenuItem>
              ))}
            </TextField>
            <TextField
              label="Баллы"
              type="number"
              value={basePoints}
              onChange={(e) => setBasePoints(Number(e.target.value))}
              fullWidth
              inputProps={{ min: 1 }}
              helperText="Количество баллов за выполнение задания"
              error={basePoints !== 0 && !isBasePointsValid}
            />
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setDialogOpen(false)}>Отмена</Button>
          <Button variant="contained" onClick={handleCreate} disabled={!title || !isBasePointsValid}>
            Сохранить
          </Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={deleteTarget != null}
        title="Удаление упражнения"
        message={`Вы уверены, что хотите удалить упражнение "${deleteTarget?.title}"?`}
        confirmLabel="Удалить"
        confirmColor="error"
        isPending={deleteActivity.isPending}
        onConfirm={() => deleteTarget && deleteActivity.mutate(deleteTarget.id, { onSuccess: () => setDeleteTarget(null) })}
        onCancel={() => setDeleteTarget(null)}
      />
    </Card>
  );
};

export default LessonActivitiesWorkspace;

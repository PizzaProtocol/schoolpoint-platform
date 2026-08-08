import { useState } from 'react';
import {
  Box, Typography, Button, IconButton, Chip, Skeleton, Card,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField, MenuItem,
} from '@mui/material';
import { Add as AddIcon, Delete as DeleteIcon, Bolt as BoltIcon } from '@mui/icons-material';
import { useActivities, useCreateActivity, useDeleteActivity } from '../../activities/hooks/useActivities';
import { ConfirmDialog } from '../../../../shared/design-system/components/ConfirmDialog';
import type { Activity, ActivityType } from '../../activities/types/Activity';

const ACTIVITY_TYPES: ActivityType[] = ['QUIZ', 'MEDIA', 'TASK', 'ASSIGNMENT', 'VIDEO', 'DOCUMENT', 'FLASHCARDS', 'GAME', 'SIMULATION'];

interface LessonActivitiesWorkspaceProps {
  lessonId: number;
  readOnly?: boolean;
}

/**
 * Рабочая область урока — «Активности». Список упражнений урока с созданием
 * и удалением. Полностью автономный визард: топик-страница несёт навигацию,
 * этот блок отвечает только за содержимое урока (Workspace).
 */
export const LessonActivitiesWorkspace: React.FC<LessonActivitiesWorkspaceProps> = ({ lessonId, readOnly = false }) => {
  const { data: activities, isLoading } = useActivities(lessonId);
  const createActivity = useCreateActivity(lessonId);
  const deleteActivity = useDeleteActivity(lessonId);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Activity | null>(null);
  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const [activityType, setActivityType] = useState<ActivityType>('TASK');
  const [sortOrder, setSortOrder] = useState(1);
  const [description, setDescription] = useState('');

  const openAdd = () => {
    setTitle('');
    setCode('');
    setDescription('');
    setActivityType('TASK');
    setSortOrder(1);
    setDialogOpen(true);
  };

  const handleCreate = () => {
    createActivity.mutate(
      {
        lessonId,
        code,
        title,
        description: description || null,
        activityType,
        sortOrder,
      },
      {
        onSuccess: () => {
          setDialogOpen(false);
          setTitle('');
          setCode('');
          setDescription('');
          setActivityType('TASK');
          setSortOrder(1);
        },
      },
    );
  };

  const count = activities?.length ?? 0;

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
                <Box
                  key={activity.id}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 2,
                    p: 1.5,
                    borderBottom: idx < activities.length - 1 ? '1px solid' : 'none',
                    borderColor: 'divider',
                    '&:hover': { bgcolor: 'action.hover' },
                  }}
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
                  </Box>
                  <Chip label={activity.activityType} size="small" variant="outlined" />
                  {!readOnly && (
                    <IconButton size="small" color="error" onClick={() => setDeleteTarget(activity)}>
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  )}
                </Box>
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
            <TextField label="Код" value={code} onChange={(e) => setCode(e.target.value)} fullWidth required helperText="Уникальный код упражнения" />
            <TextField label="Описание" value={description} onChange={(e) => setDescription(e.target.value)} fullWidth multiline rows={2} />
            <TextField
              label="Тип"
              select
              value={activityType}
              onChange={(e) => setActivityType(e.target.value as ActivityType)}
              fullWidth
            >
              {ACTIVITY_TYPES.map((type) => (
                <MenuItem key={type} value={type}>{type}</MenuItem>
              ))}
            </TextField>
            <TextField label="Порядок сортировки" type="number" value={sortOrder} onChange={(e) => setSortOrder(Number(e.target.value))} fullWidth />
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setDialogOpen(false)}>Отмена</Button>
          <Button variant="contained" onClick={handleCreate} disabled={!title || !code}>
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
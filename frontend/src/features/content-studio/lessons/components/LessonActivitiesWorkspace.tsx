import React, { useState, useEffect, useCallback } from 'react';
import {
  Box, Typography, Button, IconButton, Chip, Skeleton, Card,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField, MenuItem,
  ToggleButton, ToggleButtonGroup, InputAdornment, List, ListItemButton,
  ListItemText, Divider, Alert,
} from '@mui/material';
import { Add as AddIcon, Delete as DeleteIcon, Bolt as BoltIcon, EditNote as EditNoteIcon, Search as SearchIcon, LibraryBooks as LibraryIcon } from '@mui/icons-material';
import { useNavigate, useParams } from 'react-router-dom';
import { useActivities, useCreateActivity, useDeleteActivity } from '../../activities/hooks/useActivities';
import { useExercises, useCreateExercise } from '../../exercises/hooks/useExercises';
import { mapExerciseToActivityPayload } from '../../activities/utils/activityPayloadHelper';
import { ConfirmDialog } from '../../../../shared/design-system/components/ConfirmDialog';
import { contentExerciseEditRoute } from '../../../../app/router/routes';
import { usePermissions, PermissionCode } from '@/shared/rbac';
import type { Activity } from '../../activities/types/Activity';
import type { Exercise, ExerciseType } from '../../exercises/types/Exercise';
import {
  ACTIVITY_TYPE_LABELS,
  DIFFICULTY_LABELS,
} from '../../activities/constants/activityLabels';
import {
  EXERCISE_TYPE_LABELS,
  EXERCISE_TYPE_OPTIONS,
} from '../../exercises/types/Exercise';

type DialogTab = 'library' | 'create';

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
  readOnly: boolean;
  isLast: boolean;
  onDelete: (activity: Activity) => void;
  onOpenEditor: (activity: Activity) => void;
}

const ActivityRow: React.FC<ActivityRowProps> = ({
  activity,
  readOnly,
  isLast,
  onDelete,
  onOpenEditor,
}) => {
  const questionCount = activity.questionCount;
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
        <IconButton
          size="small"
          color="error"
          onClick={(e) => {
            e.stopPropagation();
            onDelete(activity);
          }}
        >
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
  const parsedTopicId = topicIdRaw ? Number(topicIdRaw) : NaN;
  const topicId = Number.isInteger(parsedTopicId) && parsedTopicId > 0 ? parsedTopicId : null;

  const { hasPermission } = usePermissions();
  const canEdit = !readOnly && hasPermission(PermissionCode.LESSON_EDIT);

  const { data: activitiesData, isLoading } = useActivities(lessonId);
  const activities = activitiesData ?? [];
  const createActivity = useCreateActivity();
  const deleteActivity = useDeleteActivity(lessonId);
  const createExercise = useCreateExercise();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Activity | null>(null);
  const [activeTab, setActiveTab] = useState<DialogTab>('library');

  // Library tab state
  const [librarySearch, setLibrarySearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedExercise, setSelectedExercise] = useState<Exercise | null>(null);

  // Create exercise tab state
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newExerciseType, setNewExerciseType] = useState<ExerciseType>('TASK');
  const [newBasePoints, setNewBasePoints] = useState<number>(10);

  // Debounce library search
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(librarySearch), 350);
    return () => clearTimeout(timer);
  }, [librarySearch]);

  const { data: libraryExercises, isLoading: libraryLoading } = useExercises(
    { search: debouncedSearch || undefined, status: 'PUBLISHED' },
    0,
    20,
    dialogOpen && activeTab === 'library',
  );

  const openAdd = () => {
    setActiveTab('library');
    setLibrarySearch('');
    setSelectedExercise(null);
    setNewTitle('');
    setNewDescription('');
    setNewExerciseType('TASK');
    setNewBasePoints(10);
    setDialogOpen(true);
  };

  const resetDialog = useCallback(() => {
    setDialogOpen(false);
    setDialogError(null);
    setActiveTab('library');
    setLibrarySearch('');
    setSelectedExercise(null);
    setNewTitle('');
    setNewDescription('');
    setNewExerciseType('TASK');
    setNewBasePoints(10);
  }, []);

  const handleAddFromLibrary = useCallback(async () => {
    if (!selectedExercise) return;
    setDialogError(null);
    try {
      await createActivity.mutateAsync({
        lessonId,
        data: mapExerciseToActivityPayload(selectedExercise),
      });
      resetDialog();
    } catch (error: any) {
      setDialogError(error?.response?.data?.message || 'Не удалось добавить упражнение в урок');
    }
  }, [selectedExercise, lessonId, createActivity, resetDialog]);

  const handleCreateAndGoToQuestions = useCallback(async () => {
    if (!newTitle.trim()) return;
    setDialogError(null);
    try {
      const exercise = await createExercise.mutateAsync({
        title: newTitle.trim(),
        description: newDescription || null,
        exerciseType: newExerciseType,
        basePoints: newBasePoints,
      });
      try {
        await createActivity.mutateAsync({
          lessonId,
          data: mapExerciseToActivityPayload(exercise),
        });
        resetDialog();
        navigate(contentExerciseEditRoute(exercise.id));
      } catch {
        setDialogError(
          'Упражнение создано в библиотеке, но не удалось добавить его в урок. Попробуйте выбрать его из вкладки «Библиотека».',
        );
      }
    } catch (error: any) {
      setDialogError(error?.response?.data?.message || 'Ошибка при создании упражнения');
    }
  }, [newTitle, newDescription, newExerciseType, newBasePoints, lessonId, createExercise, createActivity, resetDialog, navigate]);

  const handleOpenTaskEditor = (activity: Activity) => {
    if (topicId != null) {
      navigate(`/content/topics/${topicId}/lessons/${lessonId}/activities/${activity.id}/edit`);
    }
  };

  const count = activities.length;
  const isLibraryEmpty = !libraryLoading && (libraryExercises?.content?.length ?? 0) === 0;
  const isCreatePending = createExercise.isPending || createActivity.isPending;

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
        {canEdit && (
          <Button
            size="small"
            variant="contained"
            startIcon={<AddIcon />}
            onClick={openAdd}
            sx={{ flexShrink: 0, minHeight: 28, px: 1.75 }}
          >
            {count > 0 ? 'Добавить активность' : 'Создать активность'}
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
                    Пока нет активностей
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.4, mt: 0.25 }}>
                    Создайте первую активность — она появится в этом списке.
                  </Typography>
                </Box>
              </Box>
            ) : (
              activities.map((activity, idx) => (
                <ActivityRow
                  key={activity.id}
                  activity={activity}
                  readOnly={!canEdit}
                  isLast={idx === activities.length - 1}
                  onDelete={setDeleteTarget}
                  onOpenEditor={handleOpenTaskEditor}
                />
              ))
            )}
          </Box>
        )}
      </Box>

      <Dialog open={dialogOpen} onClose={resetDialog} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>Добавить активность</DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
            <ToggleButtonGroup
              value={activeTab}
              exclusive
              onChange={(_, value) => {
                if (value !== null) setActiveTab(value);
              }}
              fullWidth
              size="small"
            >
              <ToggleButton value="library">Из библиотеки</ToggleButton>
              <ToggleButton value="create">Создать новое упражнение</ToggleButton>
            </ToggleButtonGroup>

            {dialogError && <Alert severity="error" sx={{ mb: 1 }}>{dialogError}</Alert>}

            {activeTab === 'library' ? (
              <>
                <TextField
                  placeholder="Поиск упражнений..."
                  value={librarySearch}
                  onChange={(e) => setLibrarySearch(e.target.value)}
                  fullWidth
                  size="small"
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon fontSize="small" />
                      </InputAdornment>
                    ),
                  }}
                />
                {libraryLoading ? (
                  <Skeleton variant="rounded" height={200} />
                ) : isLibraryEmpty ? (
                  <Box sx={{ py: 4, px: 2, textAlign: 'center' }}>
                    <LibraryIcon sx={{ fontSize: 40, color: 'text.disabled', mb: 1 }} />
                    <Typography variant="body1" sx={{ fontWeight: 600, mb: 0.5 }}>
                      Нет доступных упражнений
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      В урок можно добавить только опубликованные упражнения из библиотеки.
                    </Typography>
                    <Button
                      variant="outlined"
                      size="small"
                      startIcon={<LibraryIcon />}
                      onClick={() => { resetDialog(); navigate('/content/exercises'); }}
                    >
                      Перейти в библиотеку упражнений
                    </Button>
                  </Box>
                ) : (
                  <Box sx={{ maxHeight: 280, overflow: 'auto', border: '1px solid', borderColor: 'divider', borderRadius: 1 }}>
                    <List dense disablePadding>
                      {libraryExercises?.content?.map((exercise, idx) => (
                        <React.Fragment key={exercise.id}>
                          <ListItemButton
                            selected={selectedExercise?.id === exercise.id}
                            onClick={() => setSelectedExercise(exercise)}
                          >
                            <ListItemText
                              primary={
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                  <Typography variant="body2" sx={{ fontWeight: 500 }}>{exercise.title}</Typography>
                                  <Chip label={exercise.code} size="small" variant="outlined" sx={{ height: 20, fontSize: '0.7rem' }} />
                                </Box>
                              }
                              secondary={
                                <Box sx={{ display: 'flex', gap: 0.5, mt: 0.5, flexWrap: 'wrap' }}>
                                  <Chip label={EXERCISE_TYPE_LABELS[exercise.exerciseType]} size="small" variant="outlined" sx={{ height: 20 }} />
                                  <Chip label={`Вопросов: ${exercise.questionsCount ?? 0}`} size="small" variant="outlined" sx={{ height: 20 }} />
                                  {exercise.estimatedTimeMinutes != null && exercise.estimatedTimeMinutes > 0 && (
                                    <Chip label={`~${exercise.estimatedTimeMinutes} мин`} size="small" variant="outlined" sx={{ height: 20 }} />
                                  )}
                                </Box>
                              }
                            />
                          </ListItemButton>
                          {idx < (libraryExercises?.content?.length ?? 0) - 1 && <Divider />}
                        </React.Fragment>
                      ))}
                    </List>
                  </Box>
                )}
                {selectedExercise && (
                  <Box sx={{ p: 1.5, bgcolor: 'action.hover', borderRadius: 1 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{selectedExercise.title}</Typography>
                    {selectedExercise.description && (
                      <Typography variant="caption" color="text.secondary">{selectedExercise.description}</Typography>
                    )}
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                      Активность будет создана на основе этого упражнения.
                    </Typography>
                  </Box>
                )}
              </>
            ) : (
              <>
                <Alert severity="info" sx={{ '& .MuiAlert-message': { py: 0 } }}>
                  Будет создано новое упражнение в библиотеке контента, которое затем будет привязано к этому уроку.
                </Alert>
                <TextField
                  label="Название"
                  placeholder="Введите название упражнения"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  fullWidth
                  required
                />
                <TextField
                  label="Описание"
                  placeholder="Краткое описание (опционально)"
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  fullWidth
                  multiline
                  rows={2}
                />
                <TextField
                  label="Тип"
                  select
                  value={newExerciseType}
                  onChange={(e) => setNewExerciseType(e.target.value as ExerciseType)}
                  fullWidth
                >
                  {EXERCISE_TYPE_OPTIONS.map((opt) => (
                    <MenuItem key={opt.value} value={opt.value}>{opt.label}</MenuItem>
                  ))}
                </TextField>
                <TextField
                  label="Базовые баллы"
                  type="number"
                  value={newBasePoints}
                  onChange={(e) => setNewBasePoints(Math.max(1, Number(e.target.value)))}
                  fullWidth
                  inputProps={{ min: 1 }}
                />
              </>
            )}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={resetDialog} disabled={isCreatePending}>Отмена</Button>
          {activeTab === 'library' ? (
            <Button
              variant="contained"
              onClick={handleAddFromLibrary}
              disabled={!selectedExercise || createActivity.isPending}
            >
              {createActivity.isPending ? 'Добавление...' : 'Добавить в урок'}
            </Button>
          ) : (
            <Button
              variant="contained"
              onClick={handleCreateAndGoToQuestions}
              disabled={!newTitle.trim() || isCreatePending}
            >
              {isCreatePending ? 'Создание...' : 'Создать и перейти к вопросам'}
            </Button>
          )}
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={deleteTarget != null}
        title="Удаление активности"
        message={`Вы уверены, что хотите удалить активность "${deleteTarget?.title}"?`}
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

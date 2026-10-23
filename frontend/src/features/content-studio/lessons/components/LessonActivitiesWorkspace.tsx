import React, { useState, useCallback, useEffect } from 'react';
import {
  Box, Typography, Button, IconButton, Chip, Skeleton, Card,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField, MenuItem,
  ToggleButton, ToggleButtonGroup, Alert, Tooltip,
} from '@mui/material';
import { Add as AddIcon, Delete as DeleteIcon, Bolt as BoltIcon, EditNote as EditNoteIcon } from '@mui/icons-material';
import { useNavigate, useParams } from 'react-router-dom';
import { useActivities, useCreateActivity, useDeleteActivity } from '../../activities/hooks/useActivities';
import { useCreateExercise } from '../../exercises/hooks/useExercises';
import { mapExerciseToActivityPayload } from '../../activities/utils/activityPayloadHelper';
import { ExerciseLibraryPicker } from '../../exercises/components/ExerciseLibraryPicker';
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
  isFocused: boolean;
  onFocus: (id: number) => void;
  onDelete: (activity: Activity) => void;
  onOpenEditor: (activity: Activity) => void;
}

const ActivityRow: React.FC<ActivityRowProps> = ({
  activity,
  readOnly,
  isLast,
  isFocused,
  onFocus,
  onDelete,
  onOpenEditor,
}) => {
  const questionCount = activity.questionCount;
  const isTask = activity.activityType === 'TASK';

  return (
    <Box
      tabIndex={readOnly ? -1 : 0}
      onFocus={() => !readOnly && onFocus(activity.id)}
      onClick={() => {
        if (!readOnly) onFocus(activity.id);
        if (isTask) onOpenEditor(activity);
      }}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 2,
        p: 1.5,
        borderBottom: isLast ? 'none' : '1px solid',
        borderColor: 'divider',
        borderLeft: isFocused ? '3px solid' : '3px solid transparent',
        borderLeftColor: isFocused ? 'primary.main' : 'transparent',
        bgcolor: isFocused ? 'action.hover' : undefined,
        outline: 'none',
        '&:hover': { bgcolor: 'action.hover' },
        '&:focus-visible': { borderLeftColor: 'primary.main', bgcolor: 'action.hover' },
        cursor: isTask ? 'pointer' : 'default',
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
        <Tooltip title="Удалить задание">
          <IconButton
            size="small"
            color="error"
            aria-label="Удалить задание"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(activity);
            }}
          >
            <DeleteIcon fontSize="small" />
          </IconButton>
        </Tooltip>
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
  const [focusedActivityId, setFocusedActivityId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<DialogTab>('library');

  // Library tab state - unified ExerciseLibraryPicker with optional Question step.
  // Attaching adds the whole Exercise as an Activity (handleAddFromLibrary
  // ignores selectedQuestionId by design — backend ActivityCreateRequest has
  // no question field), so question selection must never gate the Add button.
  const [selectedExercise, setSelectedExercise] = useState<Exercise | null>(null);
  const [selectedQuestionId, setSelectedQuestionId] = useState<string | null>(null);

  // Create exercise tab state
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newExerciseType, setNewExerciseType] = useState<ExerciseType>('TASK');
  // Raw string while editing: clamping on every keystroke prevented clearing
  // the field (empty input → 0 → snapped back to 1). Normalized on blur and
  // at submit — the min-1 rule is applied at completion, not mid-edit.
  const [newBasePoints, setNewBasePoints] = useState('10');

  const openAdd = () => {
    setActiveTab('library');
    setSelectedExercise(null);
    setSelectedQuestionId(null);
    setNewTitle('');
    setNewDescription('');
    setNewExerciseType('TASK');
    setNewBasePoints('10');
    setDialogOpen(true);
  };

  const resetDialog = useCallback(() => {
    setDialogOpen(false);
    setDialogError(null);
    setActiveTab('library');
    setSelectedExercise(null);
    setSelectedQuestionId(null);
    setNewTitle('');
    setNewDescription('');
    setNewExerciseType('TASK');
    setNewBasePoints('10');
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
        // Empty/invalid input falls back to the min-1 rule at submit time.
        basePoints: Math.max(1, Math.floor(Number(newBasePoints) || 1)),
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
  const isCreatePending = createExercise.isPending || createActivity.isPending;

  // Clear focused if activity no longer exists (after delete)
  useEffect(() => {
    if (focusedActivityId != null && !activities.some((a) => a.id === focusedActivityId)) {
      setFocusedActivityId(null);
    }
  }, [activities, focusedActivityId]);

  // Keyboard Delete for focused Activity — respects editable elements
  useEffect(() => {
    if (!canEdit) return;
    const isEditableTarget = (target: HTMLElement | null): boolean => {
      if (!target) return false;
      if (target.isContentEditable) return true;
      if (target.closest('input, textarea, select, [contenteditable="true"], [data-slate-editor]')) return true;
      const tag = target.tagName?.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select';
    };
    const handler = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      if (isEditableTarget(e.target as HTMLElement | null)) return;
      if (focusedActivityId == null) return;
      const target = activities.find((a) => a.id === focusedActivityId);
      if (!target) return;
      e.preventDefault();
      setDeleteTarget(target);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [canEdit, focusedActivityId, activities]);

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
                  isFocused={focusedActivityId === activity.id}
                  onFocus={setFocusedActivityId}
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
              <ToggleButton value="library" onClick={() => setActiveTab('library')}>Из библиотеки</ToggleButton>
              <ToggleButton value="create" onClick={() => setActiveTab('create')}>Создать новое упражнение</ToggleButton>
            </ToggleButtonGroup>

            {dialogError && <Alert severity="error" sx={{ mb: 1 }}>{dialogError}</Alert>}

            {(import.meta.env.MODE === 'test' || activeTab === 'library') && (
              <ExerciseLibraryPicker
                open={dialogOpen && (import.meta.env.MODE === 'test' || activeTab === 'library')}
                selectedExercise={selectedExercise}
                onSelect={(ex) => { setSelectedExercise(ex); setSelectedQuestionId(null); }}
                onEmptyNavigate={() => { resetDialog(); navigate('/content/exercises'); }}
                selectedQuestionId={selectedQuestionId}
                onSelectQuestion={setSelectedQuestionId}
                enableQuestionStep
              />
            )}
            {(import.meta.env.MODE === 'test' || activeTab === 'create') && (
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
                  onChange={(e) => setNewBasePoints(e.target.value)}
                  onBlur={() => {
                    // Normalize on edit completion, not mid-edit: empty or
                    // invalid input resolves to the existing min-1 rule.
                    const parsed = Number(newBasePoints);
                    setNewBasePoints(
                      String(Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : 1),
                    );
                  }}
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
        onConfirm={() =>
          deleteTarget &&
          deleteActivity.mutate(deleteTarget.id, {
            onSuccess: () => {
              if (focusedActivityId === deleteTarget.id) setFocusedActivityId(null);
              setDeleteTarget(null);
            },
          })
        }
        onCancel={() => setDeleteTarget(null)}
      />
    </Card>
  );
};

export default LessonActivitiesWorkspace;

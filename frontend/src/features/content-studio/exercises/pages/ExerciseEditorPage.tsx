import { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Box, Typography, TextField, Button, MenuItem, Skeleton,
  Alert, Chip, IconButton, Tooltip, Card,
} from '@mui/material';
import {
  ArrowBack as ArrowBackIcon,
  Save as SaveIcon,
  Publish as PublishIcon,
  Unpublished as UnpublishIcon,
  Archive as ArchiveIcon,
  Restore as RestoreIcon,
  Link as LinkIcon,
  Delete as DeleteIcon,
  Add as AddIcon,
  Quiz as QuizIcon,
} from '@mui/icons-material';
import {
  useExercise,
  useCreateExercise,
  useUpdateExercise,
  usePublishExercise,
  useUnpublishExercise,
  useArchiveExercise,
  useRestoreExercise,
  useDeleteExercise,
} from '../hooks/useExercises';
import { useQuestionsByExercise, useDeleteQuestion } from '../../questions/hooks/useQuestions';
import { AttachExerciseToLessonDialog } from '../components/AttachExerciseToLessonDialog';
import { QuestionComposer } from '../components/QuestionComposer';
import { ConfirmDialog } from '../../../../shared/design-system/components/ConfirmDialog';
import { CONTENT_ROUTES, contentExerciseEditRoute } from '../../../../app/router/routes';
import { QUESTION_TYPE_LABELS } from '../../activities/constants/activityLabels';
import type { ExerciseType } from '../types/Exercise';
import {
  EXERCISE_TYPE_LABELS,
  EXERCISE_STATUS_LABELS,
  QUESTION_DIFFICULTY_LABELS,
  formatDifficultyLevel,
} from '../types/Exercise';

function parseIntParam(value: string | undefined): number | null {
  if (value == null || value === 'new') return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export const ExerciseEditorPage: React.FC = () => {
  const { exerciseId: exerciseIdRaw } = useParams<{ exerciseId: string }>();
  const exerciseId = parseIntParam(exerciseIdRaw);
  const navigate = useNavigate();
  const isCreateMode = exerciseId == null;

  const { data: exercise, isLoading, error } = useExercise(exerciseId);
  const createExercise = useCreateExercise();
  const updateExercise = useUpdateExercise();
  const publishExercise = usePublishExercise();
  const unpublishExercise = useUnpublishExercise();
  const archiveExercise = useArchiveExercise();
  const restoreExercise = useRestoreExercise();
  const deleteExercise = useDeleteExercise();

  const { data: questions } = useQuestionsByExercise(exerciseId);
  const deleteQuestion = useDeleteQuestion(exerciseId);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [exerciseType, setExerciseType] = useState<ExerciseType>('TASK');
  const [estimatedTimeMinutes, setEstimatedTimeMinutes] = useState<number | ''>('');
  const [showAttachDialog, setShowAttachDialog] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const [questionDialogOpen, setQuestionDialogOpen] = useState(false);
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [deletingQuestion, setDeletingQuestion] = useState<{ id: string; title: string } | null>(null);

  useEffect(() => {
    if (exercise) {
      setTitle(exercise.title);
      setDescription(exercise.description ?? '');
      setExerciseType(exercise.exerciseType);
      setEstimatedTimeMinutes(exercise.estimatedTimeMinutes ?? '');
    }
  }, [exercise]);

  const isDirty = useMemo(() => {
    if (isCreateMode) {
      return Boolean(
        title.trim() ||
        description.trim() ||
        exerciseType !== 'TASK' ||
        estimatedTimeMinutes !== ''
      );
    }
    if (!exercise) return false;
    return (
      title !== exercise.title ||
      description !== (exercise.description ?? '') ||
      exerciseType !== exercise.exerciseType ||
      (estimatedTimeMinutes === '' ? null : estimatedTimeMinutes) !== (exercise.estimatedTimeMinutes ?? null)
    );
  }, [isCreateMode, exercise, title, description, exerciseType, estimatedTimeMinutes]);

  const handleCreate = useCallback(() => {
    if (!title.trim()) return;
    createExercise.mutate(
      {
        title: title.trim(),
        description: description || null,
        exerciseType,
        estimatedTimeMinutes: estimatedTimeMinutes === '' ? null : estimatedTimeMinutes,
      },
      {
        onSuccess: (created) => {
          navigate(contentExerciseEditRoute(created.id), { replace: true });
        },
      },
    );
  }, [title, description, exerciseType, estimatedTimeMinutes, createExercise, navigate]);

  const handleSave = useCallback(() => {
    if (!exercise) return;
    updateExercise.mutate(
      {
        id: exercise.id,
        data: {
          title: title.trim(),
          description: description || null,
          exerciseType,
          estimatedTimeMinutes: estimatedTimeMinutes === '' ? null : estimatedTimeMinutes,
          expectedVersion: exercise.version,
        },
      },
    );
  }, [exercise, title, description, exerciseType, estimatedTimeMinutes, updateExercise]);

  const handlePublish = useCallback(() => {
    if (!exercise) return;
    publishExercise.mutate(exercise.id);
  }, [exercise, publishExercise]);

  const handleUnpublish = useCallback(() => {
    if (!exercise) return;
    unpublishExercise.mutate(exercise.id);
  }, [exercise, unpublishExercise]);

  const handleArchive = useCallback(() => {
    if (!exercise) return;
    archiveExercise.mutate(exercise.id);
  }, [exercise, archiveExercise]);

  const handleRestore = useCallback(() => {
    if (!exercise) return;
    restoreExercise.mutate(exercise.id);
  }, [exercise, restoreExercise]);

  const handleDelete = useCallback(() => {
    if (!exercise) return;
    deleteExercise.mutate(exercise.id, {
      onSuccess: () => {
        setShowDeleteConfirm(false);
        navigate(CONTENT_ROUTES.exercises);
      },
    });
  }, [exercise, deleteExercise, navigate]);

  const handleOpenCreateQuestion = useCallback(() => {
    setEditingQuestionId(null);
    setQuestionDialogOpen(true);
  }, []);

  const handleOpenEditQuestion = useCallback((questionId: string) => {
    setEditingQuestionId(questionId);
    setQuestionDialogOpen(true);
  }, []);

  const handleDeleteQuestion = useCallback(() => {
    if (!deletingQuestion) return;
    deleteQuestion.mutate(deletingQuestion.id, {
      onSuccess: () => setDeletingQuestion(null),
    });
  }, [deletingQuestion, deleteQuestion]);

  if (!isCreateMode && isLoading) {
    return (
      <Box sx={{ p: 3 }}>
        <Skeleton variant="rounded" height={48} sx={{ mb: 2 }} />
        <Skeleton variant="rounded" height={400} />
      </Box>
    );
  }

  if (!isCreateMode && error) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error">Ошибка загрузки упражнения. Попробуйте обновить страницу.</Alert>
      </Box>
    );
  }

  if (!isCreateMode && !exercise) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error">Упражнение не найдено</Alert>
      </Box>
    );
  }

  const isPending = isCreateMode ? createExercise.isPending : updateExercise.isPending;
  const headerTitle = isCreateMode
    ? (title || 'Новое упражнение')
    : (title || 'Редактирование упражнения');
  const headerSubtitle = isCreateMode
    ? EXERCISE_TYPE_LABELS[exerciseType]
    : `${EXERCISE_TYPE_LABELS[exerciseType]} · ${EXERCISE_STATUS_LABELS[exercise!.status]}`;

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: 'calc(100dvh - 56px)', minHeight: 0 }}>
      {/* Header */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          px: 2,
          py: 1,
          borderBottom: '1px solid',
          borderColor: 'divider',
          minHeight: 56,
        }}
      >
        <IconButton aria-label="Назад к списку" onClick={() => navigate(CONTENT_ROUTES.exercises)} size="small">
          <ArrowBackIcon fontSize="small" />
        </IconButton>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 600, fontSize: '1rem' }}>
            {headerTitle}
          </Typography>
          <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block', lineHeight: 1.3 }}>
            {headerSubtitle}
          </Typography>
        </Box>

        {!isCreateMode && exercise && (
          <>
            {exercise.status === 'DRAFT' && (
              <Tooltip title="Опубликовать">
                <IconButton size="small" onClick={handlePublish} color="primary" disabled={publishExercise.isPending}>
                  <PublishIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
            {exercise.status === 'PUBLISHED' && (
              <Tooltip title="Снять с публикации">
                <IconButton size="small" onClick={handleUnpublish} disabled={unpublishExercise.isPending}>
                  <UnpublishIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
            {exercise.status !== 'ARCHIVED' && (
              <Tooltip title="Архивировать">
                <IconButton size="small" onClick={handleArchive} disabled={archiveExercise.isPending}>
                  <ArchiveIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
            {exercise.status === 'ARCHIVED' && (
              <Tooltip title="Восстановить">
                <IconButton size="small" onClick={handleRestore} disabled={restoreExercise.isPending}>
                  <RestoreIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}

            <Tooltip title="Использовать в уроке">
              <IconButton size="small" onClick={() => setShowAttachDialog(true)}>
                <LinkIcon fontSize="small" />
              </IconButton>
            </Tooltip>

            {exercise.usageCount === 0 && (
              <Tooltip title="Удалить">
                <IconButton size="small" color="error" onClick={() => setShowDeleteConfirm(true)}>
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
          </>
        )}

        <Button
          variant="contained"
          startIcon={<SaveIcon />}
          onClick={isCreateMode ? handleCreate : handleSave}
          disabled={!isCreateMode && (!isDirty || isPending)}
          loading={isPending}
          size="small"
        >
          {isCreateMode ? 'Создать и добавить вопросы' : 'Сохранить'}
        </Button>
      </Box>

      {/* Content */}
      <Box sx={{ flex: 1, overflow: 'auto', p: 3 }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, maxWidth: 800 }}>
          {/* Section 1: Основная информация */}
          <Card variant="outlined" sx={{ borderRadius: 2 }}>
            <Box sx={{ px: 2, py: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>Основная информация</Typography>
            </Box>
            <Box sx={{ p: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
              {!isCreateMode && exercise && exercise.usageCount > 0 && (
                <Alert severity="warning">
                  Это упражнение используется в {exercise.usageCount} уроках. Внесённые изменения отразятся во всех связанных уроках.
                </Alert>
              )}

              <TextField
                label="Название"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                fullWidth
                required
              />
              <TextField
                label="Описание"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                fullWidth
                multiline
                rows={3}
              />
              <Box sx={{ display: 'flex', gap: 2 }}>
                <TextField
                  label="Тип"
                  select
                  value={exerciseType}
                  onChange={(e) => setExerciseType(e.target.value as ExerciseType)}
                  fullWidth
                >
                  {Object.entries(EXERCISE_TYPE_LABELS).map(([value, label]) => (
                    <MenuItem key={value} value={value}>{label}</MenuItem>
                  ))}
                </TextField>
                <TextField
                  label="Ориентировочное время (мин)"
                  type="number"
                  value={estimatedTimeMinutes}
                  onChange={(e) => setEstimatedTimeMinutes(e.target.value === '' ? '' : Number(e.target.value))}
                  fullWidth
                  inputProps={{ min: 1 }}
                />
              </Box>

              {!isCreateMode && exercise && (
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                  <Chip label={`Код: ${exercise.code}`} size="small" variant="outlined" />
                  <Chip label={`Вопросов: ${questions?.length ?? 0}`} size="small" variant="outlined" />
                  <Chip label={`Баллы: ${exercise.totalPoints}`} size="small" variant="outlined" />
                  <Chip
                    label={`Средняя сложность: ${formatDifficultyLevel(exercise.averageDifficultyLevel)}`}
                    size="small"
                    variant="outlined"
                  />
                  <Chip label={`Использований: ${exercise.usageCount}`} size="small" variant="outlined" />
                  <Chip label={`Версия: ${exercise.version}`} size="small" variant="outlined" />
                </Box>
              )}
            </Box>
          </Card>

          {/* Section 2: Вопросы — edit mode only */}
          {!isCreateMode && exercise && (
            <Card variant="outlined" sx={{ borderRadius: 2 }}>
              <Box sx={{ px: 2, py: 1.5, display: 'flex', alignItems: 'center', gap: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>Вопросы</Typography>
                <Chip label={questions?.length ?? 0} size="small" variant="outlined" sx={{ height: 22 }} />
                <Box sx={{ flex: 1 }} />
                <Button
                  size="small"
                  variant="contained"
                  startIcon={<AddIcon />}
                  onClick={handleOpenCreateQuestion}
                  sx={{ flexShrink: 0, minHeight: 28, px: 1.75 }}
                >
                  Добавить вопрос
                </Button>
              </Box>
              <Box sx={{ p: 2 }}>
                {!questions || questions.length === 0 ? (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 2 }}>
                    <QuizIcon sx={{ fontSize: 24, color: 'text.disabled', flexShrink: 0 }} />
                    <Box sx={{ flex: 1 }}>
                      <Typography variant="body2" sx={{ fontWeight: 500 }}>
                        В этом упражнении пока нет вопросов.
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Добавьте первый вопрос, чтобы упражнение было готово к использованию.
                      </Typography>
                    </Box>
                  </Box>
                ) : (
                  <Box sx={{ display: 'flex', flexDirection: 'column' }}>
                    {questions.map((q, idx) => {
                      const cv = q.currentVersion;
                      return (
                        <Box
                          key={q.id}
                          sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 1.5,
                            p: 1.5,
                            borderBottom: idx < questions.length - 1 ? '1px solid' : 'none',
                            borderColor: 'divider',
                            '&:hover': { bgcolor: 'action.hover' },
                            cursor: 'pointer',
                          }}
                          onClick={() => handleOpenEditQuestion(q.id)}
                        >
                          <Typography variant="body2" color="text.secondary" sx={{ minWidth: 24, fontWeight: 600 }}>
                            {idx + 1}
                          </Typography>
                          <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Typography variant="body2" sx={{ fontWeight: 500 }}>
                              {cv?.title || 'Без названия'}
                            </Typography>
                            <Box sx={{ display: 'flex', gap: 0.5, mt: 0.5, flexWrap: 'wrap' }}>
                              {cv && (
                                <Chip
                                  label={QUESTION_TYPE_LABELS[cv.questionType as keyof typeof QUESTION_TYPE_LABELS] ?? cv.questionType}
                                  size="small"
                                  variant="outlined"
                                  sx={{ height: 20 }}
                                />
                              )}
                              {cv && (
                                <Chip
                                  label={`Сложность: ${QUESTION_DIFFICULTY_LABELS[cv.difficultyLevel] ?? cv.difficultyLevel}`}
                                  size="small"
                                  variant="outlined"
                                  sx={{ height: 20 }}
                                />
                              )}
                              {cv && (
                                <Chip
                                  label={`${cv.points} балл`}
                                  size="small"
                                  variant="outlined"
                                  sx={{ height: 20 }}
                                />
                              )}
                              {cv && (
                                <Chip
                                  label={cv.status === 'PUBLISHED' ? 'Опубликовано' : 'Черновик'}
                                  size="small"
                                  color={cv.status === 'PUBLISHED' ? 'success' : 'default'}
                                  variant="outlined"
                                  sx={{ height: 20 }}
                                />
                              )}
                            </Box>
                          </Box>
                          <IconButton
                            size="small"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeletingQuestion({ id: q.id, title: cv?.title || 'Без названия' });
                            }}
                            color="error"
                          >
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </Box>
                      );
                    })}
                  </Box>
                )}
              </Box>
            </Card>
          )}
        </Box>
      </Box>

      {/* Dialogs */}
      {!isCreateMode && exercise && (
        <>
          <AttachExerciseToLessonDialog
            open={showAttachDialog}
            exercise={exercise}
            onClose={() => setShowAttachDialog(false)}
          />

          <ConfirmDialog
            open={showDeleteConfirm}
            title="Удаление упражнения"
            message={`Вы уверены, что хотите удалить упражнение "${exercise.title}"? Это действие необратимо.`}
            confirmLabel="Удалить"
            confirmColor="error"
            isPending={deleteExercise.isPending}
            onConfirm={handleDelete}
            onCancel={() => setShowDeleteConfirm(false)}
          />

          <QuestionComposer
            open={questionDialogOpen}
            exerciseId={exercise.id}
            questionId={editingQuestionId}
            questionIndex={editingQuestionId != null ? (questions?.findIndex((q) => q.id === editingQuestionId) ?? 0) : (questions?.length ?? 0)}
            onClose={() => {
              setQuestionDialogOpen(false);
              setEditingQuestionId(null);
            }}
          />

          <ConfirmDialog
            open={!!deletingQuestion}
            title="Удаление вопроса"
            message={`Вы уверены, что хотите удалить вопрос "${deletingQuestion?.title}"?`}
            confirmLabel="Удалить"
            confirmColor="error"
            isPending={deleteQuestion.isPending}
            onConfirm={handleDeleteQuestion}
            onCancel={() => setDeletingQuestion(null)}
          />
        </>
      )}
    </Box>
  );
};

export default ExerciseEditorPage;

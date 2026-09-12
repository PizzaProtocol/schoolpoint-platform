import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams, useNavigate, useBlocker, useSearchParams } from 'react-router-dom';
import {
  Box, Typography, TextField, Button, MenuItem, Skeleton,
  Alert, Chip, IconButton, Tooltip, Card, Collapse, Snackbar,
  Checkbox,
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
  ContentCopy as CopyIcon,
  ExpandMore as ExpandMoreIcon,
  Visibility as PreviewIcon,
  CheckBoxOutlineBlank as CheckBoxOutlineBlankIcon,
  CheckBox as CheckBoxIcon,
} from '@mui/icons-material';
import { DocumentPreview } from '../../../document-export/components/DocumentPreview';
import { ExportPdfButton } from '../../../document-export/components/ExportPdfButton';
import type { ExportScope } from '../../../document-export/components/ExportPdfButton';
import { useDocumentExport } from '../../../document-export/hooks/useDocumentExport';
import { usePdfExport } from '../../../document-export/hooks/usePdfExport';
import type { ExportAudience } from '../../../document-export/types/ExportDocument';
import {
  useExercise,
  useCreateExercise,
  useUpdateExercise,
  usePublishExercise,
  useUnpublishExercise,
  useArchiveExercise,
  useRestoreExercise,
  useDeleteExercise,
  useCopyExercise,
} from '../hooks/useExercises';
import { useQuestionsByExercise, useDeleteQuestion } from '../../questions/hooks/useQuestions';
import { AttachExerciseToLessonDialog } from '../components/AttachExerciseToLessonDialog';
import { QuestionComposer } from '../components/QuestionComposer';
import { ConfirmDialog } from '../../../../shared/design-system/components/ConfirmDialog';
import { CONTENT_ROUTES, contentExerciseEditRoute } from '../../../../app/router/routes';
import { usePermissions, PermissionCode } from '../../../../shared/rbac';
import type { QuestionResponse } from '../../questions/types/Question';
import { QUESTION_TYPE_LABELS } from '../../activities/constants/activityLabels';
import type { ExerciseType } from '../types/Exercise';
import {
  EXERCISE_TYPE_LABELS,
  EXERCISE_STATUS_LABELS,
  QUESTION_DIFFICULTY_LABELS,
  formatDifficultyLevel,
} from '../types/Exercise';
import { SubjectSelector } from '../components/SubjectSelector';
import { ProgramGradeMultiSelect } from '../components/ProgramGradeMultiSelect';
import { TopicMultiSelect } from '../components/TopicMultiSelect';
import { TagInput } from '../components/TagInput';
import { VisibilitySelect } from '../components/VisibilitySelect';
import { useAcademicContext } from '../../../../shared/context/academic/useAcademicContext';
import { TagDialog } from '../../../reference/tags/components/TagDialog';
import { useCreateTag } from '../../../reference/tags/hooks/useTags';

function parseIntParam(value: string | undefined): number | null {
  if (value == null || value === 'new') return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

const LANGUAGE_OPTIONS = [
  { value: 'ru', label: 'Русский' },
  { value: 'en', label: 'English' },
  { value: 'kk', label: 'Қазақ тілі' },
];

export const ExerciseEditorPage: React.FC = () => {
  const { exerciseId: exerciseIdRaw } = useParams<{ exerciseId: string }>();
  const exerciseId = parseIntParam(exerciseIdRaw);
  const navigate = useNavigate();
  const isCreateMode = exerciseId == null;

  const academicCtx = useAcademicContext();
  const programId = academicCtx.programId ?? null;

  const { data: exercise, isLoading, error } = useExercise(exerciseId);
  const { hasPermission } = usePermissions();
  const createExercise = useCreateExercise();
  const updateExercise = useUpdateExercise();
  const publishExercise = usePublishExercise();
  const unpublishExercise = useUnpublishExercise();
  const archiveExercise = useArchiveExercise();
  const restoreExercise = useRestoreExercise();
  const deleteExercise = useDeleteExercise();
  const copyExercise = useCopyExercise();

  const { data: questions } = useQuestionsByExercise(exerciseId);
  const deleteQuestion = useDeleteQuestion();

  const totalPoints = useMemo(
    () => questions?.reduce((sum, q) => sum + (Number(q.currentVersion?.points) || 0), 0) ?? 0,
    [questions],
  );

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [exerciseType, setExerciseType] = useState<ExerciseType>('TASK');
  const [estimatedTimeMinutes, setEstimatedTimeMinutes] = useState<number | ''>('');
  const [subjectId, setSubjectId] = useState<number | null>(null);
  const [purpose, setPurpose] = useState('');
  const [language, setLanguage] = useState('');
  const [visibilityScope, setVisibilityScope] = useState<string>('PRIVATE');
  const [gradeIds, setGradeIds] = useState<number[]>([]);
  const [topicIds, setTopicIds] = useState<number[]>([]);
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [showAttachDialog, setShowAttachDialog] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [searchParams, setSearchParams] = useSearchParams();
  const questionIdParam = searchParams.get('question');
  const editingQuestionId: string | null = (() => {
    if (questionIdParam === null) return null;
    if (questionIdParam === 'new') return null;
    if (!/^[0-9a-f-]{36}$/i.test(questionIdParam) && !/^\d+$/.test(questionIdParam)) return null;
    return questionIdParam;
  })();
  const questionDialogOpen = editingQuestionId !== null || questionIdParam === 'new';

  const [conflictError, setConflictError] = useState<string | null>(null);
  const [isBasicInfoExpanded, setIsBasicInfoExpanded] = useState(true);
  const [tagDialogOpen, setTagDialogOpen] = useState(false);
  const [tagError, setTagError] = useState<string | null>(null);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewAudience, setPreviewAudience] = useState<ExportAudience>('TEACHER');
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<Set<string>>(new Set());
  const documentExport = useDocumentExport({ kind: 'exercise', audience: previewAudience });
  const pdfExport = usePdfExport();

  const canManageTags = hasPermission(PermissionCode.TAG_MANAGE);
  const createTagMutation = useCreateTag();

  const handleExportPdf = useCallback(async (audience: ExportAudience, scope: ExportScope) => {
    if (!exercise) return;
    const questionIds = scope === 'selected' && selectedQuestionIds.size > 0
      ? Array.from(selectedQuestionIds)
      : undefined;
    const doc = await documentExport.fetchExerciseForExport(exercise.id, audience, questionIds);
    if (doc) {
      await pdfExport.exportPdf(doc, title || exercise.title);
    }
  }, [exercise, documentExport, pdfExport, title, selectedQuestionIds]);

  const toggleSelectionMode = useCallback(() => {
    setSelectionMode((prev) => {
      if (prev) {
        setSelectedQuestionIds(new Set());
      }
      return !prev;
    });
  }, []);

  const toggleQuestionSelection = useCallback((questionId: string) => {
    setSelectedQuestionIds((prev) => {
      const next = new Set(prev);
      if (next.has(questionId)) {
        next.delete(questionId);
      } else {
        next.add(questionId);
      }
      return next;
    });
  }, []);

  const selectAllQuestions = useCallback(() => {
    if (!questions) return;
    setSelectedQuestionIds(new Set(questions.map((q) => q.id)));
  }, [questions]);

  const clearSelection = useCallback(() => {
    setSelectedQuestionIds(new Set());
  }, []);

  useEffect(() => {
    if (exercise) {
      setTitle(exercise.title);
      setDescription(exercise.description ?? '');
      setExerciseType(exercise.exerciseType);
      setEstimatedTimeMinutes(exercise.estimatedTimeMinutes ?? '');
      setSubjectId(exercise.subjectId);
      setPurpose(exercise.purpose ?? '');
      setLanguage(exercise.language ?? '');
      setVisibilityScope(exercise.visibilityScope ?? 'PRIVATE');
      setGradeIds(exercise.gradeIds ?? []);
      setTopicIds(exercise.topicIds ?? []);
      setTagIds(exercise.tagIds ?? []);
    }
  }, [exercise]);

  const isDirty = useMemo(() => {
    if (isCreateMode) {
      return Boolean(
        title.trim() ||
        description.trim() ||
        exerciseType !== 'TASK' ||
        estimatedTimeMinutes !== '' ||
        subjectId != null ||
        purpose.trim() ||
        language.trim() ||
        visibilityScope !== 'PRIVATE' ||
        gradeIds.length > 0 ||
        tagIds.length > 0
      );
    }
    if (!exercise) return false;
    return (
      title !== exercise.title ||
      description !== (exercise.description ?? '') ||
      exerciseType !== exercise.exerciseType ||
      (estimatedTimeMinutes === '' ? null : estimatedTimeMinutes) !== (exercise.estimatedTimeMinutes ?? null) ||
      subjectId !== exercise.subjectId ||
      purpose !== (exercise.purpose ?? '') ||
      language !== (exercise.language ?? '') ||
      visibilityScope !== exercise.visibilityScope ||
      JSON.stringify(gradeIds) !== JSON.stringify(exercise.gradeIds ?? []) ||
      JSON.stringify(topicIds) !== JSON.stringify(exercise.topicIds ?? []) ||
      JSON.stringify(tagIds) !== JSON.stringify(exercise.tagIds ?? [])
    );
  }, [isCreateMode, exercise, title, description, exerciseType, estimatedTimeMinutes, subjectId, purpose, language, visibilityScope, gradeIds, topicIds, tagIds]);

  // ── Navigation guard: block SPA navigation while there are unsaved
  //    changes. The browser close/reload case is covered by beforeunload.
  //    Skipped when a mutation just succeeded (post-save redirect).
  const justSavedRef = useRef(false);
  const mutationPending = isCreateMode ? createExercise.isPending : updateExercise.isPending;
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      isDirty && !justSavedRef.current && !mutationPending && currentLocation.pathname !== nextLocation.pathname,
  );

  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  const handleBlockerDiscard = useCallback(() => {
    blocker.proceed?.();
  }, [blocker]);

  const handleBlockerCancel = useCallback(() => {
    blocker.reset?.();
  }, [blocker]);

  const handleCreateTag = useCallback(
    (data: { name: string; color?: string | null }) => {
      createTagMutation.mutate(
        { name: data.name, color: data.color || null },
        {
          onSuccess: (createdTag) => {
            setTagDialogOpen(false);
            setTagIds((prev) => [...prev, createdTag.id]);
          },
          onError: (error) => {
            const axiosError = error as { response?: { status?: number; data?: { message?: string } } };
            if (axiosError?.response?.status === 403) {
              setTagError('Нет прав для создания тегов');
            } else {
              const msg = axiosError?.response?.data?.message;
              setTagError(msg || 'Ошибка создания тега');
            }
          },
        },
      );
    },
    [createTagMutation],
  );

  const handleCreate = useCallback(() => {
    if (!title.trim()) {
      setIsBasicInfoExpanded(true);
      return;
    }
    justSavedRef.current = true;
    createExercise.mutate(
      {
        title: title.trim(),
        description: description || null,
        exerciseType,
        estimatedTimeMinutes: estimatedTimeMinutes === '' ? null : estimatedTimeMinutes,
        subjectId,
        purpose: purpose || null,
        language: language || null,
        visibilityScope,
        gradeIds,
        topicIds,
        tagIds,
        basePoints: totalPoints || null,
      },
      {
        onSuccess: (created) => {
          setTitle(created.title);
          setDescription(created.description ?? '');
          setExerciseType(created.exerciseType);
          setEstimatedTimeMinutes(created.estimatedTimeMinutes ?? '');
          setSubjectId(created.subjectId);
          setPurpose(created.purpose ?? '');
          setLanguage(created.language ?? '');
          setVisibilityScope(created.visibilityScope ?? 'PRIVATE');
          setGradeIds(created.gradeIds ?? []);
          setTopicIds(created.topicIds ?? []);
          setTagIds(created.tagIds ?? []);
          navigate(contentExerciseEditRoute(created.id), { replace: true });
        },
        onError: () => {
          justSavedRef.current = false;
        },
      },
    );
  }, [title, description, exerciseType, estimatedTimeMinutes, subjectId, purpose, language, visibilityScope, gradeIds, topicIds, tagIds, totalPoints, createExercise, navigate]);

  const handleSave = useCallback(() => {
    if (!exercise) return;
    setConflictError(null);
    updateExercise.mutate(
      {
        id: exercise.id,
        data: {
          title: title.trim(),
          description: description || null,
          exerciseType,
          estimatedTimeMinutes: estimatedTimeMinutes === '' ? null : estimatedTimeMinutes,
          subjectId,
          purpose: purpose || null,
          language: language || null,
          visibilityScope,
          gradeIds,
          programGradeIds: gradeIds,
          topicIds,
          tagIds,
          basePoints: totalPoints || null,
          expectedVersion: exercise.version,
        },
        programId,
      },
      {
        onError: (error: Error & { status?: number }) => {
          if (error.status === 409) {
            setConflictError('Упражнение было изменено в другой сессии. Обновите страницу, чтобы загрузить актуальную версию.');
            setIsBasicInfoExpanded(true);
          }
        },
      },
    );
  }, [exercise, title, description, exerciseType, estimatedTimeMinutes, subjectId, purpose, language, visibilityScope, gradeIds, topicIds, tagIds, totalPoints, programId, updateExercise]);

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

  const handleCopy = useCallback(() => {
    if (!exercise) return;
    justSavedRef.current = true;
    copyExercise.mutate(exercise.id, {
      onSuccess: (copied) => {
        navigate(contentExerciseEditRoute(copied.id), { replace: true });
      },
      onError: () => {
        justSavedRef.current = false;
      },
    });
  }, [exercise, copyExercise, navigate]);

  const handleDelete = useCallback(() => {
    if (!exercise) return;
    setDeleteError(null);
    justSavedRef.current = true;
    deleteExercise.mutate(exercise.id, {
      onSuccess: () => {
        setShowDeleteConfirm(false);
        navigate(CONTENT_ROUTES.exercises);
      },
      onError: (error: Error & { response?: { status?: number; data?: { message?: string } } }) => {
        justSavedRef.current = false;
        const status = error.response?.status;
        let msg = error.response?.data?.message || 'Ошибка при удалении упражнения';
        if (status === 403) {
          msg = 'Недостаточно прав для удаления данного (системного) упражнения';
        }
        setDeleteError(msg);
      },
    });
  }, [exercise, deleteExercise, navigate]);

  const handleOpenCreateQuestion = useCallback(() => {
    setSearchParams({ question: 'new' }, { replace: true });
  }, [setSearchParams]);

  const handleOpenEditQuestion = useCallback((questionId: string) => {
    setSearchParams({ question: questionId }, { replace: true });
  }, [setSearchParams]);

  const handleDeleteClick = useCallback(async (e: React.MouseEvent, question: QuestionResponse) => {
    e.stopPropagation();
    e.preventDefault();

    if (!window.confirm(`Удалить вопрос "${question?.currentVersion?.title || question?.id}"?`)) {
      return;
    }

    try {
      await deleteQuestion.mutateAsync(question.id);
    } catch {
      // Error handled by mutation's onError
    }
  }, [deleteQuestion]);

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

  const isPending = mutationPending;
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
            {exercise.status === 'DRAFT' && hasPermission(PermissionCode.EXERCISE_PUBLISH) && (
              <Tooltip title="Опубликовать">
                <IconButton size="small" onClick={handlePublish} color="primary" disabled={publishExercise.isPending}>
                  <PublishIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
            {exercise.status === 'PUBLISHED' && hasPermission(PermissionCode.EXERCISE_PUBLISH) && (
              <Tooltip title="Снять с публикации">
                <IconButton size="small" onClick={handleUnpublish} disabled={unpublishExercise.isPending}>
                  <UnpublishIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
            {exercise.status !== 'ARCHIVED' && hasPermission(PermissionCode.EXERCISE_ARCHIVE) && (
              <Tooltip title="Архивировать">
                <IconButton size="small" onClick={handleArchive} disabled={archiveExercise.isPending}>
                  <ArchiveIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
            {exercise.status === 'ARCHIVED' && hasPermission(PermissionCode.EXERCISE_RESTORE) && (
              <Tooltip title="Восстановить">
                <IconButton size="small" onClick={handleRestore} disabled={restoreExercise.isPending}>
                  <RestoreIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}

            {hasPermission(PermissionCode.LESSON_EDIT) && (
              <Tooltip title="Использовать в уроке">
                <IconButton size="small" onClick={() => setShowAttachDialog(true)}>
                  <LinkIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}

            {exercise.usageCount === 0 && hasPermission(PermissionCode.EXERCISE_DELETE) && (
              <Tooltip title="Удалить">
                <IconButton size="small" color="error" onClick={() => setShowDeleteConfirm(true)}>
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}

            <Tooltip title="Копировать упражнение">
              <IconButton size="small" onClick={handleCopy} disabled={copyExercise.isPending}>
                <CopyIcon fontSize="small" />
              </IconButton>
            </Tooltip>

            <Tooltip title="Предпросмотр">
              <IconButton
                size="small"
                onClick={() => {
                  if (exercise) {
                    void documentExport.fetchExerciseFromApi(exercise.id);
                    setPreviewOpen(true);
                  }
                }}
              >
                <PreviewIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </>
        )}

        <Button
          variant="contained"
          startIcon={<SaveIcon />}
          onClick={isCreateMode ? handleCreate : handleSave}
          disabled={isCreateMode ? (!title.trim() || isPending) : (!isDirty || isPending)}
          loading={isPending}
          size="small"
        >
          {isCreateMode ? 'Создать и добавить вопросы' : 'Сохранить'}
        </Button>
      </Box>

      {/* Content */}
      <Box sx={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', p: 3 }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, width: '100%', maxWidth: 1000, minWidth: 0, mx: 'auto' }}>
          {/* Section 1: Основная информация */}
          <Card variant="outlined" sx={{ borderRadius: 2 }}>
            <Box
              onClick={() => setIsBasicInfoExpanded((prev) => !prev)}
              sx={{
                px: 2, py: 1.5,
                borderBottom: isBasicInfoExpanded ? '1px solid' : 'none',
                borderColor: 'divider',
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                cursor: 'pointer',
                userSelect: 'none',
                transition: 'background-color 0.15s',
                '&:hover': { bgcolor: 'action.hover' },
              }}
            >
              <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>Основная информация</Typography>
              <ExpandMoreIcon
                sx={{
                  transform: isBasicInfoExpanded ? 'rotate(0deg)' : 'rotate(-180deg)',
                  transition: 'transform 0.2s ease',
                  color: 'text.secondary',
                }}
              />
            </Box>
            <Collapse in={isBasicInfoExpanded}>
              <Box sx={{ p: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
              {!isCreateMode && exercise && exercise.usageCount > 0 && (
                <Alert severity="warning">
                  Это упражнение используется в {exercise.usageCount} уроках. Внесённые изменения отразятся во всех связанных уроках.
                </Alert>
              )}
              {conflictError && (
                <Alert severity="error" onClose={() => setConflictError(null)}>
                  {conflictError}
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
              <Box sx={{ display: 'flex', gap: 2 }}>
                <SubjectSelector
                  value={subjectId}
                  onChange={setSubjectId}
                  size="small"
                  sx={{ flex: 1, minWidth: 0 }}
                />
                <VisibilitySelect
                  value={visibilityScope}
                  onChange={setVisibilityScope}
                  size="small"
                  sx={{ flex: 1, minWidth: 0 }}
                />
              </Box>
              <Box sx={{ display: 'flex', gap: 2 }}>
                <TextField
                  label="Цель"
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  fullWidth
                  placeholder="Например: Закрепление материала"
                />
                <TextField
                  select
                  label="Язык"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  fullWidth
                >
                  {LANGUAGE_OPTIONS.map((opt) => (
                    <MenuItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </MenuItem>
                  ))}
                </TextField>
              </Box>
              <ProgramGradeMultiSelect
                value={gradeIds}
                onChange={setGradeIds}
                programId={programId}
                size="small"
              />
              <TopicMultiSelect
                value={topicIds}
                onChange={setTopicIds}
                programId={programId}
                subjectId={subjectId}
                size="small"
              />
              <TagInput
                value={tagIds}
                onChange={setTagIds}
                size="small"
                canCreate={canManageTags}
                onCreateTag={() => setTagDialogOpen(true)}
              />
            </Box>
            </Collapse>
          </Card>

          {/* Section 2: Вопросы — edit mode only */}
          {!isCreateMode && exercise && (
            <Card variant="outlined" sx={{ borderRadius: 2 }}>
              <Box sx={{ px: 2, py: 1.5, display: 'flex', alignItems: 'center', gap: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>Вопросы</Typography>
                <Chip label={questions?.length ?? 0} size="small" variant="outlined" sx={{ height: 22 }} />
                {selectionMode && selectedQuestionIds.size > 0 && (
                  <Chip
                    label={`Выбрано: ${selectedQuestionIds.size}`}
                    size="small"
                    color="primary"
                    sx={{ height: 22 }}
                  />
                )}
                <Box sx={{ flex: 1 }} />
                {selectionMode && (
                  <>
                    <Button
                      size="small"
                      variant="text"
                      onClick={selectAllQuestions}
                      sx={{ flexShrink: 0, minHeight: 28, px: 1 }}
                    >
                      Выбрать все
                    </Button>
                    <Button
                      size="small"
                      variant="text"
                      onClick={clearSelection}
                      disabled={selectedQuestionIds.size === 0}
                      sx={{ flexShrink: 0, minHeight: 28, px: 1 }}
                    >
                      Снять выбор
                    </Button>
                  </>
                )}
                <Button
                  size="small"
                  variant={selectionMode ? 'outlined' : 'text'}
                  onClick={toggleSelectionMode}
                  startIcon={selectionMode ? <CheckBoxIcon /> : <CheckBoxOutlineBlankIcon />}
                  sx={{ flexShrink: 0, minHeight: 28, px: 1.75 }}
                >
                  {selectionMode ? 'Выйти из режима' : 'Выбрать вопросы'}
                </Button>
                <ExportPdfButton
                  onExport={handleExportPdf}
                  isExporting={pdfExport.isExporting}
                  hasSelection={selectedQuestionIds.size > 0}
                  selectedCount={selectedQuestionIds.size}
                />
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
                    {questions.map((q: QuestionResponse, idx: number) => {
                      const cv = q.currentVersion;
                      const isSelected = selectedQuestionIds.has(q.id);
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
                            bgcolor: selectionMode && isSelected ? 'action.selected' : undefined,
                          }}
                          onClick={() => {
                            if (selectionMode) {
                              toggleQuestionSelection(q.id);
                            } else {
                              handleOpenEditQuestion(q.id);
                            }
                          }}
                        >
                          {selectionMode && (
                            <Checkbox
                              checked={isSelected}
                              size="small"
                              sx={{ p: 0, mr: 0.5 }}
                              onChange={() => toggleQuestionSelection(q.id)}
                              onClick={(e) => e.stopPropagation()}
                            />
                          )}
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
                          {!selectionMode && (
                            <IconButton
                              size="small"
                              onClick={(e) => handleDeleteClick(e, q)}
                              color="error"
                            >
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          )}
                        </Box>
                      );
                    })}
                  </Box>
                )}
              </Box>
            </Card>
          )}

          {/* Section 3: Мета-данные — edit mode only */}
          {!isCreateMode && exercise && (
            <Card variant="outlined" sx={{ borderRadius: 2 }}>
              <Box sx={{ px: 2, py: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>Мета-данные</Typography>
              </Box>
              <Box sx={{ p: 2, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                <Chip label={`Код: ${exercise.code}`} size="small" variant="outlined" />
                <Chip label={`Вопросов: ${questions?.length ?? 0}`} size="small" variant="outlined" />
                <Chip label={`Всего баллов: ${totalPoints}`} size="small" variant="outlined" />
                <Chip
                  label={`Средняя сложность: ${formatDifficultyLevel(exercise.averageDifficultyLevel)}`}
                  size="small"
                  variant="outlined"
                />
                <Chip label={`Использований: ${exercise.usageCount}`} size="small" variant="outlined" />
                <Chip label={`Версия: ${exercise.version}`} size="small" variant="outlined" />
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
            error={deleteError ?? undefined}
            onConfirm={handleDelete}
            onCancel={() => setShowDeleteConfirm(false)}
          />

          <QuestionComposer
            open={questionDialogOpen}
            exerciseId={exercise.id}
            questionId={editingQuestionId}
            questionIndex={editingQuestionId != null ? (questions?.findIndex((q: QuestionResponse) => q.id === editingQuestionId) ?? 0) : (questions?.length ?? 0)}
            onClose={() => {
              setSearchParams({}, { replace: true });
            }}
          />
        </>
      )}

      <TagDialog
        open={tagDialogOpen}
        isPending={createTagMutation.isPending}
        onClose={() => setTagDialogOpen(false)}
        onSubmit={handleCreateTag}
      />

      {/* Navigation blocker dialog */}
      <ConfirmDialog
        open={blocker.state === 'blocked'}
        title="Несохранённые изменения"
        message="Упражнение имеет несохранённые изменения. Покинуть страницу без сохранения?"
        confirmLabel="Не сохранять"
        confirmColor="error"
        onConfirm={handleBlockerDiscard}
        onCancel={handleBlockerCancel}
      />

      <Snackbar
        open={tagError != null}
        autoHideDuration={4000}
        onClose={() => setTagError(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert severity="error" variant="filled" sx={{ borderRadius: 2 }} onClose={() => setTagError(null)}>
          {tagError}
        </Alert>
      </Snackbar>

      <DocumentPreview
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        document={documentExport.document}
        audience={previewAudience}
        onAudienceChange={(a) => {
          setPreviewAudience(a);
          if (exercise) {
            void documentExport.fetchExerciseFromApi(exercise.id, undefined, a);
          }
        }}
        onExportPdf={
          documentExport.document
            ? () => pdfExport.exportPdf(documentExport.document!, exercise?.title)
            : undefined
        }
        isExporting={pdfExport.isExporting}
      />
    </Box>
  );
};

export default ExerciseEditorPage;

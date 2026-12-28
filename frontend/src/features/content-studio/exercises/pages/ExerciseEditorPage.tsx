import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams, useNavigate, useBlocker, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  Box, Typography, TextField, Button, MenuItem, Skeleton,
  Alert, Chip, IconButton, Tooltip, Card, Collapse, Snackbar,
  Checkbox, Menu, CardContent, ListItemIcon, ListItemText,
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
  PictureAsPdf as PictureAsPdfIcon,
  Image as ImageIcon,
  QuestionAnswer as QuestionAnswerIcon,
  ArrowDropDown as ArrowDropDownIcon,
} from '@mui/icons-material';
import { DocumentPreview } from '../../../document-export/components/DocumentPreview';
import { ExportPdfButton } from '../../../document-export/components/ExportPdfButton';
import { DEFAULT_PDF_FIELD_FONT_SIZE_PT } from '../../../pdf-form/model/types';
import { formTypeToDtoFieldType } from '../../../pdf-form/model/pdfFieldDisplay';
import { getPdfSaveErrorMessage } from '../../../pdf-form/model/pdfSaveErrors';
import {
  buildAnnotationSaveDtos,
  buildFieldSaveDtos,
  buildIdReconciliationMap,
  remapAnnotationIdsInPlace,
  serverIdSetFromResponse,
} from '../../../pdf-form/model/pdfFieldMapper';
import {
  dtoToPdfAnnotations,
  serializeAnnotationsForComparison,
} from '../../../pdf-form/model/annotationMappers';
import type { PdfAnnotation } from '../../../pdf-form/model/annotationTypes';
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
import { useQuestionsByExercise, useDeleteQuestion, useUpdateQuestion } from '../../questions/hooks/useQuestions';
import { AttachExerciseToLessonDialog } from '../components/AttachExerciseToLessonDialog';
import { QuestionComposer } from '../components/QuestionComposer';
import { PdfQuestionComposer, type PdfExerciseDraft, type PdfExistingSaveResult } from '../components/PdfQuestionComposer';
import { ExerciseSolverDialog } from '../components/ExerciseSolverDialog';
import { ImageQuestionComposer, type ImageExerciseDraft } from '../components/ImageQuestionComposer';
import { pdfExerciseDocumentApi } from '../api/pdfExerciseDocument.api';
import type { PdfExerciseAnnotationDto, PdfExerciseDocumentDto, PdfExerciseFieldDto } from '../api/pdfExerciseDocument.api';
import { ExerciseAudioSection } from '../components/ExerciseAudioSection';
import { usePdfExerciseDocuments, useUpdatePdfDocumentTitle } from '../hooks/usePdfExerciseDocuments';
import { questionsApi } from '../../questions/api/questions.api';
import { ConfirmDialog } from '../../../../shared/design-system/components/ConfirmDialog';
import { hasArmedTextBoxDelete } from '../../../pdf-form/model/textBoxDeleteClaim';
import { hasArmedFieldDelete } from '../../../pdf-form/model/fieldDeleteClaim';
import { CONTENT_ROUTES, contentExerciseEditRoute } from '../../../../app/router/routes';
import { usePermissions, PermissionCode } from '../../../../shared/rbac';
import type { QuestionResponse } from '../../questions/types/Question';
import { QUESTION_TYPE_LABELS } from '../../activities/constants/activityLabels';
import type { ExerciseType } from '../types/Exercise';
import type { VisibilityScope } from '../../topics/types/Topic';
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
import { formatDateTime } from '../../../../shared/utils/date-utils';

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

export function getDeletionReasonLabel(reason: string | null | undefined, explanation: string | null | undefined): string {
  if (!reason) return 'Причина не указана';
  const labels: Record<string, string> = {
    'DUPLICATE': 'Дубликат файла',
    'IRRELEVANT': 'Неактуально',
    'INVALID_UPLOAD': 'Неверная загрузка',
    'OTHER': 'Другое',
    'DUPLICATE_FILE': 'Дубликат файла',
    'INCORRECT_UPLOAD': 'Ошибочная загрузка',
    'POLICY_VIOLATION': 'Нарушение требований',
  };
  if (reason === 'OTHER' && explanation?.trim()) {
    return explanation.trim();
  }
  return labels[reason] ?? reason;
}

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
  const [focusedQuestionId, setFocusedQuestionId] = useState<string | null>(null);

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
  const [visibilityScope, setVisibilityScope] = useState<VisibilityScope>('PRIVATE');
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
  const [solverOpen, setSolverOpen] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<Set<string>>(new Set());
  const [pdfComposerOpen, setPdfComposerOpen] = useState(false);
  const [pdfDrafts, setPdfDrafts] = useState<PdfExerciseDraft[]>([]);
  const [editingPdfDocumentId, setEditingPdfDocumentId] = useState<string | null>(null);
  // E1.1/E1.3: per-document known server ids; fully overwritten after each replace response.
  const knownServerFieldIdsByDocRef = useRef<Map<string, Set<string>>>(new Map());
  const knownServerAnnotationIdsByDocRef = useRef<Map<string, Set<string>>>(new Map());
  const pdfSaveChainsRef = useRef<Map<string, Promise<unknown>>>(new Map());
  const documentVersionsRef = useRef<Map<string, number>>(new Map());
  const lastSavedAnnotationsByDocRef = useRef<Map<string, string>>(new Map());
  const lastSavedSourcePageIndicesByDocRef = useRef<Map<string, number[] | null>>(new Map());
  // Phase 9 M2: interactive image drafts (mirror of the PDF immediate flow).
  const [imageComposerOpen, setImageComposerOpen] = useState(false);
  const [imageDrafts, setImageDrafts] = useState<ImageExerciseDraft[]>([]);
  const [editingImageDocumentId, setEditingImageDocumentId] = useState<string | null>(null);
  const [addMenuAnchor, setAddMenuAnchor] = useState<null | HTMLElement>(null);
  const { data: persistedPdfDocuments } = usePdfExerciseDocuments(exerciseId);
  const updatePdfTitleMutation = useUpdatePdfDocumentTitle(exerciseId ?? 0);
  const [editingTitleDocId, setEditingTitleDocId] = useState<string | null>(null);
  const [editingTitleValue, setEditingTitleValue] = useState<string>('');
  const [titlePendingId, setTitlePendingId] = useState<string | null>(null);
  const [editingQuestionTitleId, setEditingQuestionTitleId] = useState<string | null>(null);
  const [editingQuestionTitleValue, setEditingQuestionTitleValue] = useState<string>('');
  const [questionTitlePendingId, setQuestionTitlePendingId] = useState<string | null>(null);
  const updateQuestionTitleMutation = useUpdateQuestion(exerciseId ?? 0);
  const editingPdfDocument = useMemo(() => {
    if (!editingPdfDocumentId) return null;
    return persistedPdfDocuments?.find(doc => doc.id === editingPdfDocumentId) ?? null;
  }, [persistedPdfDocuments, editingPdfDocumentId]);
  const editingImageDocument = useMemo(() => {
    if (!editingImageDocumentId) return null;
    return persistedPdfDocuments?.find(doc => doc.id === editingImageDocumentId) ?? null;
  }, [persistedPdfDocuments, editingImageDocumentId]);
  const documentExport = useDocumentExport({ kind: 'exercise', audience: previewAudience });
  const pdfExport = usePdfExport();

  // Map questionId -> PdfDocument for linked PDFs
  const pdfDocumentsByQuestionId = useMemo(() => {
    const map = new Map<string, PdfExerciseDocumentDto>();
    const maybeWrapped = persistedPdfDocuments as unknown as { documents?: unknown };
    const docsList: PdfExerciseDocumentDto[] = Array.isArray(persistedPdfDocuments)
      ? persistedPdfDocuments
      : Array.isArray(maybeWrapped?.documents)
      ? (maybeWrapped.documents as PdfExerciseDocumentDto[])
      : [];
    docsList.forEach((doc) => {
      if (doc.questionId) map.set(doc.questionId, doc);
    });
    return map;
  }, [persistedPdfDocuments]);

  // Orphan docs (legacy, questionId == null) – shown only as draft technical section
  const orphanPdfDocuments = useMemo(() => {
    const maybeWrapped = persistedPdfDocuments as unknown as { documents?: unknown };
    const docsList: PdfExerciseDocumentDto[] = Array.isArray(persistedPdfDocuments)
      ? persistedPdfDocuments
      : Array.isArray(maybeWrapped?.documents)
      ? (maybeWrapped.documents as PdfExerciseDocumentDto[])
      : [];
    return docsList.filter((doc) => !doc.questionId);
  }, [persistedPdfDocuments]);

  const queryClient = useQueryClient();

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
    if (pdfDrafts.length > 0) return true;
    if (imageDrafts.length > 0) return true;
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
  }, [isCreateMode, exercise, title, description, exerciseType, estimatedTimeMinutes, subjectId, purpose, language, visibilityScope, gradeIds, topicIds, tagIds, pdfDrafts, imageDrafts]);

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

  const [pdfSaveError, setPdfSaveError] = useState<string | null>(null);
  const persistPdfDrafts = useCallback(async (exerciseId: number, draftsSnapshot?: PdfExerciseDraft[]) => {
    const drafts = draftsSnapshot ?? pdfDrafts;
    if (drafts.length === 0) return;
    const succeededDraftIds: string[] = [];
    for (const draft of drafts) {
      try {
        const questionTitle = `Интерактивный PDF: ${draft.fileName}`.slice(0, 255);
        const questionText = `Интерактивный PDF с ${draft.pageCount} стр. и ${draft.fields.length} полями`;
        const createdQuestion = await questionsApi.create({
          title: questionTitle,
          questionText,
          explanation: '',
          questionType: 'INTERACTIVE_PDF',
          difficultyLevel: 1,
          points: 10,
          exerciseId,
          tagIds: [],
        });

        const file = new File([draft.pdfBuffer], draft.fileName, { type: 'application/pdf' });
        const doc = await pdfExerciseDocumentApi.createDocument(
          exerciseId,
          file,
          draft.pageCount,
          draft.sourcePageIndices,
          createdQuestion.id,
          undefined,
          draft.pageGeometry ?? null,
        );

        let currentVersion = doc.version;
        if (draft.fields.length > 0) {
          const fieldDtos = buildFieldSaveDtos(draft.fields, new Set());
          const fieldsResult = await pdfExerciseDocumentApi.replaceFields(exerciseId, doc.id, fieldDtos, currentVersion);
          if (fieldsResult.version != null) currentVersion = fieldsResult.version;
          knownServerFieldIdsByDocRef.current.set(doc.id, serverIdSetFromResponse(fieldsResult.fields));
        }
        const draftAnnotations = draft.annotations ?? [];
        if (draftAnnotations.length > 0) {
          const annotationDtos = buildAnnotationSaveDtos(draftAnnotations, new Set());
          const annotationsResult = await pdfExerciseDocumentApi.replaceAnnotations(
            exerciseId, doc.id, annotationDtos, currentVersion,
          );
          if (annotationsResult.version != null) currentVersion = annotationsResult.version;
          const annotationIdMap = buildIdReconciliationMap(annotationDtos, annotationsResult.annotations);
          knownServerAnnotationIdsByDocRef.current.set(doc.id, serverIdSetFromResponse(annotationsResult.annotations));
          lastSavedAnnotationsByDocRef.current.set(
            doc.id,
            serializeAnnotationsForComparison(remapAnnotationIdsInPlace(draftAnnotations, annotationIdMap)),
          );
        } else {
          lastSavedAnnotationsByDocRef.current.set(doc.id, serializeAnnotationsForComparison([]));
        }
        documentVersionsRef.current.set(doc.id, currentVersion);
        succeededDraftIds.push(draft.id);
      } catch (err) {
        console.error('Failed to persist PDF draft as Question:', err instanceof Error ? err.message : err);
        const msg = getPdfSaveErrorMessage(err, 'Не удалось сохранить PDF');
        setPdfSaveError(`Не удалось сохранить PDF "${draft.fileName}": ${msg}`);
      }
    }
    if (succeededDraftIds.length > 0) {
      setPdfDrafts((prev) => prev.filter((d) => !succeededDraftIds.includes(d.id)));
      // Invalidate both pdf documents and questions (use correct keys)
      queryClient.invalidateQueries({ queryKey: ['pdf-exercise-documents', exerciseId] });
      queryClient.invalidateQueries({ queryKey: ['pdf-exercise-documents'] });
      const { questionKeys } = await import('../../questions/hooks/useQuestions');
      queryClient.invalidateQueries({ queryKey: questionKeys.byExercise(exerciseId) });
      queryClient.invalidateQueries({ queryKey: questionKeys.all });
    } else if (drafts.length > 0) {
      // Intentionally empty: nothing to prune when no draft succeeded.
    }
  }, [pdfDrafts, queryClient]);

  // NEW PRODUCT FLOW: Single-save Interactive PDF → immediate Question creation
  const handleCreatePdfImmediate = useCallback(async (draft: PdfExerciseDraft) => {
    if (!exerciseId) throw new Error('Exercise not loaded');
    const exerciseIdNum = exerciseId;
    let createdQuestionId: string | null = null;
    try {
      const questionTitle = `Интерактивный PDF: ${draft.fileName}`.slice(0, 255);
      const questionText = `Интерактивный PDF с ${draft.pageCount} стр. и ${draft.fields.length} полями`;
      const createdQuestion = await questionsApi.create({
        title: questionTitle,
        questionText,
        explanation: '',
        questionType: 'INTERACTIVE_PDF',
        difficultyLevel: 1,
        points: 10,
        exerciseId: exerciseIdNum,
        tagIds: [],
      });
      createdQuestionId = createdQuestion.id;

      const file = new File([draft.pdfBuffer], draft.fileName, { type: 'application/pdf' });
      const doc = await pdfExerciseDocumentApi.createDocument(
        exerciseIdNum,
        file,
        draft.pageCount,
        draft.sourcePageIndices,
        createdQuestion.id,
        undefined,
        draft.pageGeometry ?? null,
      );

      let currentVersion = doc.version;
      if (draft.fields.length > 0) {
        const fieldDtos = buildFieldSaveDtos(draft.fields, new Set());
        const fieldsResult = await pdfExerciseDocumentApi.replaceFields(exerciseIdNum, doc.id, fieldDtos, currentVersion);
        if (fieldsResult.version != null) currentVersion = fieldsResult.version;
        knownServerFieldIdsByDocRef.current.set(doc.id, serverIdSetFromResponse(fieldsResult.fields));
      }
      const draftAnnotations = draft.annotations ?? [];
      if (draftAnnotations.length > 0) {
        const annotationDtos = buildAnnotationSaveDtos(draftAnnotations, new Set());
        const annotationsResult = await pdfExerciseDocumentApi.replaceAnnotations(
          exerciseIdNum, doc.id, annotationDtos, currentVersion,
        );
        if (annotationsResult.version != null) currentVersion = annotationsResult.version;
        const annotationIdMap = buildIdReconciliationMap(annotationDtos, annotationsResult.annotations);
        knownServerAnnotationIdsByDocRef.current.set(doc.id, serverIdSetFromResponse(annotationsResult.annotations));
        lastSavedAnnotationsByDocRef.current.set(
          doc.id,
          serializeAnnotationsForComparison(remapAnnotationIdsInPlace(draftAnnotations, annotationIdMap)),
        );
      } else {
        lastSavedAnnotationsByDocRef.current.set(doc.id, serializeAnnotationsForComparison([]));
      }
      documentVersionsRef.current.set(doc.id, currentVersion);
      // Ensure draft list cleared if this draft was previously in pdfDrafts (legacy path)
      setPdfDrafts((prev) => prev.filter((d) => d.id !== draft.id));
      queryClient.invalidateQueries({ queryKey: ['pdf-exercise-documents', exerciseIdNum] });
      queryClient.invalidateQueries({ queryKey: ['pdf-exercise-documents'] });
      const { questionKeys } = await import('../../questions/hooks/useQuestions');
      queryClient.invalidateQueries({ queryKey: questionKeys.byExercise(exerciseIdNum) });
      queryClient.invalidateQueries({ queryKey: questionKeys.all });
    } catch (err) {
      console.error('Failed to persist PDF as Question (immediate):', err);
      // Atomic cleanup: if question was created but document/fields failed, delete orphan question
      if (createdQuestionId) {
        try {
          await questionsApi.delete(createdQuestionId);
        } catch (cleanupErr) {
          console.warn('Failed to cleanup orphan question', cleanupErr);
        }
        // Invalidate after cleanup
        const { questionKeys } = await import('../../questions/hooks/useQuestions');
        queryClient.invalidateQueries({ queryKey: questionKeys.byExercise(exerciseIdNum) });
        queryClient.invalidateQueries({ queryKey: questionKeys.all });
      }
      const msg = getPdfSaveErrorMessage(err, 'Не удалось сохранить PDF');
      setPdfSaveError(`Не удалось сохранить PDF "${draft.fileName}": ${msg}`);
      throw err;
    }
  }, [exerciseId, queryClient]);

  // Phase 9 M2: Single-save Interactive Image → immediate Question creation.
  // Mirrors handleCreatePdfImmediate; IMAGE documents carry server-side dims.
  const handleCreateImageImmediate = useCallback(async (draft: ImageExerciseDraft) => {
    if (!exerciseId) throw new Error('Exercise not loaded');
    const exerciseIdNum = exerciseId;
    let createdQuestionId: string | null = null;
    try {
      const questionTitle = `Интерактивное изображение: ${draft.fileName}`.slice(0, 255);
      const questionText = `Интерактивное изображение ${draft.imageWidth}×${draft.imageHeight} с ${draft.fields.length} полями`;
      const createdQuestion = await questionsApi.create({
        title: questionTitle,
        questionText,
        explanation: '',
        questionType: 'INTERACTIVE_IMAGE',
        difficultyLevel: 1,
        points: 10,
        exerciseId: exerciseIdNum,
        tagIds: [],
      });
      createdQuestionId = createdQuestion.id;

      const file = new File([draft.imageBuffer], draft.fileName, { type: draft.mimeType });
      const doc = await pdfExerciseDocumentApi.createDocument(
        exerciseIdNum,
        file,
        1,
        null,
        createdQuestion.id,
        'IMAGE',
      );
      let currentVersion = doc.version;

      if (draft.fields.length > 0) {
        const fieldDtos = draft.fields.map((f, idx) => ({
          id: f.id,
          pageIndex: 0,
          sortOrder: idx,
          x: f.rect.x,
          y: f.rect.y,
          width: f.rect.width,
          height: f.rect.height,
          fieldType: formTypeToDtoFieldType(f.type),
          name: f.name,
          required: f.required,
          readOnly: f.readOnly,
          value: f.value == null || f.value === '' ? null : String(f.value),
          fontSize: f.fontSize ?? DEFAULT_PDF_FIELD_FONT_SIZE_PT,
          textColor: f.textColor ?? '#000000',
          correctAnswers: f.correctAnswers && f.correctAnswers.length > 0 ? JSON.stringify(f.correctAnswers) : null,
          caseSensitive: !!f.caseSensitive,
          exactMatch: !!f.exactMatch,
        }));
        const fieldsResult = await pdfExerciseDocumentApi.replaceFields(
          exerciseIdNum, doc.id, fieldDtos, doc.version,
        );
        if (fieldsResult.version != null) currentVersion = fieldsResult.version;
      }
      if (draft.annotations.length > 0) {
        const annotationDtos = draft.annotations.map((a, idx) => ({
          id: a.id,
          pageIndex: 0,
          sortOrder: idx,
          type: a.type,
          color: a.color,
          opacity: a.opacity,
          width: a.width ?? null,
          points: a.points ? JSON.stringify(a.points) : null,
          rects: a.rects ? JSON.stringify(a.rects) : null,
        }));
        const annotationsResult = await pdfExerciseDocumentApi.replaceAnnotations(
          exerciseIdNum, doc.id, annotationDtos, currentVersion,
        );
        if (annotationsResult.version != null) currentVersion = annotationsResult.version;
      }
      documentVersionsRef.current.set(doc.id, currentVersion);
      setImageDrafts((prev) => prev.filter((d) => d.id !== draft.id));
      queryClient.invalidateQueries({ queryKey: ['pdf-exercise-documents', exerciseIdNum] });
      queryClient.invalidateQueries({ queryKey: ['pdf-exercise-documents'] });
      const { questionKeys } = await import('../../questions/hooks/useQuestions');
      queryClient.invalidateQueries({ queryKey: questionKeys.byExercise(exerciseIdNum) });
      queryClient.invalidateQueries({ queryKey: questionKeys.all });
    } catch (err) {
      console.error('Failed to persist Image as Question (immediate):', err);
      if (createdQuestionId) {
        try {
          await questionsApi.delete(createdQuestionId);
        } catch (cleanupErr) {
          console.warn('Failed to cleanup orphan question', cleanupErr);
        }
        const { questionKeys } = await import('../../questions/hooks/useQuestions');
        queryClient.invalidateQueries({ queryKey: questionKeys.byExercise(exerciseIdNum) });
        queryClient.invalidateQueries({ queryKey: questionKeys.all });
      }
      const msg = getPdfSaveErrorMessage(err, 'Не удалось сохранить изображение');
      setPdfSaveError(`Не удалось сохранить изображение "${draft.fileName}": ${msg}`);
      throw err;
    }
  }, [exerciseId, queryClient]);

  const handleUpdatePersistedPdf = useCallback(async (
    documentId: string,
    fields: import('../../../pdf-form/model/types').PdfExerciseField[],
    sourcePageIndices: number[] | null,
    expectedVersion?: number | null,
    annotations: PdfAnnotation[] = [],
  ): Promise<PdfExistingSaveResult> => {
    if (!exerciseId) return {};
    const previous = pdfSaveChainsRef.current.get(documentId) ?? Promise.resolve();
    const run = previous.catch(() => {}).then(async (): Promise<PdfExistingSaveResult> => {
      let currentVersion: number | null =
        expectedVersion ?? documentVersionsRef.current.get(documentId) ?? null;
      try {
        const currentDoc = persistedPdfDocuments?.find((d) => d.id === documentId);

        // Strict order step 1: structural changes (source indices) before fields/annotations.
        const baselineIndices = lastSavedSourcePageIndicesByDocRef.current.has(documentId)
          ? lastSavedSourcePageIndicesByDocRef.current.get(documentId)
          : (currentDoc?.sourcePageIndices ?? null);
        if (sourcePageIndices !== null && JSON.stringify(baselineIndices) !== JSON.stringify(sourcePageIndices)) {
          const updatedDoc = await pdfExerciseDocumentApi.updateSourcePageIndices(
            exerciseId, documentId, sourcePageIndices,
          );
          currentVersion = updatedDoc.version;
          documentVersionsRef.current.set(documentId, updatedDoc.version);
          lastSavedSourcePageIndicesByDocRef.current.set(documentId, [...sourcePageIndices]);
        } else if (!lastSavedSourcePageIndicesByDocRef.current.has(documentId)) {
          lastSavedSourcePageIndicesByDocRef.current.set(
            documentId,
            sourcePageIndices === null ? null : [...sourcePageIndices],
          );
        }

        // Strict order step 2: replaceFields with expectedVersion, update version from ETag.
        let knownFields = knownServerFieldIdsByDocRef.current.get(documentId);
        if (!knownFields) {
          knownFields = new Set((currentDoc?.fields ?? []).map((f) => f.id));
          knownServerFieldIdsByDocRef.current.set(documentId, knownFields);
        }
        const fieldDtos = buildFieldSaveDtos(fields, knownFields);
        const fieldsResult = await pdfExerciseDocumentApi.replaceFields(
          exerciseId, documentId, fieldDtos, currentVersion,
        );
        if (fieldsResult.version != null) currentVersion = fieldsResult.version;
        const fieldIdMap = buildIdReconciliationMap(fieldDtos, fieldsResult.fields);
        knownServerFieldIdsByDocRef.current.set(documentId, serverIdSetFromResponse(fieldsResult.fields));
        const savedFieldsForResult: PdfExerciseFieldDto[] = fieldsResult.fields;

        // Strict order step 3: replaceAnnotations only when changed relative to loaded/last saved.
        let knownAnnotations = knownServerAnnotationIdsByDocRef.current.get(documentId);
        if (!knownAnnotations) {
          knownAnnotations = new Set((currentDoc?.annotations ?? []).map((a) => a.id));
          knownServerAnnotationIdsByDocRef.current.set(documentId, knownAnnotations);
        }
        if (!lastSavedAnnotationsByDocRef.current.has(documentId)) {
          lastSavedAnnotationsByDocRef.current.set(
            documentId,
            serializeAnnotationsForComparison(dtoToPdfAnnotations(currentDoc?.annotations ?? [])),
          );
        }
        const baselineAnnotationsKey = lastSavedAnnotationsByDocRef.current.get(documentId)
          ?? serializeAnnotationsForComparison([]);
        const nextAnnotationsKey = serializeAnnotationsForComparison(annotations);
        let annotationIdMap: Record<string, string> | undefined;
        let savedAnnotations: PdfExerciseAnnotationDto[] | undefined;
        if (nextAnnotationsKey !== baselineAnnotationsKey) {
          const annotationDtos = buildAnnotationSaveDtos(annotations, knownAnnotations);
          const annotationsResult = await pdfExerciseDocumentApi.replaceAnnotations(
            exerciseId, documentId, annotationDtos, currentVersion,
          );
          if (annotationsResult.version != null) currentVersion = annotationsResult.version;
          annotationIdMap = buildIdReconciliationMap(annotationDtos, annotationsResult.annotations);
          savedAnnotations = annotationsResult.annotations;
          knownServerAnnotationIdsByDocRef.current.set(
            documentId, serverIdSetFromResponse(annotationsResult.annotations),
          );
          const reconciledAnnotations = Object.keys(annotationIdMap).length > 0
            ? remapAnnotationIdsInPlace(annotations, annotationIdMap)
            : annotations;
          lastSavedAnnotationsByDocRef.current.set(
            documentId, serializeAnnotationsForComparison(reconciledAnnotations),
          );
        }

        if (currentVersion != null) documentVersionsRef.current.set(documentId, currentVersion);
        queryClient.invalidateQueries({ queryKey: ['pdf-exercise-documents', exerciseId] });
        return {
          version: currentVersion ?? undefined,
          fieldIdMap,
          annotationIdMap,
          savedFields: savedFieldsForResult,
          savedAnnotations,
        };
      } catch (err) {
        const message = getPdfSaveErrorMessage(err, 'Не удалось сохранить PDF-документ');
        setPdfSaveError(message);
        if (currentVersion != null && err && typeof err === 'object') {
          (err as { currentVersion?: number }).currentVersion = currentVersion;
        }
        console.error('Failed to update persisted PDF:', err instanceof Error ? err.message : err);
        throw err;
      }
    });
    pdfSaveChainsRef.current.set(documentId, run.catch(() => {}));
    return run;
  }, [exerciseId, persistedPdfDocuments, queryClient]);

  // Phase 9 M2: fields-only update for a persisted IMAGE document
  // (binary replacement happens inside ImageQuestionComposer).
  // Annotations travel alongside when the composer supplies them.
  const handleUpdatePersistedImage = useCallback(async (
    documentId: string,
    fields: import('../../../pdf-form/model/types').PdfExerciseField[],
    annotations: import('../../../pdf-form/model/annotationTypes').PdfAnnotation[] = [],
    expectedVersion?: number | null,
  ) => {
    if (!exerciseId) return;
    let currentVersion: number | null =
      expectedVersion
      ?? documentVersionsRef.current.get(documentId)
      ?? persistedPdfDocuments?.find((d) => d.id === documentId)?.version
      ?? null;
    try {
      const fieldDtos = fields.map((f, idx) => ({
        id: f.id,
        pageIndex: 0,
        sortOrder: idx,
        x: f.rect.x,
        y: f.rect.y,
        width: f.rect.width,
        height: f.rect.height,
        fieldType: formTypeToDtoFieldType(f.type),
        name: f.name,
        required: f.required,
        readOnly: f.readOnly,
        value: f.value == null || f.value === '' ? null : String(f.value),
        fontSize: f.fontSize ?? DEFAULT_PDF_FIELD_FONT_SIZE_PT,
        textColor: f.textColor ?? '#000000',
        correctAnswers: f.correctAnswers && f.correctAnswers.length > 0 ? JSON.stringify(f.correctAnswers) : null,
        caseSensitive: !!f.caseSensitive,
        exactMatch: !!f.exactMatch,
      }));
      let fieldsResult;
      try {
        fieldsResult = await pdfExerciseDocumentApi.replaceFields(
          exerciseId, documentId, fieldDtos, currentVersion,
        );
      } catch (err) {
        if (err && typeof err === 'object') {
          (err as { currentVersion?: number | null }).currentVersion = currentVersion;
        }
        throw err;
      }
      if (fieldsResult.version != null) {
        currentVersion = fieldsResult.version;
        documentVersionsRef.current.set(documentId, fieldsResult.version);
      }
      const annotationDtos = annotations.map((a, idx) => ({
        id: a.id,
        pageIndex: 0,
        sortOrder: idx,
        type: a.type,
        color: a.color,
        opacity: a.opacity,
        width: a.width ?? null,
        points: a.points ? JSON.stringify(a.points) : null,
        rects: a.rects ? JSON.stringify(a.rects) : null,
      }));
      let annotationsResult;
      try {
        annotationsResult = await pdfExerciseDocumentApi.replaceAnnotations(
          exerciseId, documentId, annotationDtos, currentVersion,
        );
      } catch (err) {
        if (err && typeof err === 'object') {
          (err as { currentVersion?: number | null }).currentVersion = currentVersion;
        }
        throw err;
      }
      if (annotationsResult.version != null) {
        currentVersion = annotationsResult.version;
        documentVersionsRef.current.set(documentId, annotationsResult.version);
      }
      queryClient.invalidateQueries({ queryKey: ['pdf-exercise-documents', exerciseId] });
    } catch (err) {
      const message = getPdfSaveErrorMessage(err, 'Не удалось сохранить изображение');
      setPdfSaveError(message);
      console.error('Failed to update persisted image:', err instanceof Error ? err.message : err);
      throw err;
    }
  }, [exerciseId, persistedPdfDocuments, queryClient]);

  const handleStartEditTitle = useCallback((e: React.MouseEvent, doc: PdfExerciseDocumentDto) => {
    e.stopPropagation();
    if (selectionMode) return;
    setEditingTitleDocId(doc.id);
    setEditingTitleValue(doc.title ?? '');
  }, [selectionMode]);

  const handleCancelEditTitle = useCallback(() => {
    setEditingTitleDocId(null);
    setEditingTitleValue('');
  }, []);

  const handleSaveTitle = useCallback(async (docId: string) => {
    const trimmed = editingTitleValue.trim();
    if (!trimmed) {
      setPdfSaveError('Название не может быть пустым');
      return;
    }
    if (trimmed.length > 255) {
      setPdfSaveError('Название должно быть не более 255 символов');
      return;
    }
    const doc = persistedPdfDocuments?.find((d) => d.id === docId);
    if (!doc) return;
    if (trimmed === doc.title) {
      setEditingTitleDocId(null);
      return;
    }
    if (titlePendingId) return;
    setTitlePendingId(docId);
    try {
      await updatePdfTitleMutation.mutateAsync({ documentId: docId, title: trimmed });
      setEditingTitleDocId(null);
      setEditingTitleValue('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setPdfSaveError(msg || 'Ошибка сохранения названия');
    } finally {
      setTitlePendingId(null);
    }
  }, [editingTitleValue, persistedPdfDocuments, titlePendingId, updatePdfTitleMutation]);

  const handleStartEditQuestionTitle = useCallback((e: React.MouseEvent, question: QuestionResponse) => {
    e.stopPropagation();
    if (selectionMode) return;
    const cv = question.currentVersion;
    if (!cv) return;
    setEditingQuestionTitleId(question.id);
    setEditingQuestionTitleValue(cv.title ?? '');
  }, [selectionMode]);

  const handleCancelEditQuestionTitle = useCallback(() => {
    setEditingQuestionTitleId(null);
    setEditingQuestionTitleValue('');
  }, []);

  const handleSaveQuestionTitle = useCallback(async (questionId: string) => {
    const trimmed = editingQuestionTitleValue.trim();
    if (!trimmed) {
      setPdfSaveError('Название не может быть пустым');
      return;
    }
    if (trimmed.length > 255) {
      setPdfSaveError('Название должно быть не более 255 символов');
      return;
    }
    const question = questions?.find((q) => q.id === questionId);
    const cv = question?.currentVersion;
    if (!question || !cv) return;
    if (trimmed === cv.title) {
      setEditingQuestionTitleId(null);
      return;
    }
    if (questionTitlePendingId) return;
    // Only DRAFT versions can be edited directly; for other statuses show error
    if (cv.status !== 'DRAFT') {
      setPdfSaveError('Только черновик можно редактировать. Создайте новую версию.');
      return;
    }
    // Prevent saving corrupted questionText (empty or auto-generated "Вопрос N")
    // This can happen when a question was saved with empty canvas in the composer.
    // The fix requires restoring the condition in the QuestionComposer first.
    const isAutoTitle = /^Вопрос \d+$/.test(cv.questionText ?? '');
    if (!cv.questionText?.trim() || isAutoTitle) {
      setPdfSaveError('Условие задания отсутствует или повреждено. Откройте редактор вопроса и добавьте условие на холст перед переименованием.');
      return;
    }
    setQuestionTitlePendingId(questionId);
    try {
      await updateQuestionTitleMutation.mutateAsync({
        questionId,
        versionId: cv.id,
        data: {
          title: trimmed,
          questionText: cv.questionText,
          explanation: cv.explanation,
          questionType: cv.questionType,
          difficultyLevel: cv.difficultyLevel,
          points: cv.points,
          xpReward: cv.xpReward ?? undefined,
          subjectId: cv.subjectId ?? undefined,
          topicId: cv.topicId ?? undefined,
          chapterId: cv.chapterId ?? undefined,
          tagIds: cv.tags.map((t) => t.id),
          options: cv.options.map((o) => ({ id: o.id, text: o.text, correct: o.correct, orderNumber: o.orderNumber })),
          content: cv.content ?? undefined,
          answerFeedbackMode: cv.answerFeedbackMode,
          expectedVersion: cv.version,
        },
      });
      setEditingQuestionTitleId(null);
      setEditingQuestionTitleValue('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setPdfSaveError(msg || 'Ошибка сохранения названия вопроса');
    } finally {
      setQuestionTitlePendingId(null);
    }
  }, [editingQuestionTitleValue, questions, questionTitlePendingId, updateQuestionTitleMutation]);

  const isExerciseFieldsDirty = useMemo(() => {
    if (isCreateMode) return false;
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

  const handleCreate = useCallback(async () => {
    if (!title.trim()) {
      setIsBasicInfoExpanded(true);
      return;
    }
    justSavedRef.current = true;
    // Capture drafts snapshot before async navigation may unmount
    const draftsToPersist = [...pdfDrafts];
    try {
      const created = await createExercise.mutateAsync({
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
      });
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
      if (draftsToPersist.length > 0) {
        await persistPdfDrafts(created.id, draftsToPersist);
      }
      navigate(contentExerciseEditRoute(created.id), { replace: true });
    } catch {
      justSavedRef.current = false;
    }
  }, [title, description, exerciseType, estimatedTimeMinutes, subjectId, purpose, language, visibilityScope, gradeIds, topicIds, tagIds, totalPoints, createExercise, navigate, pdfDrafts, persistPdfDrafts]);

  const handleSave = useCallback(async () => {
    if (!exercise) return;
    setConflictError(null);
    setPdfSaveError(null);
    const draftsToPersist = [...pdfDrafts];
    const needsExerciseUpdate = isExerciseFieldsDirty;

    // If nothing to do (should not happen due to disabled button, but guard)
    if (!needsExerciseUpdate && draftsToPersist.length === 0) return;

    // 1) Update exercise fields if dirty
    if (needsExerciseUpdate) {
      try {
        await updateExercise.mutateAsync({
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
        });
      } catch (error: unknown) {
        const err = error as Error & { status?: number };
        if (err.status === 409) {
          setConflictError('Упражнение было изменено в другой сессии. Обновите страницу, чтобы загрузить актуальную версию.');
          setIsBasicInfoExpanded(true);
        }
        // Do NOT clear drafts if exercise update failed – keep them for retry
        return;
      }
    }

    // 2) Persist PDF drafts (even if exercise was not dirty, we still need to run this)
    if (draftsToPersist.length > 0) {
      await persistPdfDrafts(exercise.id, draftsToPersist);
    }
  }, [exercise, title, description, exerciseType, estimatedTimeMinutes, subjectId, purpose, language, visibilityScope, gradeIds, topicIds, tagIds, totalPoints, programId, updateExercise, pdfDrafts, isExerciseFieldsDirty, persistPdfDrafts]);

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
      // Очистить selection / закрыть composer если удалён открытый вопрос
      setFocusedQuestionId((prev) => (prev === question.id ? null : prev));
      if (editingQuestionId === question.id) {
        // /content/exercises/:exerciseId/edit?question=... -> /content/exercises/:exerciseId/edit
        if (exerciseId != null) {
          navigate(contentExerciseEditRoute(exerciseId), { replace: true });
        } else {
          setSearchParams({}, { replace: true });
        }
      }
    } catch {
      // Error handled by mutation's onError
    }
  }, [deleteQuestion, editingQuestionId, exerciseId, navigate, setSearchParams]);

  // ── Delete via keyboard (Delete / Backspace) for selected Question ──
  useEffect(() => {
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
      // TEXT_BOX owns Delete while armed (PdfTextAnnotationLayer capture
      // interception deletes the box + stops propagation). This guard covers
      // the cases the layer cannot (listener not registered: disabled layer,
      // no local selection, unmount race) — priority TEXT_BOX > QUESTION, so
      // a selected TEXT_BOX never opens the "Удалить вопрос" confirm.
      if (hasArmedTextBoxDelete()) return;
      // A selected form FIELD in DESIGN owns Delete the same way
      // (PdfFieldWidget / ImagePage delete the field). Priority
      // FIELD DELETE > QUESTION DELETE, so deleting a selected field never
      // opens the "Удалить вопрос" confirm.
      if (hasArmedFieldDelete()) return;
      if (selectionMode) return; // multi-select режим имеет свою логику
      const targetId = focusedQuestionId ?? editingQuestionId;
      if (!targetId) return;
      const q = questions?.find((qq) => qq.id === targetId);
      if (!q) return;
      // Не удалять если QuestionComposer открыт в редактировании поля — editable уже отсеян
      e.preventDefault();
      if (!window.confirm(`Удалить вопрос "${q?.currentVersion?.title || q.id}"?`)) return;
      void (async () => {
        try {
          await deleteQuestion.mutateAsync(targetId);
          setFocusedQuestionId((prev) => (prev === targetId ? null : prev));
          if (editingQuestionId === targetId) {
            if (exerciseId != null) {
              navigate(contentExerciseEditRoute(exerciseId), { replace: true });
            } else {
              setSearchParams({}, { replace: true });
            }
          }
        } catch {
          // Error handled by mutation's onError.
        }
      })();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [focusedQuestionId, editingQuestionId, questions, selectionMode, deleteQuestion, exerciseId, navigate, setSearchParams]);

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

            <Tooltip title="Режим заполнения — предпросмотр решения">
              <IconButton
                size="small"
                onClick={() => setSolverOpen(true)}
              >
                <QuestionAnswerIcon fontSize="small" />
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
                <Box sx={{ display: 'flex', gap: 1 }}>
                  <Button
                    size="small"
                    variant="contained"
                    startIcon={<AddIcon />}
                    endIcon={<ArrowDropDownIcon />}
                    onClick={(e) => setAddMenuAnchor(e.currentTarget)}
                    sx={{ flexShrink: 0, minHeight: 28, px: 1.75 }}
                  >
                    Добавить
                  </Button>
                  <Menu
                    anchorEl={addMenuAnchor}
                    open={Boolean(addMenuAnchor)}
                    onClose={() => setAddMenuAnchor(null)}
                  >
                    <MenuItem
                      onClick={() => {
                        setAddMenuAnchor(null);
                        handleOpenCreateQuestion();
                      }}
                    >
                      <ListItemIcon>
                        <QuestionAnswerIcon fontSize="small" />
                      </ListItemIcon>
                      <ListItemText primary="Обычный вопрос" secondary="Стандартные типы вопросов" />
                    </MenuItem>
                    <MenuItem
                      onClick={() => {
                        setAddMenuAnchor(null);
                        setEditingPdfDocumentId(null);
                        setPdfComposerOpen(true);
                      }}
                    >
                      <ListItemIcon>
                        <PictureAsPdfIcon fontSize="small" color="error" />
                      </ListItemIcon>
                      <ListItemText primary="Интерактивный PDF" secondary="Рабочий лист с полями" />
                    </MenuItem>
                    <MenuItem
                      onClick={() => {
                        setAddMenuAnchor(null);
                        setEditingImageDocumentId(null);
                        setImageComposerOpen(true);
                      }}
                    >
                      <ListItemIcon>
                        <ImageIcon fontSize="small" color="primary" />
                      </ListItemIcon>
                      <ListItemText primary="Интерактивное изображение" secondary="Картинка с полями (PNG, JPEG, WebP)" />
                    </MenuItem>
                  </Menu>
                </Box>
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
                      const isPdfQuestion = cv?.questionType === 'INTERACTIVE_PDF';
                      const isImageQuestion = cv?.questionType === 'INTERACTIVE_IMAGE';
                      const linkedDoc = (isPdfQuestion || isImageQuestion) ? pdfDocumentsByQuestionId.get(q.id) ?? null : null;
                      const isFocused = !selectionMode && focusedQuestionId === q.id;
                      return (
                        <Box
                          key={q.id}
                          tabIndex={selectionMode ? -1 : 0}
                          onFocus={() => {
                            if (!selectionMode) setFocusedQuestionId(q.id);
                          }}
                          sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 1.5,
                            p: 1.5,
                            borderBottom: idx < questions.length - 1 ? '1px solid' : 'none',
                            borderColor: 'divider',
                            borderLeft: isFocused ? '3px solid' : '3px solid transparent',
                            borderLeftColor: isFocused ? 'primary.main' : 'transparent',
                            bgcolor: selectionMode && isSelected ? 'action.selected' : isFocused ? 'action.hover' : undefined,
                            outline: 'none',
                            '&:hover': { bgcolor: 'action.hover' },
                            '&:focus-visible': { borderLeftColor: 'primary.main', bgcolor: 'action.hover' },
                            cursor: 'pointer',
                          }}
                          onClick={() => {
                            if (selectionMode) {
                              toggleQuestionSelection(q.id);
                              return;
                            }
                            setFocusedQuestionId(q.id);
                            if (isImageQuestion) {
                              // Open image editor for linked document
                              if (linkedDoc) {
                                setEditingImageDocumentId(linkedDoc.id);
                              } else {
                                setEditingImageDocumentId(null);
                              }
                              setImageComposerOpen(true);
                            } else if (isPdfQuestion) {
                              // Open PDF editor for linked document
                              if (linkedDoc) {
                                setEditingPdfDocumentId(linkedDoc.id);
                              } else {
                                // Fallback: no doc yet (should not happen after save)
                                setEditingPdfDocumentId(null);
                              }
                              setPdfComposerOpen(true);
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
                          {isPdfQuestion && (
                            <PictureAsPdfIcon color="error" sx={{ fontSize: 20, flexShrink: 0 }} />
                          )}
                          {isImageQuestion && (
                            <ImageIcon color="primary" sx={{ fontSize: 20, flexShrink: 0 }} />
                          )}
                           <Box sx={{ flex: 1, minWidth: 0 }}>
                             {isPdfQuestion ? (
                              editingQuestionTitleId === q.id ? (
                                <TextField
                                  size="small"
                                  value={editingQuestionTitleValue}
                                  onChange={(e) => setEditingQuestionTitleValue(e.target.value)}
                                  onClick={(e) => e.stopPropagation()}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      void handleSaveQuestionTitle(q.id);
                                    } else if (e.key === 'Escape') {
                                      e.preventDefault();
                                      handleCancelEditQuestionTitle();
                                    }
                                  }}
                                  onBlur={() => {
                                    if (editingQuestionTitleId === q.id && !questionTitlePendingId) {
                                      void handleSaveQuestionTitle(q.id);
                                    }
                                  }}
                                  autoFocus
                                  disabled={questionTitlePendingId === q.id}
                                  fullWidth
                                  variant="outlined"
                                  placeholder="Название вопроса"
                                  inputProps={{ maxLength: 255 }}
                                  sx={{
                                    '& .MuiInputBase-input': { py: 0.5, fontSize: '0.875rem', fontWeight: 500 },
                                  }}
                                />
                              ) : (
                                <Typography
                                  variant="body2"
                                  sx={{
                                    fontWeight: 500,
                                    cursor: selectionMode ? 'pointer' : 'text',
                                    '&:hover': selectionMode ? {} : { bgcolor: 'action.hover', borderRadius: 0.5, px: 0.5, mx: -0.5 },
                                  }}
                                  onClick={(e) => handleStartEditQuestionTitle(e, q)}
                                  title="Нажмите чтобы редактировать название вопроса"
                                >
                                  {cv?.title || 'Без названия'}
                                </Typography>
                              )
                            ) : (
                              <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                {cv?.title || 'Без названия'}
                              </Typography>
                            )}
                            <Box sx={{ display: 'flex', gap: 0.5, mt: 0.5, flexWrap: 'wrap' }}>
                              {cv && (
                                <Chip
                                  label={QUESTION_TYPE_LABELS[cv.questionType as keyof typeof QUESTION_TYPE_LABELS] ?? cv.questionType}
                                  size="small"
                                  variant="outlined"
                                  sx={{ height: 20 }}
                                />
                              )}
                              {isImageQuestion ? (
                                linkedDoc ? (
                                  <Chip
                                    label={`${linkedDoc.imageWidth ?? '?'}×${linkedDoc.imageHeight ?? '?'} • ${linkedDoc.fields.length} полей`}
                                    size="small"
                                    variant="outlined"
                                    color="info"
                                    sx={{ height: 20 }}
                                  />
                                ) : (
                                  <Chip
                                    label="Интерактивное изображение • загрузка..."
                                    size="small"
                                    variant="outlined"
                                    color="info"
                                    sx={{ height: 20 }}
                                  />
                                )
                              ) : isPdfQuestion ? (
                                linkedDoc?.isDeleted === true ? (
                                  // State 2: Soft-deleted document
                                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.25, mt: 0.5, minWidth: 0, width: '100%' }}>
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', minWidth: 0 }}>
                                      <Chip
                                        label="Файл удалён"
                                        size="small"
                                        variant="outlined"
                                        color="error"
                                        sx={{ height: 20, bgcolor: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', borderColor: 'rgba(239, 68, 68, 0.3)', fontWeight: 600, flexShrink: 0 }}
                                      />
                                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 500, minWidth: 0, wordBreak: 'break-word' }}>
                                        Причина: <Box component="span" sx={{ color: 'text.primary' }}>{getDeletionReasonLabel(linkedDoc.deletionReason, linkedDoc.deletionExplanation)}</Box>
                                      </Typography>
                                    </Box>
                                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 500, minWidth: 0, wordBreak: 'break-word' }}>
                                      Удалил: <strong><Box component="span" sx={{ color: 'text.primary' }}>{linkedDoc.deletedByName || 'Системный администратор'}</Box></strong>
                                    </Typography>
                                    {linkedDoc.deletedAt && (
                                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 500, minWidth: 0, wordBreak: 'break-word' }}>
                                        Дата: <Box component="span" sx={{ color: 'text.primary' }}>{formatDateTime(linkedDoc.deletedAt)}</Box>
                                      </Typography>
                                    )}
                                  </Box>
                                ) : linkedDoc ? (
                                  // State 1: Active document
                                  <>
                                    <Chip
                                      label={`${linkedDoc.sourcePageIndices ? linkedDoc.sourcePageIndices.length : linkedDoc.pageCount} стр. • ${linkedDoc.fields.length} полей`}
                                      size="small"
                                      variant="outlined"
                                      color="info"
                                      sx={{ height: 20 }}
                                    />
                                    <Chip
                                      label={`${linkedDoc.pageCount} стр. всего`}
                                      size="small"
                                      variant="outlined"
                                      sx={{ height: 20 }}
                                    />
                                  </>
                                ) : (
                                  // State 3: Missing/orphan document
                                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.5, flexWrap: 'wrap' }}>
                                    <Chip
                                      label="Файл удален"
                                      size="small"
                                      variant="outlined"
                                      color="error"
                                      sx={{ height: 20, bgcolor: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', borderColor: 'rgba(239, 68, 68, 0.3)', fontWeight: 600 }}
                                    />
                                    <Typography variant="caption" color="error" sx={{ fontWeight: 500 }}>
                                      Удалил: <strong>{(q.currentVersion as Record<string, unknown> | null | undefined)?.deletedByName as string | null || 'Системный администратор'}</strong>
                                      {' • '}
                                      Причина: <span>{getDeletionReasonLabel(
                                        (q.currentVersion as Record<string, unknown> | null | undefined)?.deletionReason as string | null | undefined,
                                        (q.currentVersion as Record<string, unknown> | null | undefined)?.deletionExplanation as string | null | undefined
                                      )}</span>
                                    </Typography>
                                  </Box>
                                )
                              ) : (
                                <>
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
                                </>
                              )}
                            </Box>
                          </Box>
                          {!selectionMode && (
                            <Tooltip title="Удалить задание">
                              <IconButton
                                size="small"
                                aria-label="Удалить задание"
                                onClick={(e) => handleDeleteClick(e, q)}
                                color="error"
                              >
                                <DeleteIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                        </Box>
                      );
                    })}
                  </Box>
                )}
              </Box>
            </Card>
          )}

          {/* Section 2b: Exercise-level Audio sidecar (Phase 6.2). Exercise has
              no Canvas and audio is not a Question element: this section owns
              upload/playback/rename/replace/reorder/delete of
              ExerciseAudioDocuments and never touches question state,
              content_json, PDF/IMAGE sidecars, solver wiring or metadata. */}
          {!isCreateMode && exercise && (
            <ExerciseAudioSection
              exerciseId={exercise.id}
              canView={hasPermission(PermissionCode.EXERCISE_VIEW)}
              canEdit={hasPermission(PermissionCode.EXERCISE_EDIT)}
            />
          )}

          {((orphanPdfDocuments.length > 0) || pdfDrafts.length > 0 || imageDrafts.length > 0) && (
            <Box sx={{ mt: 3 }}>
              <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1, fontWeight: 600 }}>
                Интерактивные PDF-материалы {pdfDrafts.length > 0 ? `(${orphanPdfDocuments.length + pdfDrafts.length})` : orphanPdfDocuments.length > 0 ? `(legacy ${orphanPdfDocuments.length})` : ''}
                {imageDrafts.length > 0 ? ` • Изображения (${imageDrafts.length})` : ''}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ mb: 1, display: 'block' }}>
                Черновики и не связанные legacy-документы. Сохранённые PDF теперь отображаются как вопросы выше.
              </Typography>
              {/* Orphan persisted documents (legacy, questionId == null) — only for legacy */}
              {orphanPdfDocuments.map((doc) => (
                <Card key={doc.id} sx={{ mb: 1.5, border: '1px solid #e2e8f0', bgcolor: '#ffffff' }}>
                  <CardContent sx={{ display: 'flex', alignItems: 'center', py: 1.5, '&:last-child': { pb: 1.5 } }}>
                    <PictureAsPdfIcon color="error" sx={{ mr: 2, fontSize: 32 }} />
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      {editingTitleDocId === doc.id ? (
                        <TextField
                          size="small"
                          value={editingTitleValue}
                          onChange={(e) => setEditingTitleValue(e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleSaveTitle(doc.id);
                            } else if (e.key === 'Escape') {
                              e.preventDefault();
                              handleCancelEditTitle();
                            }
                          }}
                          onBlur={() => {
                            if (editingTitleDocId === doc.id && !titlePendingId) {
                              void handleSaveTitle(doc.id);
                            }
                          }}
                          autoFocus
                          disabled={titlePendingId === doc.id}
                          fullWidth
                          variant="outlined"
                          placeholder="Название документа"
                          inputProps={{ maxLength: 255 }}
                          sx={{ '& .MuiInputBase-input': { py: 0.5, fontSize: '0.875rem', fontWeight: 600 } }}
                        />
                      ) : (
                        <Typography
                          variant="subtitle2"
                          fontWeight={600}
                          sx={{ cursor: 'text', '&:hover': { bgcolor: 'action.hover', borderRadius: 0.5, px: 0.5, mx: -0.5 } }}
                          onClick={(e) => handleStartEditTitle(e, doc)}
                          title="Нажмите чтобы редактировать"
                        >
                          {doc.title || 'Без названия'}
                        </Typography>
                      )}
                      <Typography variant="caption" color="text.secondary">
                        {doc.sourcePageIndices != null && doc.sourcePageIndices.length !== doc.pageCount
                          ? `Страниц: ${doc.sourcePageIndices.length} из ${doc.pageCount} • Интерактивных полей: ${doc.fields.length}`
                          : `Страниц: ${doc.pageCount} • Интерактивных полей: ${doc.fields.length}`
                        }
                      </Typography>
                    </Box>
                    <Chip label="Legacy" size="small" color="warning" variant="outlined" sx={{ mr: 1 }} />
                    <Button size="small" variant="outlined" onClick={() => { setEditingPdfDocumentId(doc.id); setPdfComposerOpen(true); }}>
                      Открыть
                    </Button>
                  </CardContent>
                </Card>
              ))}
              {pdfDrafts.map((draft) => (
                <Card key={draft.id} sx={{ mb: 1.5, border: '1px solid #e2e8f0', bgcolor: '#fff3e0' }}>
                  <CardContent sx={{ display: 'flex', alignItems: 'center', py: 1.5, '&:last-child': { pb: 1.5 } }}>
                    <PictureAsPdfIcon color="error" sx={{ mr: 2, fontSize: 32 }} />
                    <Box sx={{ flex: 1 }}>
                      <Typography variant="subtitle2" fontWeight={600}>
                        {draft.fileName} (не сохранено)
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {draft.sourcePageIndices != null
                          ? `Страниц: ${draft.sourcePageIndices.length} из ${draft.pageCount} • Интерактивных полей: ${draft.fields.length}`
                          : `Страниц: ${draft.pageCount} • Интерактивных полей: ${draft.fields.length}`
                        }
                      </Typography>
                    </Box>
                    <Chip label="PDF Черновик" size="small" color="warning" variant="outlined" />
                  </CardContent>
                </Card>
              ))}
              {imageDrafts.map((draft) => (
                <Card key={draft.id} sx={{ mb: 1.5, border: '1px solid #e2e8f0', bgcolor: '#e8f5e9' }}>
                  <CardContent sx={{ display: 'flex', alignItems: 'center', py: 1.5, '&:last-child': { pb: 1.5 } }}>
                    <ImageIcon color="primary" sx={{ mr: 2, fontSize: 32 }} />
                    <Box sx={{ flex: 1 }}>
                      <Typography variant="subtitle2" fontWeight={600}>
                        {draft.fileName} (не сохранено)
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {`Изображение: ${draft.imageWidth}×${draft.imageHeight} • Интерактивных полей: ${draft.fields.length}`}
                      </Typography>
                    </Box>
                    <Chip label="Изображение Черновик" size="small" color="warning" variant="outlined" />
                  </CardContent>
                </Card>
              ))}
            </Box>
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

      {pdfComposerOpen && exerciseId != null && (
        <PdfQuestionComposer
          open={pdfComposerOpen}
          exerciseId={exerciseId}
          existingDocument={editingPdfDocument}
          onClose={() => { setPdfComposerOpen(false); setEditingPdfDocumentId(null); }}
          onSaveDraft={async (draft) => {
            await handleCreatePdfImmediate(draft);
          }}
          onSaveExisting={async (docId, fields, sourcePageIndices, expectedVersion, annotations) => {
            const result = await handleUpdatePersistedPdf(
              docId, fields, sourcePageIndices, expectedVersion, annotations ?? [],
            );
            setPdfComposerOpen(false);
            setEditingPdfDocumentId(null);
            return result;
          }}
        />
      )}

      {imageComposerOpen && exerciseId != null && (
        <ImageQuestionComposer
          open={imageComposerOpen}
          exerciseId={exerciseId}
          existingDocument={editingImageDocument}
          onClose={() => { setImageComposerOpen(false); setEditingImageDocumentId(null); }}
          onSaveDraft={async (draft) => {
            await handleCreateImageImmediate(draft);
          }}
          onSaveExisting={async (docId, fields, annotations, expectedVersion) => {
            await handleUpdatePersistedImage(docId, fields, annotations, expectedVersion);
            setImageComposerOpen(false);
            setEditingImageDocumentId(null);
          }}
        />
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
      <Snackbar
        open={pdfSaveError != null}
        autoHideDuration={6000}
        onClose={() => setPdfSaveError(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert severity="error" variant="filled" sx={{ borderRadius: 2 }} onClose={() => setPdfSaveError(null)}>
          {pdfSaveError}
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

      {!isCreateMode && exercise && (
        <ExerciseSolverDialog
          open={solverOpen}
          onClose={() => setSolverOpen(false)}
          exerciseId={exercise.id}
          previewOnly={exercise.status !== 'PUBLISHED'}
        />
      )}
    </Box>
  );
};

export default ExerciseEditorPage;
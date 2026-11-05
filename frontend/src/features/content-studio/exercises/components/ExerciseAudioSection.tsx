import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Radio,
  Skeleton,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  Add as AddIcon,
  Audiotrack,
  GraphicEq as AudioIcon,
  ContentCopy as CopyIcon,
  Delete as DeleteIcon,
  DragIndicator as DragIndicatorIcon,
  Edit as EditIcon,
  Link as LinkIcon,
  Upload as UploadIcon,
} from '@mui/icons-material';
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import type { DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { SchoolPointAudioPlayer } from '../../../../shared/audio';
import { ConfirmDialog } from '../../../../shared/design-system/components/ConfirmDialog';
import {
  AUDIO_FILE_ACCEPT,
  audioValidationMessage,
  validateAudioFileMeta,
} from '../../../lesson-editor/blocks/audio/audioValidation';
import type { ExerciseAudioDocumentDto, AvailableAudioAssetDto } from '../api/exerciseAudioDocument.api';
import {
  useCreateExerciseAudio,
  useDeleteExerciseAudio,
  useExerciseAudioDocuments,
  useAttachExerciseAudio,
  useAvailableAudioAssets,
  useReorderExerciseAudio,
  useReplaceExerciseAudioFile,
  useUpdateExerciseAudioTitle,
} from '../hooks/useExerciseAudioDocuments';
import { formatDateTime } from '../../../../shared/utils/date-utils';

export interface ExerciseAudioSectionProps {
  exerciseId: number;
  /** EXERCISE_VIEW — section visibility + playback. */
  canView: boolean;
  /** EXERCISE_EDIT — upload/rename/replace/reorder/delete. Frontend UX only; backend stays authoritative. */
  canEdit: boolean;
}

interface RowError {
  audioId: string | null;
  message: string;
}

function AudioRow({
  audio,
  index,
  canEdit,
  renamePending,
  replacePending,
  deletePending,
  editing,
  draftTitle,
  onStartRename,
  onCancelRename,
  onDraftTitleChange,
  onSaveRename,
  onPickReplaceFile,
  onCopyKey,
  onDelete,
}: {
  audio: ExerciseAudioDocumentDto;
  index: number;
  canEdit: boolean;
  renamePending: boolean;
  replacePending: boolean;
  deletePending: boolean;
  editing: boolean;
  draftTitle: string;
  onStartRename: () => void;
  onCancelRename: () => void;
  onDraftTitleChange: (value: string) => void;
  onSaveRename: () => void;
  onPickReplaceFile: () => void;
  onCopyKey: () => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: audio.id,
    disabled: !canEdit,
  });
  const busy = renamePending || replacePending || deletePending;

  return (
    <Box
      ref={setNodeRef}
      data-testid={`exercise-audio-row-${audio.id}`}
      sx={{
        display: 'flex',
        gap: 1.5,
        p: 1.5,
        borderBottom: '1px solid',
        borderColor: 'divider',
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
        '&:last-child': { borderBottom: 'none' },
      }}
    >
      {canEdit && (
        <Box
          {...attributes}
          {...listeners}
          aria-label={`Переместить аудио ${index + 1}`}
          sx={{
            cursor: 'grab',
            color: 'text.disabled',
            display: 'flex',
            alignItems: 'flex-start',
            pt: 0.5,
            '&:hover': { color: 'text.secondary' },
          }}
        >
          <DragIndicatorIcon fontSize="small" />
        </Box>
      )}
      <Typography variant="caption" color="text.secondary" sx={{ minWidth: 20, fontWeight: 600, pt: 0.75 }}>
        {index + 1}
      </Typography>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        {editing ? (
          <Box sx={{ display: 'flex', gap: 1, mb: 1 }}>
            <TextField
              size="small"
              value={draftTitle}
              onChange={(e) => onDraftTitleChange(e.target.value.slice(0, 255))}
              disabled={renamePending}
              fullWidth
              autoFocus
              placeholder="Название записи"
              inputProps={{ maxLength: 255 }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  onSaveRename();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  onCancelRename();
                }
              }}
            />
            <Button size="small" variant="contained" onClick={onSaveRename} disabled={renamePending}>
              {renamePending ? <CircularProgress size={18} /> : 'OK'}
            </Button>
            <Button size="small" onClick={onCancelRename} disabled={renamePending}>
              Отмена
            </Button>
          </Box>
        ) : (
          <Typography variant="body2" sx={{ fontWeight: 500, mb: 0.5 }}>
            {audio.title || 'Без названия'}
          </Typography>
        )}
        {/* Key includes the storage identity: after replace the old player instance is
            destroyed with its stream URL and a fresh one mounts for the new asset. */}
        <SchoolPointAudioPlayer
          key={`${audio.id}:${audio.assetStorageKey}`}
          assetUuid={audio.assetStorageKey}
          title={undefined}
        />
        {(replacePending || deletePending) && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.5 }}>
            <CircularProgress size={16} />
            <Typography variant="caption" color="text.secondary">
              {replacePending ? 'Замена файла…' : 'Удаление…'}
            </Typography>
          </Box>
        )}
      </Box>
      {canEdit && !editing && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
          <Tooltip title="Переименовать">
            <IconButton size="small" aria-label={`Переименовать аудио ${index + 1}`} onClick={onStartRename} disabled={busy}>
              <EditIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Заменить файл">
            <IconButton size="small" aria-label={`Заменить файл аудио ${index + 1}`} onClick={onPickReplaceFile} disabled={busy}>
              <UploadIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Скопировать ключ ресурса (для привязки в другом упражнении)">
            <IconButton size="small" aria-label={`Скопировать ключ аудио ${index + 1}`} onClick={onCopyKey} disabled={busy}>
              <CopyIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Удалить">
            <IconButton
              size="small"
              color="error"
              aria-label={`Удалить аудио ${index + 1}`}
              onClick={onDelete}
              disabled={busy}
            >
              <DeleteIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      )}
    </Box>
  );
}

function TombstoneAudioRow({
  audio,
  index,
  canEdit,
  onDelete,
  deletePending,
}: {
  audio: ExerciseAudioDocumentDto;
  index: number;
  canEdit: boolean;
  onDelete: () => void;
  deletePending: boolean;
}) {
  const displayDeletedByName =
    !audio.deletedByName ||
    audio.deletedByName === 'admin' ||
    audio.deletedByName.toLowerCase().includes('administrator')
      ? 'Системный администратор'
      : audio.deletedByName;

  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        width: '100%',
        py: 1.5,
        px: 1,
      }}
    >
      {/* ЛЕВАЯ ЧАСТЬ: Номер + Иконка + Информационный блок */}
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2, flex: 1, minWidth: 0 }}>
        {/* Номер */}
        <Typography
          variant="body2"
          sx={{
            color: 'text.secondary',
            fontWeight: 600,
            minWidth: 16,
            textAlign: 'center',
            mt: 0.25,
          }}
        >
          {index + 1}
        </Typography>

        {/* Красная иконка аудио */}
        <Box sx={{ mt: 0.25, color: '#ef4444', display: 'flex', alignItems: 'center' }}>
          <Audiotrack sx={{ fontSize: 20 }} />
        </Box>

        {/* Текстовые данные */}
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, flex: 1, minWidth: 0 }}>
          <Typography variant="body1" sx={{ fontWeight: 500, color: 'text.primary', wordBreak: 'break-word' }}>
            Аудиозапись: {audio.title || 'Аудио'}
          </Typography>

          {/* Серый чип "Аудио" */}
          <Box sx={{ display: 'flex', alignItems: 'center', mt: 0.25 }}>
            <Chip
              label="Аудио"
              size="small"
              sx={{
                height: 20,
                fontSize: '0.75rem',
                bgcolor: 'action.hover',
                color: 'text.secondary',
                borderRadius: '10px',
                border: '1px solid',
                borderColor: 'divider',
              }}
            />
          </Box>

          {/* Красный чип "Файл удалён" + Причина */}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', mt: 0.5 }}>
            <Chip
              label="Файл удалён"
              size="small"
              variant="outlined"
              color="error"
              sx={{
                height: 20,
                fontSize: '0.75rem',
                bgcolor: 'rgba(239, 68, 68, 0.1)',
                color: '#ef4444',
                borderColor: 'rgba(239, 68, 68, 0.3)',
                fontWeight: 600,
              }}
            />
            <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 500 }}>
              Причина: <Box component="span" sx={{ color: 'text.primary', fontWeight: 600 }}>{audio.deletionReason || 'Ошибочная загрузка'}</Box>
            </Typography>
          </Box>

          {/* Кто удалил */}
          <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 500 }}>
            Удалил: <Box component="span" sx={{ color: 'text.primary', fontWeight: 600 }}>{displayDeletedByName}</Box>
          </Typography>

          {/* Дата */}
          {audio.deletedAt && (
            <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 500 }}>
              Дата: <Box component="span" sx={{ color: 'text.primary' }}>{formatDateTime(audio.deletedAt)}</Box>
            </Typography>
          )}
        </Box>
      </Box>

      {/* ПРАВАЯ ЧАСТЬ: Корзина строго у правого края строки */}
      {canEdit && (
        <IconButton
          size="small"
          onClick={onDelete}
          disabled={deletePending}
          sx={{
            color: '#ef4444',
            p: 1,
            ml: 2,
            alignSelf: 'center',
            '&:hover': { bgcolor: 'rgba(239, 68, 68, 0.08)' },
          }}
          title="Удалить карточку"
        >
          <DeleteIcon sx={{ fontSize: 20 }} />
        </IconButton>
      )}
    </Box>
  );
}

function formatAudioSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} Б`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 1 : 0)} КБ`;
  return `${(kb / 1024).toFixed(1)} МБ`;
}

/**
 * Список кандидатов на привязку: поиск + одиночный выбор (radiogroup).
 * Метаданные только из picker-DTO — байты аудио для списка не загружаются.
 */
function AttachAssetList({
  query,
  selectedKey,
  onSelect,
  search,
  onClearSearch,
}: {
  query: ReturnType<typeof useAvailableAudioAssets>;
  selectedKey: string | null;
  onSelect: (key: string) => void;
  search: string;
  onClearSearch: () => void;
}): React.JSX.Element {
  const { data, isLoading, isFetching, isError, error, refetch } = query;
  const assets: AvailableAudioAssetDto[] = Array.isArray(data) ? data : [];

  if (isLoading && assets.length === 0) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        <Skeleton variant="rounded" height={56} />
        <Skeleton variant="rounded" height={56} />
      </Box>
    );
  }

  if (isError) {
    return (
      <Alert
        severity="error"
        action={
          <Button size="small" onClick={() => refetch()}>
            Повторить
          </Button>
        }
      >
        Не удалось загрузить доступные аудиоресурсы:{' '}
        {error instanceof Error ? error.message : 'неизвестная ошибка'}
      </Alert>
    );
  }

  if (assets.length === 0) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 1 }}>
        <AudioIcon sx={{ fontSize: 24, color: 'text.disabled', flexShrink: 0 }} />
        <Box sx={{ flex: 1 }}>
          <Typography variant="body2" sx={{ fontWeight: 500 }}>
            {search.trim() ? 'Ничего не найдено.' : 'Нет доступных аудиоресурсов.'}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {search.trim()
              ? 'Попробуйте изменить запрос.'
              : 'Загрузите запись кнопкой «Добавить аудио» — она появится здесь.'}
          </Typography>
        </Box>
        {search.trim() && (
          <Button size="small" variant="outlined" onClick={onClearSearch}>
            Очистить поиск
          </Button>
        )}
      </Box>
    );
  }

  return (
    <Box
      role="radiogroup"
      aria-label="Доступные аудиоресурсы"
      sx={{
        display: 'flex',
        flexDirection: 'column',
        gap: 0.5,
        maxHeight: 280,
        overflowY: 'auto',
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 1,
        p: 0.5,
        opacity: isFetching ? 0.7 : 1,
      }}
    >
      {assets.map((asset) => {
        const selected = selectedKey === asset.assetStorageKey;
        return (
          <Box
            key={asset.assetStorageKey}
            role="radio"
            aria-checked={selected}
            aria-label={asset.title}
            tabIndex={0}
            data-testid={`attach-asset-row-${asset.assetStorageKey}`}
            onClick={() => onSelect(asset.assetStorageKey)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect(asset.assetStorageKey);
              }
            }}
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              p: 1,
              borderRadius: 1,
              cursor: 'pointer',
              bgcolor: selected ? 'action.selected' : 'transparent',
              outline: selected ? '1px solid' : 'none',
              outlineColor: 'primary.main',
              '&:hover': { bgcolor: 'action.hover' },
              '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' },
            }}
          >
            <Radio checked={selected} size="small" tabIndex={-1} sx={{ pointerEvents: 'none' }} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 500 }} noWrap title={asset.title}>
                {asset.title || 'Без названия'}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {[formatAudioSize(asset.sizeBytes), asset.mimeType].filter(Boolean).join(' · ')}
              </Typography>
            </Box>
            {asset.alreadyAttached && <Chip label="Уже привязано" size="small" variant="outlined" />}
          </Box>
        );
      })}
    </Box>
  );
}

export function ExerciseAudioSection({ exerciseId, canView, canEdit }: ExerciseAudioSectionProps): React.JSX.Element | null {
  const { data: audios, isLoading, isError, error } = useExerciseAudioDocuments(canView ? exerciseId : null);
  const createMutation = useCreateExerciseAudio(exerciseId);
  const attachMutation = useAttachExerciseAudio(exerciseId);
  const replaceMutation = useReplaceExerciseAudioFile(exerciseId);
  const renameMutation = useUpdateExerciseAudioTitle(exerciseId);
  const reorderMutation = useReorderExerciseAudio(exerciseId);
  const deleteMutation = useDeleteExerciseAudio(exerciseId);

  const [uploadError, setUploadError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<RowError | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [replaceTargetId, setReplaceTargetId] = useState<string | null>(null);
  const [pendingRowId, setPendingRowId] = useState<string | null>(null);
  // Attach-existing dialog: picker over available AUDIO assets (search +
  // single select) with manual UUID as a secondary path. Server re-validates
  // existence, AUDIO type, lesson-less context and per-user availability.
  const [attachOpen, setAttachOpen] = useState(false);
  const [attachSearch, setAttachSearch] = useState('');
  const deferredAttachSearch = useDeferredValue(attachSearch);
  const [selectedAssetKey, setSelectedAssetKey] = useState<string | null>(null);
  const [attachTitle, setAttachTitle] = useState('');
  const [attachError, setAttachError] = useState<string | null>(null);
  const [showManualUuid, setShowManualUuid] = useState(false);
  const [attachKey, setAttachKey] = useState('');

  const addInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const resetAttachDialog = useCallback(() => {
    setAttachOpen(false);
    setAttachSearch('');
    setSelectedAssetKey(null);
    setAttachTitle('');
    setAttachError(null);
    setShowManualUuid(false);
    setAttachKey('');
  }, []);

  // Picker list: fetched only while the attach dialog is open. Typing filters
  // server-side (debounced via useDeferredValue); the previous list stays
  // visible through placeholderData, so search never flashes empty.
  const availableQuery = useAvailableAudioAssets(
    exerciseId,
    deferredAttachSearch,
    attachOpen && canEdit,
  );

  const openAttachDialog = useCallback(() => {
    setAttachSearch('');
    setSelectedAssetKey(null);
    setAttachTitle('');
    setAttachError(null);
    setShowManualUuid(false);
    setAttachKey('');
    setAttachOpen(true);
  }, []);

  const closeAttachDialog = useCallback(() => {
    if (attachMutation.isPending) return;
    resetAttachDialog();
  }, [attachMutation.isPending, resetAttachDialog]);

  // Local UI state below is scoped to the current exercise: every piece of it
  // references audioIds (or errors/pending flags) of THIS exercise only. Reset
  // all of it when the owner changes so a stale audioId can never leak into a
  // mutation bound to the new exerciseId (e.g. DELETE /exercises/B/.../A1).
  useEffect(() => {
    setUploadError(null);
    setRowError(null);
    setEditingId(null);
    setDraftTitle('');
    setDeleteTargetId(null);
    setReplaceTargetId(null);
    setPendingRowId(null);
    resetAttachDialog();
  }, [exerciseId]);

  // Backend is the source of truth for order, but always render defensively in
  // `sortOrder` and tolerate a non-array payload instead of crashing the editor.
  const ordered = useMemo(() => {
    if (!Array.isArray(audios)) return [];
    return [...audios].sort((a, b) => a.sortOrder - b.sortOrder);
  }, [audios]);

  const clearRowState = useCallback(() => {
    setPendingRowId(null);
    setReplaceTargetId(null);
  }, []);

  const pickFile = useCallback((ref: React.RefObject<HTMLInputElement | null>) => {
    setUploadError(null);
    ref.current?.click();
  }, []);

  const handleAddFile = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;
      const validationError = validateAudioFileMeta(file);
      if (validationError) {
        setUploadError(audioValidationMessage(validationError));
        return;
      }
      setUploadError(null);
      createMutation.mutate(
        { file },
        { onError: () => setUploadError('Не удалось загрузить аудио. Проверьте размер и формат или повторите попытку.') },
      );
    },
    [createMutation],
  );

  const handleReplaceFile = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      const audioId = replaceTargetId;
      setReplaceTargetId(null);
      if (!file || !audioId) return;
      const validationError = validateAudioFileMeta(file);
      if (validationError) {
        setRowError({ audioId, message: audioValidationMessage(validationError) });
        return;
      }
      setRowError(null);
      setPendingRowId(audioId);
      replaceMutation.mutate(
        { audioId, file },
        {
          onError: () =>
            setRowError({ audioId, message: 'Не удалось заменить файл. Проверьте размер и формат или повторите попытку.' }),
          onSettled: () => setPendingRowId((current) => (current === audioId ? null : current)),
        },
      );
    },
    [replaceMutation, replaceTargetId],
  );

  const handleSaveRename = useCallback(
    (audioId: string) => {
      const trimmed = draftTitle.trim();
      if (!trimmed) {
        setRowError({ audioId, message: 'Название не должно быть пустым.' });
        return;
      }
      setRowError(null);
      setPendingRowId(audioId);
      renameMutation.mutate(
        { audioId, title: trimmed },
        {
          onSuccess: () => {
            setEditingId(null);
          },
          onError: () => setRowError({ audioId, message: 'Не удалось переименовать. Повторите попытку.' }),
          onSettled: () => setPendingRowId((current) => (current === audioId ? null : current)),
        },
      );
    },
    [draftTitle, renameMutation],
  );

  const handleCopyKey = useCallback((storageKey: string) => {
    try {
      void navigator.clipboard?.writeText(storageKey);
    } catch {
      // Clipboard unavailable (permissions, insecure context) — no-op by design.
    }
  }, []);

  const STORAGE_KEY_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

  const handleAttachConfirm = useCallback(() => {
    if (attachMutation.isPending) return;
    const key = showManualUuid ? attachKey.trim() : (selectedAssetKey ?? '');
    if (showManualUuid && !STORAGE_KEY_RE.test(key)) {
      setAttachError('Укажите ключ ресурса (UUID, 36 символов). Скопируйте его кнопкой ⧉ в строке аудио.');
      return;
    }
    if (!key) {
      setAttachError('Выберите аудиоресурс из списка.');
      return;
    }
    setAttachError(null);
    attachMutation.mutate(
      { assetStorageKey: key, title: attachTitle.trim() ? attachTitle.trim() : null },
      {
        onSuccess: () => {
          resetAttachDialog();
        },
        onError: (err) =>
          setAttachError(
            err instanceof Error && err.message
              ? `Не удалось привязать ресурс: ${err.message}`
              : 'Не удалось привязать ресурс. Проверьте ключ и права доступа.',
          ),
      },
    );
  }, [attachKey, attachTitle, attachMutation, resetAttachDialog, selectedAssetKey, showManualUuid]);

  const handleDeleteConfirm = useCallback(() => {
    if (!deleteTargetId) return;
    const audioId = deleteTargetId;
    setPendingRowId(audioId);
    deleteMutation.mutate(audioId, {
      onSuccess: () => setDeleteTargetId(null),
      onError: () => setRowError({ audioId, message: 'Не удалось удалить аудио. Повторите попытку.' }),
      onSettled: () => {
        setPendingRowId((current) => (current === audioId ? null : current));
        clearRowState();
      },
    });
  }, [deleteMutation, deleteTargetId, clearRowState]);

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      if (!canEdit || !ordered) return;
      const { active, over } = event;
      if (over == null || active.id === over.id) return;
      const oldIndex = ordered.findIndex((a) => a.id === active.id);
      const newIndex = ordered.findIndex((a) => a.id === over.id);
      if (oldIndex < 0 || newIndex < 0 || oldIndex === newIndex) return;
      const ids = arrayMove(ordered, oldIndex, newIndex).map((a) => a.id);
      setRowError(null);
      reorderMutation.mutate(ids, {
        onError: () => setRowError({ audioId: null, message: 'Не удалось сохранить порядок. Текущий порядок не изменён.' }),
      });
    },
    [canEdit, ordered, reorderMutation],
  );

  if (!canView) return null;

  const deleteTarget = deleteTargetId != null ? ordered.find((a) => a.id === deleteTargetId) ?? null : null;

  return (
    <Card variant="outlined" sx={{ borderRadius: 2 }} data-testid="exercise-audio-section">
      <Box sx={{ px: 2, py: 1.5, display: 'flex', alignItems: 'center', gap: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
          Аудио
        </Typography>
        <Chip label={ordered.length} size="small" variant="outlined" sx={{ height: 22 }} />
        <Box sx={{ flex: 1 }} />
        {canEdit && (
          <>
            <input
              ref={addInputRef}
              type="file"
              accept={AUDIO_FILE_ACCEPT}
              hidden
              aria-hidden="true"
              tabIndex={-1}
              onChange={handleAddFile}
            />
            <Button
              size="small"
              variant="contained"
              startIcon={createMutation.isPending ? <CircularProgress size={16} color="inherit" /> : <AddIcon />}
              onClick={() => pickFile(addInputRef)}
              disabled={createMutation.isPending}
              sx={{ flexShrink: 0, minHeight: 28, px: 1.75 }}
            >
              {createMutation.isPending ? 'Загрузка…' : 'Добавить аудио'}
            </Button>
            <Button
              size="small"
              variant="outlined"
              startIcon={<LinkIcon />}
              onClick={openAttachDialog}
              disabled={createMutation.isPending || attachMutation.isPending}
              sx={{ flexShrink: 0, minHeight: 28 }}
              aria-label="Привязать существующий аудиоресурс"
            >
              Привязать
            </Button>
          </>
        )}
      </Box>

      <Box sx={{ p: isLoading || ordered.length === 0 ? 2 : 0 }}>
        {isLoading && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            <Skeleton variant="rounded" height={96} />
            <Skeleton variant="rounded" height={96} />
          </Box>
        )}

        {!isLoading && isError && (
          <Alert severity="error">
            Не удалось загрузить аудио упражнения: {error instanceof Error ? error.message : 'неизвестная ошибка'}
          </Alert>
        )}

        {!isLoading && !isError && ordered.length === 0 && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 1 }}>
            <AudioIcon sx={{ fontSize: 24, color: 'text.disabled', flexShrink: 0 }} />
            <Box sx={{ flex: 1 }}>
              <Typography variant="body2" sx={{ fontWeight: 500 }}>
                В этом упражнении пока нет аудио.
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {canEdit
                  ? 'Добавьте аудиозапись — например, для совместного прослушивания или домашнего задания.'
                  : 'Аудиозаписи появятся здесь, когда их добавит автор.'}
              </Typography>
            </Box>
            {canEdit && (
              <Button size="small" variant="outlined" startIcon={<AddIcon />} onClick={() => pickFile(addInputRef)}>
                Добавить аудио
              </Button>
            )}
          </Box>
        )}

        

        {uploadError && (
          <Alert severity="error" sx={{ mt: ordered.length === 0 ? 1.5 : 2, mb: ordered.length === 0 ? 0 : 0 }}>
            {uploadError}
          </Alert>
        )}
        {createMutation.isError && !uploadError && (
          <Alert severity="error" sx={{ mt: 1.5 }}>
            Не удалось загрузить аудио. Проверьте размер и формат или повторите попытку.
          </Alert>
        )}
        {rowError?.audioId == null && rowError && (
          <Alert severity="error" sx={{ mt: 1.5 }} onClose={() => setRowError(null)}>
            {rowError.message}
          </Alert>
        )}

        {!isLoading && !isError && ordered.length > 0 && (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={ordered.map((a) => a.id)} strategy={verticalListSortingStrategy}>
              {ordered.map((audio, idx) => {
                const isTombstone =
                  audio.isDeleted ||
                  audio.binaryAvailable === false ||
                  !audio.assetStorageKey;

                return (
                  <React.Fragment key={audio.id}>
                    {isTombstone ? (
                    <TombstoneAudioRow
                      audio={audio}
                      index={idx}
                      canEdit={canEdit && !reorderMutation.isPending}
                      onDelete={() => {
                        setRowError(null);
                        setDeleteTargetId(audio.id);
                      }}
                      deletePending={pendingRowId === audio.id && deleteMutation.isPending}
                    />
                  ) : (
                    <>
                      <AudioRow
                        audio={audio}
                        index={idx}
                        canEdit={canEdit && !reorderMutation.isPending}
                        renamePending={pendingRowId === audio.id && renameMutation.isPending}
                        replacePending={pendingRowId === audio.id && replaceMutation.isPending}
                        deletePending={pendingRowId === audio.id && deleteMutation.isPending}
                        editing={editingId === audio.id}
                        draftTitle={editingId === audio.id ? draftTitle : ''}
                        onStartRename={() => {
                          setRowError(null);
                          setEditingId(audio.id);
                          setDraftTitle(audio.title);
                        }}
                        onCancelRename={() => setEditingId(null)}
                        onDraftTitleChange={setDraftTitle}
                        onSaveRename={() => handleSaveRename(audio.id)}
                        onPickReplaceFile={() => {
                          setReplaceTargetId(audio.id);
                          pickFile(replaceInputRef);
                        }}
                        onCopyKey={() => handleCopyKey(audio.assetStorageKey)}
                        onDelete={() => {
                          setRowError(null);
                          setDeleteTargetId(audio.id);
                        }}
                      />
                      {rowError?.audioId === audio.id && (
                        <Alert severity="error" sx={{ mx: 1.5, mb: 1 }} onClose={() => setRowError(null)}>
                          {rowError.message}
                        </Alert>
                      )}
                    </>
                  )}
                </React.Fragment>
              );})}
            </SortableContext>
          </DndContext>
        )}
      </Box>

      <input
        ref={replaceInputRef}
        type="file"
        accept={AUDIO_FILE_ACCEPT}
        hidden
        aria-hidden="true"
        tabIndex={-1}
        onChange={handleReplaceFile}
      />

      <Dialog
        open={attachOpen}
        onClose={closeAttachDialog}
        maxWidth="sm"
        fullWidth
        aria-label="Привязка существующего аудиоресурса"
      >
        <DialogTitle>Привязать существующий аудиоресурс</DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
          <Typography variant="body2" color="text.secondary">
            Выберите аудиоресурс из доступных вам записей — искать можно по названию файла.
            Сервер проверит существование ресурса, тип AUDIO и ваши права; чужой или недоступный ресурс
            привязать нельзя. Повторная привязка одного ресурса разрешена.
          </Typography>
          {showManualUuid ? (
            <TextField
              label="Ключ ресурса"
              value={attachKey}
              onChange={(e) => setAttachKey(e.target.value)}
              disabled={attachMutation.isPending}
              fullWidth
              autoFocus
              placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              inputProps={{ maxLength: 36 }}
            />
          ) : (
            <>
              <TextField
                label="Поиск по названию"
                value={attachSearch}
                onChange={(e) => setAttachSearch(e.target.value)}
                disabled={attachMutation.isPending}
                fullWidth
                autoFocus
                placeholder="Например: лекция"
                inputProps={{ maxLength: 255 }}
              />
              <AttachAssetList
                query={availableQuery}
                selectedKey={selectedAssetKey}
                onSelect={setSelectedAssetKey}
                search={attachSearch}
                onClearSearch={() => setAttachSearch('')}
              />
            </>
          )}
          <TextField
            label="Название (необязательно)"
            value={attachTitle}
            onChange={(e) => setAttachTitle(e.target.value.slice(0, 255))}
            disabled={attachMutation.isPending}
            fullWidth
            placeholder="По умолчанию — имя файла ресурса"
            inputProps={{ maxLength: 255 }}
          />
          {attachError && <Alert severity="error">{attachError}</Alert>}
          <Box>
            <Button
              size="small"
              onClick={() => {
                setAttachError(null);
                setShowManualUuid((v) => !v);
              }}
              disabled={attachMutation.isPending}
            >
              {showManualUuid ? 'Выбрать из списка' : 'Указать UUID вручную'}
            </Button>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeAttachDialog} disabled={attachMutation.isPending}>
            Отмена
          </Button>
          <Button
            variant="contained"
            onClick={handleAttachConfirm}
            disabled={
              attachMutation.isPending || (showManualUuid ? !attachKey.trim() : selectedAssetKey == null)
            }
            startIcon={attachMutation.isPending ? <CircularProgress size={16} color="inherit" /> : undefined}
          >
            {attachMutation.isPending ? 'Привязка…' : 'Привязать'}
          </Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={deleteTargetId != null}
        title="Удаление аудио"
        message={`Вы уверены, что хотите удалить аудио "${deleteTarget?.title ?? ''}"? Аудиозапись исчезнет из упражнения.`}
        confirmLabel="Удалить"
        confirmColor="error"
        isPending={deleteMutation.isPending}
        error={undefined}
        onConfirm={handleDeleteConfirm}
        onCancel={() => {
          if (!deleteMutation.isPending) setDeleteTargetId(null);
        }}
      />
    </Card>
  );
}

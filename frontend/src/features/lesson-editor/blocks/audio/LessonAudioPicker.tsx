import React, { useCallback, useDeferredValue, useState } from 'react';
import {
  Alert,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
} from '@mui/material';
import { useMutation } from '@tanstack/react-query';
import {
  lessonAudioApi,
  type AttachLessonAudioRequest,
  type ImportedLessonAudioDto,
} from '../../../content-studio/lessons/api/lessonAudio.api';
import { useAvailableLessonAudioAssets } from '../../../content-studio/lessons/hooks/useLessonAudio';
import { AvailableAudioAssetList } from '../../../../shared/audio/AvailableAudioAssetList';

export interface LessonAudioPickerProps {
  lessonId: number;
  canEdit: boolean;
  /** Контролируемое открытие диалога. Родитель рендерит кнопку «Выбрать существующее аудио»
    отдельно и управляет открытием через open/onClose. */
  open: boolean;
  onClose: () => void;
  /** Вызывается после успешной привязки ресурса к уроку с результатом импорта.
    Родитель фиксирует assetUuid в данных блока/урока. */
  onAttach: (result: {
    assetStorageKey: string;
    title: string | null;
    assetUuid: string;
  }) => void;
}

/**
 * Диалог выбора существующего аудиоресурса для урока (только содержимое диалога,
 * без отдельной кнопки — кнопка рендерит родитель).
 *
 * Показывает все доступные пользователю AUDIO-ресурсы: собственные загрузки без урока,
 * аудио, уже привязанные к этому уроку, и ресурсы из упражнений, доступных вызывающему
 * (включая загруженные в упражнениях, например sen_001.mp3).
 *
 * Компонент монтируется только когда диалог открыт, поэтому запросы к бэкенду
 * не выполняются, пока picker не нужен. Подтверждение вызывает server-side import
 * ресурса в урок (useMutation + importAudio, аналог useAttachLessonAudio).
 */
export function LessonAudioPicker({
  lessonId,
  canEdit,
  open,
  onClose,
  onAttach,
}: LessonAudioPickerProps): React.JSX.Element {
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [attachError, setAttachError] = useState<string | null>(null);

  const availableQuery = useAvailableLessonAudioAssets(
    lessonId,
    deferredSearch,
    open && canEdit,
  );

  const attachMutation = useMutation({
    mutationFn: (payload: AttachLessonAudioRequest) =>
      lessonAudioApi.importAudio(lessonId, payload),
  });

  const handleClose = useCallback(() => {
    setSearch('');
    setSelectedKey(null);
    setTitle('');
    setAttachError(null);
    onClose();
  }, [onClose]);

  const handleConfirm = useCallback(() => {
    if (!selectedKey) return;
    setAttachError(null);
    attachMutation.mutate(
      { assetStorageKey: selectedKey, title: title.trim() || null },
      {
        onSuccess: (result: ImportedLessonAudioDto) => {
          const assetUuid = result.assetUuid || result.assetStorageKey || selectedKey;
          onAttach({
            assetStorageKey: result.assetStorageKey || selectedKey,
            title: result.title ?? (title.trim() || null),
            assetUuid,
          });
          handleClose();
        },
        onError: (err: unknown) => {
          setAttachError(
            err instanceof Error && err.message
              ? `Не удалось привязать аудио: ${err.message}`
              : 'Не удалось привязать аудио. Повторите попытку.',
          );
        },
      },
    );
  }, [attachMutation, onAttach, selectedKey, title, handleClose]);

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="sm"
      fullWidth
      aria-labelledby="audio-picker-title"
    >
      <DialogTitle id="audio-picker-title">Выбрать существующее аудио</DialogTitle>
      <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
        <TextField
          label="Поиск по названию"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          fullWidth
          autoFocus
        />
        {attachMutation.isPending && <CircularProgress size={20} />}
        <AvailableAudioAssetList
          query={availableQuery}
          selectedKey={selectedKey}
          onSelect={setSelectedKey}
          search={search}
          onClearSearch={() => setSearch('')}
          emptyHint="Загрузите аудио в упражнении — ресурс появится в этом списке."
        />
        <TextField
          label="Название (необязательно)"
          value={title}
          onChange={(e) => setTitle(e.target.value.slice(0, 255))}
          fullWidth
          disabled={attachMutation.isPending}
        />
        {attachError && <Alert severity="error">{attachError}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={handleClose} disabled={attachMutation.isPending}>
          Отмена
        </Button>
        <Button
          variant="contained"
          disabled={!selectedKey || attachMutation.isPending}
          onClick={handleConfirm}
          startIcon={
            attachMutation.isPending ? <CircularProgress size={16} color="inherit" /> : undefined
          }
        >
          Привязать
        </Button>
      </DialogActions>
    </Dialog>
  );
}

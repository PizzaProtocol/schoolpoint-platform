import React, { useCallback, useDeferredValue, useMemo, useState } from 'react';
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
  Skeleton,
  TextField,
  Typography,
} from '@mui/material';
import {
  Audiotrack,
  GraphicEq as AudioIcon,
  Link as LinkIcon,
} from '@mui/icons-material';
import { SchoolPointAudioPlayer } from '../../../../shared/audio';
import {
  AvailableAudioAssetList,
  formatAudioSize,
  type AvailableAudioAssetItem,
} from '../../../../shared/audio/AvailableAudioAssetList';
import {
  useAttachLessonAudio,
  useAvailableLessonAudioAssets,
  useLessonAudioAssets,
} from '../hooks/useLessonAudio';

export interface LessonAudioSectionProps {
  lessonId: number;
  /** LESSON_EDIT + non-read-only context. Backend stays authoritative. */
  canEdit: boolean;
}

const UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

/**
 * "Аудио урока" section on the lesson practice tab.
 *
 * Lists AUDIO assets owned by the lesson and lets editors attach an existing
 * audio resource uploaded in exercises (or anywhere else available to them).
 * The server copies the selected source into a lesson-owned MediaAsset.
 */
export function LessonAudioSection({ lessonId, canEdit }: LessonAudioSectionProps): React.JSX.Element {
  const { data: audioAssets, isLoading, isError, error, refetch } = useLessonAudioAssets(lessonId);
  const attachMutation = useAttachLessonAudio(lessonId);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [showManualUuid, setShowManualUuid] = useState(false);
  const [manualUuid, setManualUuid] = useState('');
  const [dialogError, setDialogError] = useState<string | null>(null);

  const availableQuery = useAvailableLessonAudioAssets(
    lessonId,
    deferredSearch,
    dialogOpen && canEdit,
  );

  // Normalize lesson picker flags (`lessonOwned` marks an asset already owned
  // by this lesson) and filter immediately on the client while the server-side
  // query follows the deferred search text.
  const availableAssets = useMemo<AvailableAudioAssetItem[]>(() => {
    const raw = Array.isArray(availableQuery.data) ? availableQuery.data : [];
    const needle = search.trim().toLowerCase();
    return raw
      .map((asset) => ({
        ...asset,
        alreadyAttached: asset.alreadyAttached || asset.lessonOwned === true,
      }))
      .filter((asset) => !needle || (asset.title ?? '').toLowerCase().includes(needle));
  }, [availableQuery.data, search]);

  const filteredAvailableQuery = useMemo(
    () => ({ ...availableQuery, data: availableAssets }),
    [availableQuery, availableAssets],
  );

  const resetDialog = useCallback(() => {
    setDialogOpen(false);
    setSearch('');
    setSelectedKey(null);
    setTitle('');
    setShowManualUuid(false);
    setManualUuid('');
    setDialogError(null);
  }, []);

  const openDialog = useCallback(() => {
    setSearch('');
    setSelectedKey(null);
    setTitle('');
    setShowManualUuid(false);
    setManualUuid('');
    setDialogError(null);
    setDialogOpen(true);
  }, []);

  const closeDialog = useCallback(() => {
    if (attachMutation.isPending) return;
    resetDialog();
  }, [attachMutation.isPending, resetDialog]);

  const handleConfirm = useCallback(() => {
    if (attachMutation.isPending) return;
    const assetStorageKey = showManualUuid ? manualUuid.trim() : (selectedKey ?? '');
    if (showManualUuid && !UUID_RE.test(assetStorageKey)) {
      setDialogError('Укажите ключ ресурса (UUID, 36 символов). Скопируйте его кнопкой ⧉ в строке аудио.');
      return;
    }
    if (!assetStorageKey) {
      setDialogError('Выберите аудиоресурс из списка.');
      return;
    }
    setDialogError(null);
    attachMutation.mutate(
      { assetStorageKey, title: title.trim() ? title.trim() : null },
      {
        onSuccess: () => resetDialog(),
        onError: (err) =>
          setDialogError(
            err instanceof Error && err.message
              ? `Не удалось привязать аудио: ${err.message}`
              : 'Не удалось привязать аудио. Проверьте ресурс и права доступа.',
          ),
      },
    );
  }, [attachMutation, manualUuid, resetDialog, selectedKey, showManualUuid, title]);

  const assets = Array.isArray(audioAssets) ? audioAssets : [];
  const count = assets.length;

  return (
    <Card variant="outlined" sx={{ borderRadius: 2 }} data-testid="lesson-audio-section">
      <Box
        sx={{
          px: 2,
          py: 1.5,
          display: 'flex',
          alignItems: 'center',
          gap: 1.25,
          flexWrap: 'wrap',
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Audiotrack sx={{ fontSize: 20, color: 'primary.main', flexShrink: 0 }} />
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
          Аудио урока
        </Typography>
        <Chip label={count} size="small" variant="outlined" sx={{ height: 22 }} />
        <Box sx={{ flex: 1 }} />
        {canEdit && (
          <Button
            size="small"
            variant="outlined"
            startIcon={<LinkIcon />}
            onClick={openDialog}
            sx={{ flexShrink: 0, minHeight: 28 }}
            aria-label="Привязать аудио из упражнений"
          >
            Привязать аудио из упражнений
          </Button>
        )}
      </Box>

      <Box sx={{ px: 2, py: count === 0 ? 2 : 1 }}>
        {isLoading && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            <Skeleton variant="rounded" height={56} />
          </Box>
        )}

        {!isLoading && isError && (
          <Alert
            severity="error"
            action={
              <Button size="small" onClick={() => refetch()}>
                Повторить
              </Button>
            }
          >
            Не удалось загрузить аудио урока:{' '}
            {error instanceof Error ? error.message : 'неизвестная ошибка'}
          </Alert>
        )}

        {!isLoading && !isError && count === 0 && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <AudioIcon sx={{ fontSize: 24, color: 'text.disabled', flexShrink: 0 }} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 500 }}>
                К уроку пока не привязано аудио.
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {canEdit
                  ? 'Привяжите запись, уже загруженную в упражнениях, — она появится здесь и будет доступна для прослушивания.'
                  : 'Аудиозаписи появятся здесь, когда автор привяжет их к уроку.'}
              </Typography>
            </Box>
          </Box>
        )}

        {!isLoading && !isError && count > 0 && (
          <Box sx={{ borderRadius: 1, border: '1px solid', borderColor: 'divider', overflow: 'hidden' }}>
            {assets.map((asset, idx) => (
              <Box
                key={`${asset.id}:${asset.assetUuid}`}
                data-testid={`lesson-audio-row-${asset.assetUuid}`}
                sx={{
                  px: 1.5,
                  py: 1.25,
                  borderBottom: idx === count - 1 ? 'none' : '1px solid',
                  borderColor: 'divider',
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.75, minWidth: 0 }}>
                  <Typography
                    variant="body2"
                    title={asset.title || asset.originalName}
                    sx={{
                      fontWeight: 500,
                      flex: 1,
                      minWidth: 0,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {asset.title || asset.originalName || 'Без названия'}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0 }}>
                    {[formatAudioSize(asset.sizeBytes), asset.mimeType].filter(Boolean).join(' · ')}
                  </Typography>
                </Box>
                <SchoolPointAudioPlayer assetUuid={asset.assetUuid} title={undefined} />
              </Box>
            ))}
          </Box>
        )}
      </Box>

      <Dialog
        open={dialogOpen}
        onClose={closeDialog}
        maxWidth="sm"
        fullWidth
        aria-label="Привязка аудиоресурса к уроку"
      >
        <DialogTitle>Привязать аудиоресурс к уроку</DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
          <Typography variant="body2" color="text.secondary">
            Выберите аудио, уже загруженное в упражнениях, или укажите UUID ресурса вручную.
            Сервер скопирует запись в ресурсы урока и проверит ваши права доступа.
          </Typography>
          {dialogError && <Alert severity="error">{dialogError}</Alert>}
          {showManualUuid ? (
            <TextField
              label="Ключ ресурса"
              value={manualUuid}
              onChange={(e) => setManualUuid(e.target.value)}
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
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                disabled={attachMutation.isPending}
                fullWidth
                autoFocus
                placeholder="Например: лекция"
                inputProps={{ maxLength: 255 }}
              />
              <AvailableAudioAssetList
                query={filteredAvailableQuery}
                selectedKey={selectedKey}
                onSelect={setSelectedKey}
                search={search}
                onClearSearch={() => setSearch('')}
                emptyHint="Загрузите аудио в упражнении — ресурс появится в этом списке."
              />
            </>
          )}
          <TextField
            label="Название (необязательно)"
            value={title}
            onChange={(e) => setTitle(e.target.value.slice(0, 255))}
            disabled={attachMutation.isPending}
            fullWidth
            placeholder="По умолчанию — имя файла"
            inputProps={{ maxLength: 255 }}
          />
          <Box>
            <Button
              size="small"
              onClick={() => {
                setDialogError(null);
                setShowManualUuid((v) => !v);
              }}
              disabled={attachMutation.isPending}
            >
              {showManualUuid ? 'Выбрать из списка' : 'Указать UUID вручную'}
            </Button>
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={closeDialog} disabled={attachMutation.isPending}>
            Отмена
          </Button>
          <Button
            variant="contained"
            onClick={handleConfirm}
            disabled={
              attachMutation.isPending ||
              (showManualUuid ? !manualUuid.trim() : selectedKey == null)
            }
            startIcon={
              attachMutation.isPending ? <CircularProgress size={16} color="inherit" /> : undefined
            }
          >
            {attachMutation.isPending ? 'Привязка…' : 'Привязать'}
          </Button>
        </DialogActions>
      </Dialog>
    </Card>
  );
}

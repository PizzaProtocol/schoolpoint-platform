import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, ReactNode } from 'react';
import { Box, Button, Typography, CircularProgress, Alert, TextField } from '@mui/material';
import {
  GraphicEq as AudioIcon,
  Upload as UploadIcon,
  DeleteOutline as DeleteIcon,
} from '@mui/icons-material';
import type { AudioBlock } from '../../model/types';
import type { BlockDefinition } from '../../registry/blockRegistry';
import { createAudioBlock } from '../../model/adapters';
import { useEditorStore } from '../../model/editorStore';
import { useLessonAssetUpload } from '../../hooks/useLessonAsset';
import { useLessonEditorContext } from '../../components/LessonEditorContext';
import { SchoolPointAudioPlayer } from '../../../../shared/audio';
import { consumeAudioPick } from './audioPickRequest';
import { AUDIO_FILE_ACCEPT, MAX_AUDIO_BYTES, audioValidationMessage, validateAudioFileMeta } from './audioValidation';

/**
 * AUDIO block.
 *
 * PERSISTED (block.data): `assetId` (media asset UUID) + optional `title`.
 * NOTHING else — no URL, no peaks, no position, no MIME, no bytes.
 *
 * RUNTIME (never persisted): everything inside `SchoolPointAudioPlayer` —
 * MediaSource/SourceBuffer, the authenticated fetch, the waveform, the
 * playback position and the player status. The player owns that state
 * internally, so play/pause/seek never touch the editor store: no document
 * mutation, no revision bump, no autosave, no dirty flag.
 *
 * Canvas interaction: the whole interactive area carries XYFlow's
 * `nodrag nopan` (same contract as IMAGE / TextFormattingToolbar), so
 * pressing play or seeking on the waveform never starts a node drag or
 * viewport pan.
 */

export function AudioBlockEditor({ block, readOnly }: { block: AudioBlock; readOnly?: boolean }): ReactNode {
  const { lessonId } = useLessonEditorContext();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const upload = useLessonAssetUpload(lessonId);
  const [error, setError] = useState<string | null>(null);

  const commitData = (data: AudioBlock['data']): void => {
    useEditorStore.getState().updateBlock(block.id, () => data);
  };

  const pickFile = (): void => fileInputRef.current?.click();

  // One-click flow: the palette/canvas toolbar requested an immediate picker
  // for this freshly created block — open it on mount (same user activation).
  useEffect(() => {
    if (!readOnly && !block.data.assetId && consumeAudioPick(block.id)) {
      fileInputRef.current?.click();
    }
    // Mount-only: the request is single-shot by construction.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onFileChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const metaError = validateAudioFileMeta(file);
    if (metaError) {
      setError(audioValidationMessage(metaError));
      return;
    }
    setError(null);
    upload.mutate(file, {
      onSuccess: (asset) => {
        commitData({ assetId: asset.assetUuid, title: file.name });
      },
    });
  };

  const remove = (): void => {
    useEditorStore.getState().deleteBlock(block.id);
  };

  const pending = upload.isPending;

  if (!block.data.assetId) {
    // An asset-less shell is a transient editor state (fresh block, cancelled
    // picker, upload never completed) and is omitted from the save payload, so
    // it can reach a read-only session. The dropzone is an UPLOAD action, so
    // read-only must not expose it: no picker, no click target, no focusable
    // control — just the same visual shell without affordances.
    return (
      <Box className="nodrag nopan" sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        {!readOnly && (
          <input
            ref={fileInputRef}
            type="file"
            accept={AUDIO_FILE_ACCEPT}
            hidden
            aria-hidden="true"
            onChange={onFileChange}
            tabIndex={-1}
          />
        )}
        <Box
          onClick={!readOnly && !pending ? pickFile : undefined}
          role={readOnly ? undefined : 'button'}
          tabIndex={readOnly ? undefined : 0}
          onKeyDown={
            readOnly
              ? undefined
              : (e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && !pending) {
                    e.preventDefault();
                    pickFile();
                  }
                }
          }
          sx={{
            border: '1.5px dashed',
            borderColor: 'divider',
            borderRadius: 2,
            py: 2,
            px: 2,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 0.75,
            color: 'text.secondary',
            cursor: readOnly || pending ? 'default' : 'pointer',
            ...(readOnly ? {} : { '&:hover': { bgcolor: 'action.hover' } }),
            '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 1 },
          }}
          aria-label={readOnly ? undefined : 'Загрузить аудио'}
        >
          {pending ? <CircularProgress size={24} /> : readOnly ? <AudioIcon /> : <UploadIcon />}
          <Typography variant="body2">
            {pending ? 'Загрузка…' : readOnly ? 'Аудио' : 'Загрузить аудио'}
          </Typography>
          <Typography variant="caption" color="text.disabled">
            {readOnly
              ? 'Аудиофайл не прикреплён'
              : `MP3, WAV, OGG, M4A, WEBA · до ${Math.round(MAX_AUDIO_BYTES / (1024 * 1024))} МБ`}
          </Typography>
        </Box>
        {error != null && (
          <Alert severity="error" sx={{ py: 0.25 }}>
            {error}
          </Alert>
        )}
        {upload.isError && (
          <Alert severity="error" sx={{ py: 0.25 }}>
            Не удалось загрузить аудио. Проверьте размер и формат или повторите попытку.
          </Alert>
        )}
      </Box>
    );
  }

  return (
    <Box className="nodrag nopan" sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <SchoolPointAudioPlayer assetUuid={block.data.assetId} title={block.data.title} />
      {!readOnly && (
        <TextField
          size="small"
          label="Название записи"
          value={block.data.title ?? ''}
          onChange={(e) => commitData({ ...block.data, title: e.target.value.slice(0, 255) })}
          fullWidth
        />
      )}
      {!readOnly && (
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button size="small" startIcon={<UploadIcon fontSize="small" />} onClick={pickFile} disabled={pending}>
            Заменить
          </Button>
          <Button size="small" color="error" startIcon={<DeleteIcon fontSize="small" />} onClick={remove}>
            Удалить
          </Button>
        </Box>
      )}
      {upload.isError && (
        <Alert severity="error" sx={{ py: 0.25 }}>
          Не удалось загрузить аудио. Проверьте размер и формат или повторите попытку.
        </Alert>
      )}
    </Box>
  );
}

/**
 * Renderer used by the published/preview surface. Playback must keep working
 * there, so the player stays enabled; only the editing affordances are gone.
 * A block without a committed asset renders nothing rather than an empty shell
 * (the save path already omits such blocks).
 */
function AudioBlockRenderer({ block }: { block: AudioBlock }): ReactNode {
  if (!block.data.assetId) return null;
  return <SchoolPointAudioPlayer assetUuid={block.data.assetId} title={block.data.title} />;
}

export const audioBlockDefinition: BlockDefinition<AudioBlock> = {
  type: 'AUDIO',
  label: 'Аудио',
  description: 'Аудиозапись для урока',
  icon: <AudioIcon fontSize="small" />,
  createDefault: () => createAudioBlock(),
  render: (block) => <AudioBlockRenderer block={block} />,
  editor: (props) => <AudioBlockEditor {...props} block={props.block} />,
};
import { useRef, useState } from 'react';
import type { ChangeEvent, ReactNode } from 'react';
import { Box, Button, IconButton, TextField, Typography, Tooltip, CircularProgress, Alert } from '@mui/material';
import { Image as ImageIcon, DeleteOutline as DeleteIcon, Upload as UploadIcon } from '@mui/icons-material';
import type { ImageBlock } from '../../model/types';
import type { BlockDefinition } from '../../registry/blockRegistry';
import { createImageBlock } from '../../model/adapters';
import { useEditorStore } from '../../model/editorStore';
import { useAssetObjectUrl, useLessonAssetUpload } from '../../hooks/useLessonAsset';
import { useLessonEditorContext } from '../../components/LessonEditorContext';

const MAX_IMAGE_SIZE = 10 * 1024 * 1024;

function ImageBlockEditor({ block, readOnly }: { block: ImageBlock; readOnly?: boolean }): ReactNode {
  const { lessonId } = useLessonEditorContext();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const upload = useLessonAssetUpload(lessonId);
  const objectUrl = useAssetObjectUrl(block.data.assetId || null);
  const [error, setError] = useState<string | null>(null);

  const commitData = (data: ImageBlock['data']): void => {
    useEditorStore.getState().updateBlock(block.id, () => data);
  };

  const pickFile = (): void => fileInputRef.current?.click();

  const onFileChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Файл должен быть изображением (PNG, JPG, WEBP, GIF).');
      return;
    }
    if (file.size > MAX_IMAGE_SIZE) {
      setError('Размер изображения не должен превышать 10 МБ.');
      return;
    }
    setError(null);
    upload.mutate(file, {
      onSuccess: (asset) => {
        commitData({
          assetId: asset.assetUuid,
          alt: block.data.alt,
          caption: block.data.caption,
        });
      },
    });
  };

  const remove = (): void => {
    useEditorStore.getState().deleteBlock(block.id);
  };

  const pending = upload.isPending;

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        hidden
        aria-hidden="true"
        onChange={onFileChange}
        tabIndex={-1}
      />

      {block.data.assetId ? (
        <>
          <Box
            sx={{
              position: 'relative',
              borderRadius: 2,
              overflow: 'hidden',
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: 'action.hover',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              minHeight: 120,
              maxHeight: 420,
            }}
          >
            {objectUrl ? (
              <Box
                component="img"
                src={objectUrl}
                alt={block.data.alt ?? 'Изображение'}
                sx={{ maxWidth: '100%', maxHeight: 420, objectFit: 'contain', display: 'block' }}
              />
            ) : (
              <CircularProgress size={28} />
            )}
            {!readOnly && (
              <Tooltip title="Удалить блок">
                <IconButton
                  aria-label="Удалить изображение"
                  onClick={remove}
                  size="small"
                  sx={{
                    position: 'absolute',
                    top: 8,
                    right: 8,
                    bgcolor: 'background.elevated',
                    '&:hover': { bgcolor: 'action.selected' },
                  }}
                >
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
          </Box>
          {!readOnly && (
            <Button size="small" startIcon={<UploadIcon fontSize="small" />} onClick={pickFile} disabled={pending}>
              Заменить
            </Button>
          )}
        </>
      ) : (
        <>
          <Box
            onClick={pending ? undefined : pickFile}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && !pending) {
                e.preventDefault();
                pickFile();
              }
            }}
            sx={{
              border: '1.5px dashed',
              borderColor: 'divider',
              borderRadius: 2,
              py: 3,
              px: 2,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 0.75,
              color: 'text.secondary',
              cursor: pending ? 'default' : 'pointer',
              '&:hover': { bgcolor: 'action.hover' },
              '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 1 },
            }}
            aria-label="Загрузить изображение"
          >
            {pending ? <CircularProgress size={24} /> : <ImageIcon />}
            <Typography variant="body2">{pending ? 'Загрузка…' : 'Загрузить изображение'}</Typography>
            <Typography variant="caption" color="text.disabled">
              PNG, JPG, WEBP, GIF · до 10 МБ
            </Typography>
          </Box>
          {error != null && (
            <Alert severity="error" sx={{ py: 0.25 }}>
              {error}
            </Alert>
          )}
          {upload.isError && (
            <Alert severity="error" sx={{ py: 0.25 }}>
              Не удалось загрузить файл. Проверьте размер и формат.
            </Alert>
          )}
        </>
      )}

      {!readOnly && block.data.assetId && (
        <>
          <TextField
            size="small"
            label="Подпись"
            value={block.data.caption ?? ''}
            onChange={(e) => commitData({ ...block.data, caption: e.target.value.slice(0, 1000) })}
            fullWidth
          />
          <TextField
            size="small"
            label="Альтернативный текст"
            value={block.data.alt ?? ''}
            onChange={(e) => commitData({ ...block.data, alt: e.target.value.slice(0, 500) })}
            fullWidth
          />
        </>
      )}
    </Box>
  );
}

function ImageBlockRenderer({ block }: { block: ImageBlock }): ReactNode {
  const objectUrl = useAssetObjectUrl(block.data.assetId);
  if (!objectUrl) return null;
  return (
    <Box component="figure" sx={{ m: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.75 }}>
      <Box
        component="img"
        src={objectUrl}
        alt={block.data.alt ?? 'Изображение'}
        sx={{ maxWidth: '100%', maxHeight: 480, objectFit: 'contain', borderRadius: 2 }}
      />
      {block.data.caption && (
        <Box component="figcaption" sx={{ typography: 'caption', color: 'text.secondary', textAlign: 'center' }}>
          {block.data.caption}
        </Box>
      )}
    </Box>
  );
}

export const imageBlockDefinition: BlockDefinition<ImageBlock> = {
  type: 'IMAGE',
  label: 'Изображение',
  description: 'Картинка из медиатеки урока',
  icon: <ImageIcon fontSize="small" />,
  createDefault: () => createImageBlock(),
  render: (block) => <ImageBlockRenderer block={block} />,
  editor: (props) => <ImageBlockEditor {...props} block={props.block} />,
};
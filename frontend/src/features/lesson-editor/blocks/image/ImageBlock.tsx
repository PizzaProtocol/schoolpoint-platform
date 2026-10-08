import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, ReactNode } from 'react';
import { Box, Button, IconButton, TextField, Typography, Tooltip, CircularProgress, Alert } from '@mui/material';
import { Image as ImageIcon, DeleteOutline as DeleteIcon, Upload as UploadIcon } from '@mui/icons-material';
import { useReactFlow } from '@xyflow/react';
import type { ImageBlock } from '../../model/types';
import type { BlockDefinition } from '../../registry/blockRegistry';
import { createImageBlock } from '../../model/adapters';
import { useEditorStore } from '../../model/editorStore';
import { useAssetObjectUrl, useLessonAssetUpload } from '../../hooks/useLessonAsset';
import { useLessonEditorContext } from '../../components/LessonEditorContext';
import {
  IMAGE_FILE_ACCEPT,
  decodeImageDimensions,
  imageValidationMessage,
  validateImageFileMeta,
} from './imageValidation';
import { clampDisplayWidth, computeInitialDisplayWidth, MAX_IMAGE_DISPLAY_WIDTH } from './imageSizing';
import { consumeImagePick } from './imagePickRequest';

function ImageBlockEditor({ block, readOnly }: { block: ImageBlock; readOnly?: boolean }): ReactNode {
  const { lessonId } = useLessonEditorContext();
  const reactFlow = useReactFlow();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const upload = useLessonAssetUpload(lessonId);
  const objectUrl = useAssetObjectUrl(block.data.assetId || null);
  const [error, setError] = useState<string | null>(null);
  const [validating, setValidating] = useState(false);
  const [liveWidth, setLiveWidth] = useState<number | null>(null);

  const commitData = useCallback(
    (data: ImageBlock['data']): void => {
      useEditorStore.getState().updateBlock(block.id, () => data);
    },
    [block.id],
  );

  const pickFile = useCallback((): void => {
    fileInputRef.current?.click();
  }, []);

  // One-click flow: the palette/canvas toolbar requested an immediate picker
  // for this freshly created block — open it on mount (same user activation).
  useEffect(() => {
    if (!readOnly && !block.data.assetId && consumeImagePick(block.id)) {
      fileInputRef.current?.click();
    }
    // Mount-only: the request is single-shot by construction.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onFileChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const metaError = validateImageFileMeta(file);
    if (metaError) {
      setError(imageValidationMessage(metaError));
      return;
    }
    setError(null);
    setValidating(true);
    const containerWidth = containerRef.current?.clientWidth;
    decodeImageDimensions(file)
      .then((dims) =>
        upload.mutateAsync(file).then((asset) => ({ asset, dims })),
      )
      .then(({ asset, dims }) => {
        commitData({
          assetId: asset.assetUuid,
          alt: block.data.alt,
          caption: block.data.caption,
          width: computeInitialDisplayWidth(dims.width, dims.height, containerWidth ?? MAX_IMAGE_DISPLAY_WIDTH),
        });
      })
      .catch(() => {
        setError('Не удалось распознать изображение. Выберите корректный файл PNG, JPEG или WebP.');
      })
      .finally(() => {
        setValidating(false);
      });
  };

  const remove = (): void => {
    useEditorStore.getState().deleteBlock(block.id);
  };

  const pending = upload.isPending || validating;

  const onResizePointerDown = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (readOnly || pending) return;
    event.preventDefault();
    event.stopPropagation();
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    const startX = event.clientX;
    const startWidth = liveWidth ?? block.data.width ?? containerRef.current?.clientWidth ?? MAX_IMAGE_DISPLAY_WIDTH;
    // Fixed cap (not the live container width): the container tracks the
    // image width during the gesture, so measuring it would freeze growth.
    // The node shell caps the rendered width at the same constant.
    const maxWidth = MAX_IMAGE_DISPLAY_WIDTH;
    // Pointer deltas are screen pixels, the stored width is canvas units —
    // without this the handle detaches from the cursor at any zoom != 100%.
    const zoom = reactFlow.getZoom() || 1;

    const onMove = (moveEvent: PointerEvent): void => {
      setLiveWidth(clampDisplayWidth(startWidth + (moveEvent.clientX - startX) / zoom, maxWidth));
    };
    const onUp = (upEvent: PointerEvent): void => {
      handle.removeEventListener('pointermove', onMove as EventListener);
      handle.removeEventListener('pointercancel', onCancel);
      const finalWidth = clampDisplayWidth(startWidth + (upEvent.clientX - startX) / zoom, maxWidth);
      setLiveWidth(null);
      if (finalWidth !== block.data.width) {
        commitData({ ...block.data, width: finalWidth });
      }
    };
    const onCancel = (): void => {
      handle.removeEventListener('pointermove', onMove as EventListener);
      handle.removeEventListener('pointerup', onUp as EventListener);
      setLiveWidth(null);
    };
    handle.addEventListener('pointermove', onMove as EventListener);
    handle.addEventListener('pointerup', onUp as EventListener, { once: true });
    handle.addEventListener('pointercancel', onCancel, { once: true });
  };

  const displayWidth = liveWidth ?? block.data.width ?? undefined;

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <input
        ref={fileInputRef}
        type="file"
        accept={IMAGE_FILE_ACCEPT}
        hidden
        aria-hidden="true"
        onChange={onFileChange}
        tabIndex={-1}
      />

      {block.data.assetId ? (
        <>
          <Box sx={{ position: 'relative' }}>
            <Box
              ref={containerRef}
              sx={{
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
                  draggable={false}
                  sx={{
                    display: 'block',
                    // Sized images: exact width + height auto (no max-height —
                    // it would squash the aspect ratio for wide images). The
                    // height fit is enforced once at upload (see sizing).
                    ...(displayWidth != null
                      ? { width: displayWidth, maxWidth: '100%', height: 'auto' }
                      : { maxWidth: '100%', maxHeight: 420, objectFit: 'contain' }),
                  }}
                />
              ) : (
                <CircularProgress size={28} />
              )}
              {!readOnly && (
                <Tooltip title="Удалить блок">
                  <IconButton
                    className="nodrag"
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
          {/* Handle is a sibling of the clipped image container, not a child:
              the container's borderRadius + overflow:hidden clipped the
              handle's corner and made it only partially hit-testable. */}
          {!readOnly && objectUrl && (
            <Box
              className="nodrag nopan"
              data-image-resize-handle="true"
              role="separator"
              aria-orientation="vertical"
              aria-label="Изменить размер изображения"
              aria-valuenow={displayWidth ?? undefined}
              onPointerDown={onResizePointerDown}
              sx={{
                position: 'absolute',
                right: 0,
                bottom: 0,
                zIndex: 1,
                width: 16,
                height: 16,
                borderRadius: '4px 0 8px 0',
                cursor: 'nwse-resize',
                bgcolor: 'background.elevated',
                border: '1px solid',
                borderColor: 'divider',
                touchAction: 'none',
                '&::after': {
                  content: '""',
                  position: 'absolute',
                  right: 3,
                  bottom: 3,
                  width: 6,
                  height: 6,
                  borderRight: '2px solid',
                  borderBottom: '2px solid',
                  borderColor: 'text.secondary',
                },
              }}
            />
          )}
        </Box>
        {!readOnly && (
          <Box className="nodrag" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Button size="small" startIcon={<UploadIcon fontSize="small" />} onClick={pickFile} disabled={pending}>
              Заменить
            </Button>
            {displayWidth != null && (
              <Typography variant="caption" color="text.secondary" aria-label="Размер изображения">
                Размер: {displayWidth} px
              </Typography>
            )}
          </Box>
        )}
        {error != null && (
          <Alert severity="error" sx={{ py: 0.25 }}>
            {error}
          </Alert>
        )}
        {upload.isError && (
          <Alert severity="error" sx={{ py: 0.25 }}>
            Не удалось загрузить файл. Проверьте размер и формат или повторите попытку.
          </Alert>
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
              PNG, JPEG, WebP · до 10 МБ
            </Typography>
          </Box>
          {error != null && (
            <Alert severity="error" sx={{ py: 0.25 }}>
              {error}
            </Alert>
          )}
          {upload.isError && (
            <Alert severity="error" sx={{ py: 0.25 }}>
              Не удалось загрузить файл. Проверьте размер и формат или повторите попытку.
            </Alert>
          )}
        </>
      )}

      {!readOnly && block.data.assetId && (
        <Box className="nodrag nopan" sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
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
        </Box>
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
        sx={{
          borderRadius: 2,
          display: 'block',
          ...(block.data.width != null
            ? { width: block.data.width, maxWidth: '100%', height: 'auto' }
            : { maxWidth: '100%', maxHeight: 480, objectFit: 'contain' }),
        }}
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
  description: 'Картинка или схема',
  icon: <ImageIcon fontSize="small" />,
  createDefault: () => createImageBlock(),
  render: (block) => <ImageBlockRenderer block={block} />,
  editor: (props) => <ImageBlockEditor {...props} block={props.block} />,
};

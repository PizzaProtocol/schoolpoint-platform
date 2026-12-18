import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, ReactNode } from 'react';
import { Box, Button, IconButton, TextField, Typography, Tooltip, CircularProgress, Alert } from '@mui/material';
import { Image as ImageIcon, DeleteOutline as DeleteIcon, Upload as UploadIcon } from '@mui/icons-material';
import { useReactFlow } from '@xyflow/react';
import type { ImageBlock } from '../../model/types';
import type { BlockDefinition } from '../../registry/blockRegistry';
import { createImageBlock } from '../../model/adapters';
import { useEditorStore } from '../../model/editorStore';
import { primeAssetObjectUrl, useAssetObjectUrl, useLessonAssetUpload } from '../../hooks/useLessonAsset';
import { useLessonEditorContext } from '../../components/LessonEditorContext';
import { useCanvasVisiblePane } from '../../components/CanvasVisiblePaneContext';
import { IMAGE_PLACEMENT_UI_OVERHEAD, INSERTION_PADDING } from '../../model/blockLayout';
import {
  IMAGE_FILE_ACCEPT,
  decodeImageDimensions,
  imageValidationMessage,
  validateImageFileMeta,
} from './imageValidation';
import type { ImageDimensions } from './imageValidation';
import {
  clampDisplayWidth,
  computeInitialDisplayWidth,
  IMAGE_EDITOR_MAX_HEIGHT,
  IMAGE_EDITOR_MIN_HEIGHT,
  imageEditorHeightDelta,
  MAX_IMAGE_DISPLAY_HEIGHT,
  MAX_IMAGE_DISPLAY_WIDTH,
} from './imageSizing';
import {
  peekImagePickOutcome,
  clearImagePickOutcome,
  markImagePickProcessed,
  isImagePickProcessed,
  clearImagePickProcessed,
  useImagePickVersion,
} from './imagePickRequest';


/**
 * Dimension decoding is an enhancement (it picks the initial display width),
 * never a prerequisite for adding the asset. A browser whose decode APIs stall
 * must not keep the uploaded IMAGE invisible, so the upload commits with the
 * image's natural size when dimensions do not arrive within this budget.
 */
const DECODE_BUDGET_MS = 500;

function decodeImageDimensionsWithBudget(file: File): Promise<ImageDimensions | null> {
  return new Promise((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = (value: ImageDimensions | null): void => {
      if (settled) return;
      settled = true;
      if (timer !== undefined) clearTimeout(timer);
      resolve(value);
    };
    timer = setTimeout(() => finish(null), DECODE_BUDGET_MS);
    decodeImageDimensions(file).then(
      (dims) => finish(dims),
      () => finish(null),
    );
  });
}

function ImageBlockEditor({ block, readOnly }: { block: ImageBlock; readOnly?: boolean }): ReactNode {
  const { lessonId } = useLessonEditorContext();
  const visiblePane = useCanvasVisiblePane();
  const reactFlow = useReactFlow();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const upload = useLessonAssetUpload(lessonId);
  const objectUrl = useAssetObjectUrl(block.data.assetId || null);
  const [error, setError] = useState<string | null>(null);
  const [validating, setValidating] = useState(false);
  const [liveWidth, setLiveWidth] = useState<number | null>(null);

  const commitData = useCallback(
    (data: Partial<ImageBlock['data']>): void => {
      useEditorStore.getState().updateBlock(block.id, (prev) => {
        // prev is LessonBlock['data'], we know it's ImageBlock['data'] because block is ImageBlock
        return { ...prev, ...data } as ImageBlock['data'];
      });
    },
    [block.id],
  );

  const pickFile = useCallback((): void => {
    if (readOnly || upload.isPending || validating) return;
    fileInputRef.current?.click();
  }, [readOnly, upload.isPending, validating]);

  /**
   * Commits an uploaded IMAGE asset. Upload and dimension decoding run in
   * parallel: a browser that cannot decode a valid file via createImageBitmap
   * must not prevent the server (which verifies magic bytes) from accepting
   * it. The uploaded File is primed into the shared object-URL cache before
   * the store update, so the picture appears immediately from the local bytes
   * and does not depend on the auth-gated download round-trip.
   */
  const processFile = useCallback(
    (file: File): void => {
      if (readOnly) return;
      // Guard against double-processing: if this block's pick was already processed (e.g., by a
      // previous mount in StrictMode or a remount after unmount), skip.
      if (isImagePickProcessed(block.id)) return;
      upload.reset();
      const metaError = validateImageFileMeta(file);
      if (metaError) {
        setError(imageValidationMessage(metaError));
        return;
      }
      setError(null);
      setValidating(true);
      const containerWidth = containerRef.current?.clientWidth;
      // Fit the initial picture into the CURRENT visible canvas pane (flow
      // units, already zoom/pan-aware): the placement footprint reserved
      // `min(760, paneWidth - 2*pad)` × `min(580, paneHeight - 2*pad)`, so the
      // uploaded image must respect the same width and height budget (minus
      // block chrome) to stay wholly inside the working area at 150% zoom.
      const visible = visiblePane?.() ?? null;
      let availableWidth = containerWidth ?? MAX_IMAGE_DISPLAY_WIDTH;
      let maxHeight = MAX_IMAGE_DISPLAY_HEIGHT;
      if (visible != null) {
        const fitWidth = visible.width - 2 * INSERTION_PADDING;
        if (Number.isFinite(fitWidth) && fitWidth > 0) {
          availableWidth = Math.min(availableWidth, fitWidth);
        }
        const fitHeight =
          visible.height - 2 * INSERTION_PADDING - IMAGE_PLACEMENT_UI_OVERHEAD;
        if (Number.isFinite(fitHeight) && fitHeight > 0) {
          maxHeight = Math.min(maxHeight, fitHeight);
        }
      }
      const uploadPromise = upload.mutateAsync(file);
      const dimensionsPromise = decodeImageDimensionsWithBudget(file);
      Promise.all([uploadPromise, dimensionsPromise])
        .then(([asset, dims]) => {
          if (!asset?.assetUuid) {
            throw new Error('сервер не вернул идентификатор загруженного изображения');
          }
          primeAssetObjectUrl(asset.assetUuid, file);
          const width =
            dims != null
              ? computeInitialDisplayWidth(dims.width, dims.height, availableWidth, maxHeight)
              : block.data.width;
          // Merge with current block data to preserve concurrent edits (alt, caption).
          // Only commit assetId and width; do NOT overwrite alt/caption.
          commitData({
            assetId: asset.assetUuid,
            ...(width != null ? { width } : {}),
          });
          // Mark as processed to prevent any other mount (StrictMode double-mount, remount)
          // from re-processing the same outcome.
          markImagePickProcessed(block.id);
        })
        .catch((cause: unknown) => {
          const detail = cause instanceof Error && cause.message ? cause.message : null;
          setError(
            detail != null
              ? `Не удалось загрузить изображение: ${detail}`
              : 'Не удалось загрузить изображение. Проверьте размер и формат файла.',
          );
        })
        .finally(() => {
          setValidating(false);
        });
    },
    [block.data.width, commitData, readOnly, upload, block.id, visiblePane],
  );

  // One-click flow: the toolbar already opened the native picker synchronously
  // in its click handler (see imagePickRequest). Consume that single-shot
  // outcome here and start the upload — the input itself is module-owned so a
  // node remount while the OS dialog is open cannot lose the selected File.
  //
  // StrictMode-safe & unmount-during-dialog-safe:
  // - Use `peekImagePickOutcome` (non-consuming) on mount.
  // - Subscribe to the promise; in `.finally()` call `clearImagePickOutcome`
  //   AND `markImagePickProcessed` (if file was processed) to release the map entry.
  // - Cleanup does NOT call `clearImagePickOutcome` if the promise hasn't settled.
  //   Instead, it sets a `cancelled` flag to skip `processFile` on late resolution.
  //   The `.finally()` will still run later and clear the map entry.
  // - `isImagePickProcessed` guards against double-processing across mounts.
  // Subscribe to pick version to re-run effect when a new requestImagePick is issued for this block.
  // This handles the case where upload fails and user clicks "Add image" again for the same block.
  const pickVersion = useImagePickVersion(block.id);

  useEffect(() => {
    if (readOnly || block.data.assetId) return;
    // If already processed (e.g., by a previous mount), don't re-subscribe.
    if (isImagePickProcessed(block.id)) return;
    const outcome = peekImagePickOutcome(block.id);
    if (outcome == null) return;
    let cancelled = false;
    void outcome
      .then((result) => {
        if (cancelled) return;
        if (result.status === 'file') processFile(result.file);
      })
      .finally(() => {
        // Always clear the outcome from the map when the promise settles.
        clearImagePickOutcome(block.id);
        // Note: markImagePickProcessed is called inside processFile on success.
        // If the outcome was cancelled or errored, we don't mark as processed,
        // allowing a future requestImagePick on the same block to work.
      });
    // Cleanup: if the effect unmounts before the promise settles, mark as cancelled
    // to prevent a late `processFile` call. Do NOT clear the outcome here — the
    // `.finally()` above will clear it when the promise eventually settles.
    // This ensures that a remount while the dialog is still open will peek the
    // same pending promise and process the file once it resolves.
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [block.id, readOnly, block.data.assetId, pickVersion]);

  const onFileChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0];
    // Reset value so selecting the same file again fires another change.
    event.target.value = '';
    if (!file) return;
    processFile(file);
  };

  const remove = (): void => {
    // Clear processed mark when block is deleted so a future block with same id (unlikely but possible)
    // can work correctly. Also clear any pending outcome.
    clearImagePickOutcome(block.id);
    clearImagePickProcessed(block.id);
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
    // Push-Down / Pull-Up baseline: the card's MEASURED height plus the
    // picture's natural ratio. The height follows the width, so the bottom
    // edge — and everything below — moves by the projected delta on commit.
    const container = containerRef.current;
    const startContainerHeight = container?.getBoundingClientRect().height ?? 0;
    const picture = container?.querySelector('img') ?? null;
    const aspect =
      picture != null && picture.naturalWidth > 0 && picture.naturalHeight > 0
        ? picture.naturalWidth / picture.naturalHeight
        : null;

    const onMove = (moveEvent: PointerEvent): void => {
      setLiveWidth(clampDisplayWidth(startWidth + (moveEvent.clientX - startX) / zoom, maxWidth));
    };
    const onUp = (upEvent: PointerEvent): void => {
      handle.removeEventListener('pointermove', onMove as EventListener);
      handle.removeEventListener('pointercancel', onCancel);
      const finalWidth = clampDisplayWidth(startWidth + (upEvent.clientX - startX) / zoom, maxWidth);
      setLiveWidth(null);
      const heightDelta =
        aspect != null
          ? imageEditorHeightDelta(startContainerHeight, finalWidth, aspect)
          : 0;
      if (finalWidth !== block.data.width) {
        commitData({ width: finalWidth });
        // Only a real width change moves the bottom edge; a click on the
        // handle without movement must never nudge the blocks below by a
        // sub-pixel rounding difference.
        if (heightDelta !== 0) {
          useEditorStore.getState().applyBlockHeightDelta(block.id, heightDelta);
        }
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
      {!readOnly && (
        <input
          ref={fileInputRef}
          type="file"
          accept={IMAGE_FILE_ACCEPT}
          hidden
          aria-hidden="true"
          onChange={onFileChange}
          tabIndex={-1}
        />
      )}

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
                minHeight: IMAGE_EDITOR_MIN_HEIGHT,
                maxHeight: IMAGE_EDITOR_MAX_HEIGHT,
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
                      : { maxWidth: '100%', maxHeight: IMAGE_EDITOR_MAX_HEIGHT, objectFit: 'contain' }),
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
        </>
      ) : (
        <>
          <Box
            onClick={readOnly || pending ? undefined : pickFile}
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
              py: 3,
              px: 2,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 0.75,
              color: 'text.secondary',
              cursor: readOnly || pending ? 'default' : 'pointer',
              '&:hover': { bgcolor: 'action.hover' },
              '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 1 },
            }}
            aria-label={readOnly ? undefined : 'Загрузить изображение'}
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
        </>
      )}

      {!readOnly && block.data.assetId && (
        <Box className="nodrag nopan" sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <TextField
            size="small"
            label="Подпись"
            value={block.data.caption ?? ''}
            onChange={(e) => commitData({ caption: e.target.value.slice(0, 1000) })}
            fullWidth
          />
          <TextField
            size="small"
            label="Alt-текст"
            value={block.data.alt ?? ''}
            onChange={(e) => commitData({ alt: e.target.value.slice(0, 1000) })}
            fullWidth
          />
        </Box>
      )}
    </Box>
  );
}

function ImageBlockRenderer({ block }: { block: ImageBlock }): ReactNode {
  const objectUrl = useAssetObjectUrl(block.data.assetId || null);
  if (!block.data.assetId) return null;
  if (!objectUrl) {
    // Asset present, authenticated download still in flight (e.g. after a
    // reload where `primeAssetObjectUrl` is gone). Keep a visible placeholder
    // instead of returning null so the picture does not "disappear".
    return (
      <Box
        role="status"
        aria-label="Загрузка изображения"
        sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 80 }}
      >
        <CircularProgress size={24} />
      </Box>
    );
  }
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
  description: 'Загрузка и отображение изображений',
  icon: <ImageIcon fontSize="small" />,
  createDefault: () => createImageBlock(),
  render: (block) => <ImageBlockRenderer block={block} />,
  editor: (props) => <ImageBlockEditor {...props} block={props.block} />,
};

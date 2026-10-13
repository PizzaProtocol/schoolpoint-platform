import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, ReactNode } from 'react';
import { Box, IconButton, Tooltip, Typography, CircularProgress, Alert } from '@mui/material';
import {
  PictureAsPdf as PdfIcon,
  Upload as UploadIcon,
  DeleteOutline as DeleteIcon,
  ArrowUpward as MoveTopIcon,
  DragIndicator as DragHandleIcon,
  OpenInNew as OpenPanelIcon,
  CloseFullscreen as CollapseIcon,
} from '@mui/icons-material';
import type { PdfBlock } from '../../model/types';
import type { BlockDefinition } from '../../registry/blockRegistry';
import { createPdfBlock } from '../../model/adapters';
import { loadBlockLayouts, saveBlockLayout } from '../../model/blockLayout';
import { useEditorStore } from '../../model/editorStore';
import { useLessonAssetUpload } from '../../hooks/useLessonAsset';
import { useLessonEditorContext } from '../../components/LessonEditorContext';
import { consumePdfPick } from './pdfPickRequest';
import { LessonPdfHost } from './LessonPdfHost';
import { resolveMoveToTopPosition } from './pdfMoveToTop';
import { commitPdfBlockAsset, resolvePdfExpandToggle } from './pdfBlockCommands';
import { usePdfPanelStore } from '../../model/pdfPanelStore';
import { tokens } from '../../../../shared/design-system/tokens';
import { PDF_FILE_ACCEPT, MAX_PDF_BYTES, pdfValidationMessage, validatePdfFileMeta } from './pdfValidation';

/**
 * PDF block definition (Phase 3: tool + upload; page rendering is Phase 4).
 *
 * The definition registers PDF as a normal built-in block (createDefault,
 * placeholder renderer, palette entry, upload editor). On the canvas a PDF
 * block projects to the `pdf` kind and renders through `PdfNode`, which hosts
 * this editor permanently (the AUDIO precedent) — the editor is the upload
 * dropzone before the asset is committed and the metadata placeholder after.
 * No page rendering happens here: `PdfBlockPlaceholder` only reads persisted
 * metadata (title / page count).
 *
 * The renderer is editor-independent and never touches PDF bytes. Runtime
 * concerns (PDFDocumentProxy, blob URLs, zoom, selection, current page) never
 * enter the block data — see `PdfBlockData`.
 */
function PdfBlockPlaceholder({ block, readOnly, action }: { block: PdfBlock; readOnly?: boolean; action?: ReactNode }): ReactNode {
  const pageHint =
    block.data.pageCount != null && block.data.pageCount > 0
      ? ` · ${block.data.pageCount} стр.`
      : '';
  // Visual-only: same persisted data (title + page count), split into a
  // primary caption + secondary meta so the row reads like the audio player
  // (file name + meta in one line next to the badge). No new data is fetched.
  const titleText = block.data.title ? block.data.title : 'PDF-документ';
  const metaText = pageHint.replace(/^ · /, '');
  // Explicit drag handle: the top strip of the PDF node (grip + title).
  // It carries NO nodrag/nopan, so a press here starts the regular ReactFlow
  // node drag; the viewer below stays nodrag/nopan. Not a ReactFlow
  // `dragHandle` restriction — the node frame stays draggable as before.
  // The optional `action` slot hosts node-level icon buttons (expand toggle):
  // callers keep those buttons nodrag/nopan themselves.
  // Visual-only: compact single-row layout mirroring the audio player —
  // subtle grip + PDF badge left, title + meta centre, actions right.
  // Drag cursors, testids and the `action` slot contract are unchanged.
  return (
    <Box
      className="pdf-drag-handle"
      data-testid="pdf-drag-handle"
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        flex: 1,
        minWidth: 0,
        p: 0,
        cursor: readOnly ? 'default' : 'grab',
        userSelect: 'none',
        '&:active': { cursor: readOnly ? 'default' : 'grabbing' },
      }}
    >
      <DragHandleIcon sx={{ flexShrink: 0, color: 'text.disabled', fontSize: 16 }} />
      <Box
        aria-hidden="true"
        sx={{
          width: 28,
          height: 28,
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: `${tokens.radius.button}px`,
          bgcolor: 'action.hover',
          border: '1px solid',
          borderColor: 'divider',
          color: 'error.main',
        }}
      >
        <PdfIcon sx={{ fontSize: 16 }} />
      </Box>
      <Box sx={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'baseline', gap: 0.75, overflow: 'hidden' }}>
        <Typography
          variant="body2"
          title={block.data.title ? `${block.data.title}${pageHint}` : undefined}
          sx={{ flexShrink: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 600, color: 'text.primary', fontSize: 13 }}
        >
          {titleText}
        </Typography>
        {metaText !== '' && (
          <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
            {metaText}
          </Typography>
        )}
      </Box>
      {action}
    </Box>
  );
}

export const pdfBlockDefinition: BlockDefinition<PdfBlock> = {
  type: 'PDF',
  label: 'PDF',
  description: 'PDF-документ для урока',
  icon: <PdfIcon fontSize="small" />,
  createDefault: () => createPdfBlock(),
  // Static (non-canvas) renderer is inherently non-interactive: no drag is
  // possible there, so the strip renders without the grab affordance.
  render: (block) => <PdfBlockPlaceholder block={block} readOnly />,
  editor: (props) => <PdfBlockEditor {...props} block={props.block} />,
};

/**
 * PDF block editor (Phase 3: tool + upload only, no page rendering).
 *
 * PERSISTED (block.data): `assetId` + optional `title`/`pageCount`/
 * `sourcePageIndices`/`initialPageIndex` + `fields`/`annotations` (empty until
 * Phase 4). NOTHING else — no bytes, no blob URLs, no PDF.js objects.
 *
 * Cancel semantics (Phase 3 contract): dismissing the file picker for a
 * freshly created block removes the shell, so cancel creates no block at
 * all. Validation/upload errors keep the shell with an inline error (the
 * AUDIO/FILE pattern) — the shell stays editor-transient and is omitted from
 * the save payload, so no asset-less block ever reaches persistence.
 */
export function PdfBlockEditor({ block, readOnly }: { block: PdfBlock; readOnly?: boolean }): ReactNode {
  const { lessonId } = useLessonEditorContext();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const upload = useLessonAssetUpload(lessonId);
  const [error, setError] = useState<string | null>(null);

  const commitData = (assetUuid: string, fileName: string): void => {
    // Single implementation lives in `pdfBlockCommands` (shared with the
    // panel header menu) — same guards, same store write, no duplication.
    commitPdfBlockAsset(block.id, assetUuid, fileName);
  };

  const cancelFreshShell = (): void => {
    useEditorStore.getState().deleteBlock(block.id);
  };

  const pickFile = (): void => fileInputRef.current?.click();

  /**
   * Shared handling for a user-chosen file, whether it arrives through the
   * editor's own input (`onFileChange`: dropzone click, Replace button —
   * both explicit user gestures) or through the Add-flow synchronous picker
   * (`consumePdfPick` below). Validation, upload and commit are identical;
   * only the picker opening differs.
   */
  const handlePickedFile = (file: File | undefined): void => {
    if (!file) return;
    const metaError = validatePdfFileMeta(file);
    if (metaError) {
      setError(pdfValidationMessage(metaError));
      return;
    }
    setError(null);
    upload.mutate(file, {
      onSuccess: (asset) => {
        commitData(asset.assetUuid, file.name);
      },
    });
  };

  // One-click flow: the palette/canvas toolbar already opened the native
  // picker synchronously inside the Add click (see `requestPdfPick`) — the
  // outcome arrives here as a promise. Consuming it starts validation/upload,
  // which needs no user activation, so this effect never calls `input.click()`
  // and never touches browser activation state. A `cancelled` outcome removes
  // the fresh asset-less shell; a committed block is never deleted here
  // because Replace uses the editor's own input, never this handoff.
  // Single-shot by construction; the `consumedRef` gate keeps StrictMode
  // double-effects from attaching the outcome twice.
  const consumedRef = useRef(false);
  useEffect(() => {
    if (readOnly || block.data.assetId) return;
    if (consumedRef.current) return;
    const outcome = consumePdfPick(block.id);
    if (outcome == null) return;
    consumedRef.current = true;
    void outcome.then((result) => {
      if (result.status === 'cancelled') {
        const current = useEditorStore.getState().document.blocks.find((b) => b.id === block.id);
        if (current?.type === 'PDF' && !current.data.assetId) {
          cancelFreshShell();
        }
        return;
      }
      handlePickedFile(result.file);
    });
    // Mount-only: the handoff is single-shot by construction.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onFileChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0];
    event.target.value = '';
    // No file (dismissed dropzone/Replace dialog in browsers that report it
    // as an empty change): a re-pick keeps existing state untouched. Fresh
    // Add-flow shells are cleaned up through the `cancelled` handoff above,
    // never here, so this path can never delete a block.
    handlePickedFile(file);
  };

  const remove = (): void => {
    useEditorStore.getState().deleteBlock(block.id);
  };

  // Expanded-panel state (ephemeral UI state in pdfPanelStore, never document
  // state): when this block is docked (expanded AND not collapsed),
  // LessonPdfHost portals its viewer into PdfPanelDock and the node below
  // renders compact. In COLLAPSED the dock is not mounted: the node renders
  // as an ordinary compact canvas node (tight in-chain adjacency) while the
  // viewer runtime parks invisibly. Toggle only flips panel state — no
  // position, size, data or runtime changes. Three states, one button:
  // closed → open maximized; collapsed-inline → back to maximized;
  // docked → close. The open affordance deliberately uses OpenInNew (not
  // OpenInFull): OpenInFull is reserved for the dock header's takeover
  // toggle, so two visually identical "expand" icons can never be mistaken
  // for each other.
  const expanded = usePdfPanelStore((state) => state.expandedBlockId === block.id);
  const collapsed = usePdfPanelStore((state) => state.isCollapsed);
  const docked = expanded && !collapsed;
  const openPanel = usePdfPanelStore((state) => state.open);
  const closePanel = usePdfPanelStore((state) => state.close);
  const setMaximized = usePdfPanelStore((state) => state.setMaximized);
  const expandPanel = usePdfPanelStore((state) => state.expandPanel);
  const toggleExpanded = (): void => {
    const action = resolvePdfExpandToggle(expanded, collapsed);
    if (action === 'close') closePanel();
    else if (action === 'expand-panel') expandPanel();
    else {
      openPanel(block.id);
      setMaximized(true);
    }
  };
  const expandToggle = (
    <Tooltip title={docked ? 'Свернуть панель' : 'Открыть PDF-панель'}>
      <IconButton
        className="nodrag nopan"
        size="small"
        aria-label={docked ? 'Свернуть панель' : 'Открыть PDF-панель'}
        onPointerDownCapture={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          toggleExpanded();
        }}
        sx={{
          width: 28,
          height: 28,
          flexShrink: 0,
          color: 'text.secondary',
          bgcolor: 'transparent',
          '&:hover': { bgcolor: 'action.hover' },
        }}
      >
        {docked ? <CollapseIcon fontSize="small" /> : <OpenPanelIcon fontSize="small" />}
      </IconButton>
    </Tooltip>
  );

  /**
   * «Переместить наверх»: делает этот PDF верхним Canvas-блоком, меняя
   * только его `position.y` через canonical `setBlockPositions()` (тот же
   * путь, что и обычный drag-stop). X, размеры, assetId, порядок массива
   * blocks и PDF runtime не затрагиваются. Читает актуальное состояние
   * store через `getState()` (защита от stale closure после upload).
   * В readOnly недоступна (кнопка не рендерится + guard store).
   */
  const moveToTop = (): void => {
    const store = useEditorStore.getState();
    if (store.readOnly) return;
    const current = store.document.blocks.find((candidate) => candidate.id === block.id);
    if (current == null) return;
    const otherPositions = store.document.blocks
      .filter((candidate) => candidate.id !== block.id)
      .map((candidate) => candidate.position);
    const target = resolveMoveToTopPosition(current.position, otherPositions);
    if (target == null) return;
    store.setBlockPositions([{ id: block.id, x: target.x, y: target.y }]);
    // Зеркалим в layout overlay, сохраняя размеры (контракт drag-stop:
    // entry мержится, а не заменяется голой позицией). При покое адаптер
    // читает block.position, overlay x/y инертны.
    const existing = loadBlockLayouts(lessonId).get(block.id);
    saveBlockLayout(lessonId, block.id, {
      x: target.x,
      y: target.y,
      ...(existing?.width !== undefined ? { width: existing.width } : {}),
      ...(existing?.height !== undefined ? { height: existing.height } : {}),
      ...(existing?.insertion !== undefined ? { insertion: existing.insertion } : {}),
    });
  };

  const pending = upload.isPending;

  if (!block.data.assetId) {
    // An asset-less shell is transient editor state (fresh block, cancelled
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
            accept={PDF_FILE_ACCEPT}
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
          aria-label={readOnly ? undefined : 'Загрузить PDF'}
        >
          {pending ? <CircularProgress size={24} /> : readOnly ? <PdfIcon /> : <UploadIcon />}
          <Typography variant="body2">
            {pending ? 'Загрузка…' : readOnly ? 'PDF' : 'Загрузить PDF'}
          </Typography>
          <Typography variant="caption" color="text.disabled">
            {readOnly
              ? 'PDF-документ не прикреплён'
              : `PDF · до ${Math.round(MAX_PDF_BYTES / (1024 * 1024))} МБ`}
          </Typography>
        </Box>
        {error != null && (
          <Alert severity="error" sx={{ py: 0.25 }}>
            {error}
          </Alert>
        )}
        {upload.isError && (
          <Alert severity="error" sx={{ py: 0.25 }}>
            Не удалось загрузить PDF. Проверьте размер и формат или повторите попытку.
          </Alert>
        )}
      </Box>
    );
  }

  // Interaction zones (ReactFlow drag contract):
  // - CONTENT (title + PDF viewer): the viewer subtree itself carries
  //   `nodrag nopan` (see `LessonPdfHost`) so PDF gestures (field
  //   drag-create, strokes, TEXT_BOX move/resize) never start a node drag;
  //   the surrounding chrome (title, padding, controls) still drags it.
  // - CONTROLS (replace/delete buttons): nodrag nopan, so pressing a button
  //   never starts a node drag or a canvas pan.
  // The asset-less shell above stays fully nodrag (the dropzone IS the upload
  // control — same contract as the AUDIO editor root).
  // Visual-only: compact single-row card mirroring `SchoolPointAudioPlayer`
  // (paper surface, divider border, button-radius token). Handlers, store
  // writes, testids and the drag contract are unchanged — only container
  // styling and Button → IconButton presentation changed.
  return (
    <Box
      sx={{
        minWidth: 0,
        width: '100%',
        bgcolor: 'background.paper',
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: `${tokens.radius.button}px`,
        px: 1.25,
        py: 0.75,
        display: 'flex',
        flexDirection: 'column',
        gap: 0.5,
      }}
    >
      {!readOnly && (
        <input
          ref={fileInputRef}
          type="file"
          accept={PDF_FILE_ACCEPT}
          hidden
          aria-hidden="true"
          onChange={onFileChange}
          tabIndex={-1}
        />
      )}
      <Box data-testid="pdf-content" sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, minWidth: 0 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, minWidth: 0 }}>
          <PdfBlockPlaceholder block={block} readOnly={readOnly} action={expandToggle} />
          {!readOnly && (
            <Box
              className="nodrag nopan"
              data-testid="pdf-controls"
              sx={{ display: 'flex', alignItems: 'center', gap: 0.25, flexShrink: 0 }}
            >
              <Tooltip title="Переместить наверх">
                <IconButton
                  size="small"
                  onClick={moveToTop}
                  aria-label="Переместить наверх"
                  onPointerDownCapture={(event) => event.stopPropagation()}
                  sx={{
                    width: 28,
                    height: 28,
                    flexShrink: 0,
                    color: 'text.secondary',
                    bgcolor: 'transparent',
                    '&:hover': { bgcolor: 'action.hover' },
                  }}
                >
                  <MoveTopIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title="Заменить">
                <span>
                  <IconButton
                    size="small"
                    onClick={pickFile}
                    disabled={pending}
                    aria-label="Заменить"
                    onPointerDownCapture={(event) => event.stopPropagation()}
                    sx={{
                      width: 28,
                      height: 28,
                      flexShrink: 0,
                      color: 'text.secondary',
                      bgcolor: 'transparent',
                      '&:hover': { bgcolor: 'action.hover' },
                    }}
                  >
                    <UploadIcon fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
              <Tooltip title="Удалить">
                <IconButton
                  size="small"
                  onClick={remove}
                  aria-label="Удалить"
                  onPointerDownCapture={(event) => event.stopPropagation()}
                  sx={{
                    width: 28,
                    height: 28,
                    flexShrink: 0,
                    color: 'text.secondary',
                    bgcolor: 'transparent',
                    '&:hover': { bgcolor: 'action.hover', color: 'error.main' },
                  }}
                >
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </Box>
          )}
        </Box>
        {docked && (
          <Typography variant="caption" color="text.secondary" sx={{ px: 0.25 }}>
            Открыто в панели — основная работа с документом там.
          </Typography>
        )}
        {/* LessonPdfHost stays mounted unconditionally: when docked it
            portals its viewer into PdfPanelDock (same runtime instance, no
            reload); its inline shell is then empty and zero-height.
            Collapsed parks the viewer invisibly and the node below renders
            the compact placeholder like any other canvas block. */}
        <LessonPdfHost block={block} readOnly={readOnly} />
      </Box>
      {upload.isError && (
        <Alert severity="error" sx={{ py: 0.25 }}>
          Не удалось загрузить PDF. Проверьте размер и формат или повторите попытку.
        </Alert>
      )}
    </Box>
  );
}


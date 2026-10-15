import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, ReactNode } from 'react';
import { Alert, Box, CircularProgress, IconButton, Tooltip, Typography } from '@mui/material';
import {
  ArrowUpward as MoveTopIcon,
  CloseFullscreen as CollapseIcon,
  DeleteOutline as DeleteIcon,
  DragIndicator as DragHandleIcon,
  MenuBook as EpubIcon,
  OpenInNew as OpenPanelIcon,
  Upload as UploadIcon,
} from '@mui/icons-material';
import type { EpubBlock } from '../../model/types';
import type { BlockDefinition } from '../../registry/blockRegistry';
import { createEpubBlock } from '../../model/adapters';
import { loadBlockLayouts, saveBlockLayout } from '../../model/blockLayout';
import { useEditorStore } from '../../model/editorStore';
import { useLessonAssetUpload } from '../../hooks/useLessonAsset';
import { useLessonEditorContext } from '../../components/LessonEditorContext';
import { consumeEpubPick } from './epubPickRequest';
import { LessonEpubHost } from './LessonEpubHost';
// Pure canvas-geometry resolver (no PDF domain inside despite the path):
// "move to top" means the same for every block kind — reuse, don't fork.
import { resolveMoveToTopPosition } from '../pdf/pdfMoveToTop';
import { commitEpubBlockAsset, deleteEpubBlock, resolveEpubExpandToggle } from './epubBlockCommands';
import { usePdfPanelStore } from '../../model/pdfPanelStore';
import { tokens } from '../../../../shared/design-system/tokens';
import { EPUB_FILE_ACCEPT, MAX_EPUB_BYTES, epubValidationMessage, validateEpubFileMeta } from './epubValidation';

/**
 * EPUB block definition (PDF `pdfBlockDefinition` precedent).
 *
 * The definition registers EPUB as a normal built-in block (createDefault,
 * placeholder renderer, palette entry, upload editor). On the canvas an EPUB
 * block projects to the `epub` kind and renders through `EpubNode`, which
 * hosts this editor permanently (the AUDIO/PDF precedent) — the editor is
 * the upload dropzone before the asset is committed and the compact card
 * after. The book itself renders only in the unified document panel
 * (`LessonEpubHost` portals there); the node below stays a compact strip.
 *
 * PERSISTED (block.data): `assetId` + optional `title` +
 * `initialEpubLocation` (author's initial position). NOTHING else — no
 * bytes, no CFI progress, no epub.js objects (see `EpubBlockData`).
 */

function EpubBlockPlaceholder({ block, readOnly, action }: { block: EpubBlock; readOnly?: boolean; action?: ReactNode }): ReactNode {
  // Visual-only: persisted data (title), split into a primary caption +
  // secondary meta so the row reads like the PDF/audio rows (file name +
  // format badge). No new data is fetched.
  const titleText = block.data.title ? block.data.title : 'EPUB-книга';
  // Explicit drag handle: the top strip of the EPUB node (grip + title).
  // It carries NO nodrag/nopan, so a press here starts the regular ReactFlow
  // node drag; the viewer below stays nodrag/nopan. Not a ReactFlow
  // `dragHandle` restriction — the node frame stays draggable as before.
  // The optional `action` slot hosts node-level icon buttons (expand toggle):
  // callers keep those buttons nodrag/nopan themselves.
  return (
    <Box
      className="epub-drag-handle"
      data-testid="epub-drag-handle"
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
          color: 'primary.main',
        }}
      >
        <EpubIcon sx={{ fontSize: 16 }} />
      </Box>
      <Box sx={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'baseline', gap: 0.75, overflow: 'hidden' }}>
        <Typography
          variant="body2"
          title={block.data.title ? `${block.data.title} · EPUB` : undefined}
          sx={{ flexShrink: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 600, color: 'text.primary', fontSize: 13 }}
        >
          {titleText}
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
          EPUB
        </Typography>
      </Box>
      {action}
    </Box>
  );
}

export const epubBlockDefinition: BlockDefinition<EpubBlock> = {
  type: 'EPUB',
  label: 'EPUB',
  description: 'Электронная книга для урока',
  icon: <EpubIcon fontSize="small" />,
  createDefault: () => createEpubBlock(),
  // Static (non-canvas) renderer is inherently non-interactive: no drag is
  // possible there, so the strip renders without the grab affordance.
  render: (block) => <EpubBlockPlaceholder block={block} readOnly />,
  editor: (props) => <EpubBlockEditor {...props} block={props.block} />,
};

/**
 * EPUB block editor (PDF `PdfBlockEditor` precedent: tool + upload shell,
 * committed card, panel toggle, move-to-top, replace/delete).
 *
 * Cancel semantics: dismissing the file picker for a freshly created block
 * removes the shell, so cancel creates no block at all. Validation/upload
 * errors keep the shell with an inline error — the shell stays
 * editor-transient and is omitted from the save payload, so no asset-less
 * block ever reaches persistence.
 */
export function EpubBlockEditor({ block, readOnly }: { block: EpubBlock; readOnly?: boolean }): ReactNode {
  const { lessonId } = useLessonEditorContext();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const upload = useLessonAssetUpload(lessonId);
  const [error, setError] = useState<string | null>(null);

  const cancelFreshShell = (): void => {
    useEditorStore.getState().deleteBlock(block.id);
  };

  const pickFile = (): void => fileInputRef.current?.click();

  /**
   * Shared handling for a user-chosen file, whether it arrives through the
   * editor's own input (`onFileChange`: dropzone click, Replace button —
   * both explicit user gestures) or through the Add-flow synchronous picker
   * (`consumeEpubPick` below). Validation, upload and commit are identical;
   * only the picker opening differs. Client validation is early feedback
   * only — the server re-validates magic bytes + full OCF structure.
   */
  const handlePickedFile = (file: File | undefined): void => {
    if (!file) return;
    const metaError = validateEpubFileMeta(file);
    if (metaError) {
      setError(epubValidationMessage(metaError));
      return;
    }
    setError(null);
    upload.mutate(file, {
      onSuccess: (asset) => {
        commitEpubBlockAsset(block.id, asset.assetUuid, file.name);
      },
    });
  };

  // One-click flow: the palette/canvas toolbar already opened the native
  // picker synchronously inside the Add click (see `requestEpubPick`) — the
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
    const outcome = consumeEpubPick(block.id);
    if (outcome == null) return;
    consumedRef.current = true;
    void outcome.then((result) => {
      if (result.status === 'cancelled') {
        const current = useEditorStore.getState().document.blocks.find((b) => b.id === block.id);
        if (current?.type === 'EPUB' && !current.data.assetId) {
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
    deleteEpubBlock(block.id);
  };

  // Unified-panel state (ephemeral UI state in pdfPanelStore, never document
  // state): when this block is the active document (expanded as EPUB, not
  // collapsed), LessonEpubHost portals its viewer into PdfPanelDock and the
  // node below renders compact. Toggle only flips panel state — no position,
  // size, data or runtime changes. Three states, one button: closed → open
  // maximized; collapsed-inline → back to maximized; docked → close.
  const expanded = usePdfPanelStore(
    (state) => state.expandedBlockId === block.id && state.expandedBlockKind === 'EPUB',
  );
  const collapsed = usePdfPanelStore((state) => state.isCollapsed);
  const docked = expanded && !collapsed;
  const openPanel = usePdfPanelStore((state) => state.open);
  const closePanel = usePdfPanelStore((state) => state.close);
  const setMaximized = usePdfPanelStore((state) => state.setMaximized);
  const expandPanel = usePdfPanelStore((state) => state.expandPanel);
  const toggleExpanded = (): void => {
    const action = resolveEpubExpandToggle(expanded, collapsed);
    if (action === 'close') closePanel();
    else if (action === 'expand-panel') expandPanel();
    else {
      openPanel(block.id, 'EPUB');
      setMaximized(true);
    }
  };
  const expandToggle = (
    <Tooltip title={docked ? 'Свернуть панель' : 'Открыть EPUB-панель'}>
      <IconButton
        className="nodrag nopan"
        size="small"
        aria-label={docked ? 'Свернуть панель' : 'Открыть EPUB-панель'}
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
   * «Переместить наверх»: делает этот EPUB верхним Canvas-блоком, меняя
   * только его `position.y` через canonical `setBlockPositions()` (тот же
   * путь, что и обычный drag-stop). X, размеры, assetId, порядок массива
   * blocks и EPUB runtime не затрагиваются. Читает актуальное состояние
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
            accept={EPUB_FILE_ACCEPT}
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
          aria-label={readOnly ? undefined : 'Загрузить EPUB'}
        >
          {pending ? <CircularProgress size={24} /> : readOnly ? <EpubIcon /> : <UploadIcon />}
          <Typography variant="body2">
            {pending ? 'Загрузка…' : readOnly ? 'EPUB' : 'Загрузить EPUB'}
          </Typography>
          <Typography variant="caption" color="text.disabled">
            {readOnly
              ? 'EPUB-книга не прикреплена'
              : `EPUB · до ${Math.round(MAX_EPUB_BYTES / (1024 * 1024))} МБ`}
          </Typography>
        </Box>
        {error != null && (
          <Alert severity="error" sx={{ py: 0.25 }}>
            {error}
          </Alert>
        )}
        {upload.isError && (
          <Alert severity="error" sx={{ py: 0.25 }}>
            Не удалось загрузить EPUB. Проверьте размер и формат или повторите попытку.
          </Alert>
        )}
      </Box>
    );
  }

  // Interaction zones (ReactFlow drag contract, PDF precedent):
  // - CONTENT (title + EPUB viewer): the viewer subtree itself carries
  //   `nodrag nopan` (see `LessonEpubHost`) so reading gestures never start
  //   a node drag; the surrounding chrome (title, padding, controls) still
  //   drags it.
  // - CONTROLS (replace/delete buttons): nodrag nopan, so pressing a button
  //   never starts a node drag or a canvas pan.
  // The asset-less shell above stays fully nodrag (the dropzone IS the upload
  // control — same contract as the AUDIO/PDF editor roots).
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
          accept={EPUB_FILE_ACCEPT}
          hidden
          aria-hidden="true"
          onChange={onFileChange}
          tabIndex={-1}
        />
      )}
      <Box data-testid="epub-content" sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, minWidth: 0 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, minWidth: 0 }}>
          <EpubBlockPlaceholder block={block} readOnly={readOnly} action={expandToggle} />
          {!readOnly && (
            <Box
              className="nodrag nopan"
              data-testid="epub-controls"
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
            Открыто в панели — чтение и навигация там.
          </Typography>
        )}
        {/* LessonEpubHost stays mounted unconditionally: when docked it
            portals its viewer into PdfPanelDock (same runtime instance, no
            reload); its inline shell is then empty and zero-height.
            Collapsed parks the viewer invisibly and the node below renders
            the compact placeholder like any other canvas block. */}
        <LessonEpubHost block={block} readOnly={readOnly} />
      </Box>
      {upload.isError && (
        <Alert severity="error" sx={{ py: 0.25 }}>
          Не удалось загрузить EPUB. Проверьте размер и формат или повторите попытку.
        </Alert>
      )}
    </Box>
  );
}

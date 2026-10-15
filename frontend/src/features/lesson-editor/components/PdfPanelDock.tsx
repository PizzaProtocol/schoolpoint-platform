import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, ReactNode } from 'react';
import { Box, IconButton, Menu, MenuItem, Tooltip, Typography } from '@mui/material';
import {
  Close as CollapseIcon,
  Remove as MinimizeIcon,
  MoreVert as PanelMenuIcon,
  OpenInFull as MaximizeIcon,
  ExpandLess as HideToolbarIcon,
  ExpandMore as ShowToolbarIcon,
} from '@mui/icons-material';
import { useEditorBlock, useEditorReadOnly } from '../model/editorStore';
import { useLessonEditorContext } from './LessonEditorContext';
import { usePdfPanelStore } from '../model/pdfPanelStore';
import type { DocumentPanelKind } from '../model/pdfPanelStore';
import { useLessonDocument } from '../hooks/useLessonDocument';
import type { LessonDocumentResponseDto } from '../api/lessonDocumentDto';
import { useLessonAssetUpload } from '../hooks/useLessonAsset';
import { commitPdfBlockAsset, deletePdfBlock } from '../blocks/pdf/pdfBlockCommands';
import { PDF_FILE_ACCEPT, pdfValidationMessage, validatePdfFileMeta } from '../blocks/pdf/pdfValidation';
import { commitEpubBlockAsset, deleteEpubBlock } from '../blocks/epub/epubBlockCommands';
import { EPUB_FILE_ACCEPT, epubValidationMessage, validateEpubFileMeta } from '../blocks/epub/epubValidation';
import type { EpubBlock, PdfBlock } from '../model/types';

/**
 * Docked unified-document panel (PDF + EPUB, presentation layer only).
 *
 * (Historic `Pdf*` names kept — testids, store hook and slot are stable, so
 * every existing PDF consumer keeps working. Comments below say "document"
 * where the behavior is kind-agnostic.)
 *
 * The panel owns NO document runtime: the host (`LessonPdfHost` /
 * `LessonEpubHost`) stays mounted inside its canvas node and portals its
 * viewer DOM into the target div below (see the portal branch in the
 * hosts). Switching dock / maximizing only moves DOM containers — the
 * instance, reading position, zoom, annotations and fields survive
 * untouched. This dock mounts only while docked (expanded, not collapsed):
 * COLLAPSED renders no panel at all — the block lives as an ordinary
 * compact canvas node (see `LessonEditor`).
 *
 * Layout: a flex sibling of the canvas (never an overlay over it, never a
 * ReactFlow node), so canvas positions, sizes and the viewport are unaffected.
 * Exactly one panel exists at a time (the store holds a single
 * `expandedBlockId` + kind); a deleted or unknown block auto-collapses.
 */

/**
 * Structural scan of the SERVER document for a document block id of the
 * expected kind (no full validation — hydration owns that via
 * `payloadToDocument`). Returns false when the server state is unknown (no
 * draft yet) or unparseable: absence can only be confirmed against a
 * resolved `blocks` array.
 */
function serverContentHasDocumentBlock(
  document: LessonDocumentResponseDto,
  blockId: string,
  kind: DocumentPanelKind,
): boolean {
  const content = document.draft?.content;
  if (typeof content !== 'object' || content == null) return false;
  const blocks = (content as { blocks?: unknown }).blocks;
  if (!Array.isArray(blocks)) return false;
  return blocks.some(
    (entry) =>
      typeof entry === 'object' &&
      entry != null &&
      (entry as { id?: unknown }).id === blockId &&
      (entry as { type?: unknown }).type === kind,
  );
}

export function PdfPanelDock(): ReactNode {
  const { lessonId, topicId } = useLessonEditorContext();
  const expandedBlockId = usePdfPanelStore((state) => state.expandedBlockId);
  // Legacy tolerance: a programmatically set id without a kind (older tests,
  // direct setState) reads as PDF — the only kind that existed then.
  const expandedKind = usePdfPanelStore((state) => state.expandedBlockKind ?? 'PDF');
  const close = usePdfPanelStore((state) => state.close);
  const isMaximized = usePdfPanelStore((state) => state.isMaximized);
  const toggleMaximized = usePdfPanelStore((state) => state.toggleMaximized);
  const collapsePanel = usePdfPanelStore((state) => state.collapsePanel);
  const isToolbarHidden = usePdfPanelStore((state) => state.isToolbarHidden);
  const toggleToolbarHidden = usePdfPanelStore((state) => state.toggleToolbarHidden);
  const setPanelEl = usePdfPanelStore((state) => state.setPanelEl);
  const syncError = usePdfPanelStore((state) => state.syncError);
  const block = useEditorBlock(expandedBlockId);
  const readOnly = useEditorReadOnly();
  const upload = useLessonAssetUpload(lessonId);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [replaceError, setReplaceError] = useState<string | null>(null);

  // A block that no longer exists (deleted, or a stale server-state id after
  // the block was removed) cannot stay expanded — collapse quietly.
  //
  // Hydration-gap guard: on (re)load the editor store is empty until the
  // document GET resolves, while the server editor-state may already have
  // restored `expandedBlockId`. Closing on a store miss alone would clear a
  // just-restored id before hydration brings the block back, so the PDF
  // would reopen inline even though the server holds it expanded. The close
  // (which also persists the collapsed state server-side via the sync hook)
  // is therefore certain-only:
  // - the block was seen in the store this lesson lifecycle (user delete or
  //   explicit server-version load removed it afterwards), or
  // - the server document resolved AND its content has no such PDF block.
  // While the document state is unknown the stored id is kept untouched.
  const seenExpandedRef = useRef(false);
  useEffect(() => {
    seenExpandedRef.current = false;
  }, [lessonId]);
  useEffect(() => {
    if (block?.type === expandedKind) seenExpandedRef.current = true;
  }, [block, expandedKind]);
  const serverDocument = useLessonDocument(topicId > 0 ? topicId : null, lessonId > 0 ? lessonId : null).data;
  useEffect(() => {
    if (expandedBlockId == null || (block != null && block.type === expandedKind)) return;
    if (seenExpandedRef.current) {
      close();
      return;
    }
    if (serverDocument === undefined) return;
    if (!serverContentHasDocumentBlock(serverDocument, expandedBlockId, expandedKind)) {
      close();
    }
  }, [expandedBlockId, expandedKind, block, close, serverDocument]);

  // Stable ref callback: inline arrows would detach/reattach the portal
  // target on every render (portal flapping without remount, but churn).
  const panelRef = useCallback(
    (el: HTMLDivElement | null) => {
      setPanelEl(el);
    },
    [setPanelEl],
  );

  if (lessonId <= 0 || expandedBlockId == null || block == null || block.type !== expandedKind) {
    return null;
  }
  const isEpub = expandedKind === 'EPUB';
  const docBlock = block as PdfBlock | EpubBlock;
  const title = isEpub
    ? ((docBlock as EpubBlock).data.title ? (docBlock as EpubBlock).data.title : 'EPUB-книга')
    : ((docBlock as PdfBlock).data.title ? (docBlock as PdfBlock).data.title : 'PDF-документ');

  // Panel header menu (⋮): Replace/Delete reuse the SINGLE shared command
  // implementation per kind (`pdfBlockCommands` / `epubBlockCommands`) — the
  // same functions the canvas node uses, so no divergent logic can appear.
  const closeMenu = (): void => setMenuAnchor(null);

  const handleReplaceFile = (file: File | undefined): void => {
    if (!file) return;
    if (isEpub) {
      const metaError = validateEpubFileMeta(file);
      if (metaError) {
        setReplaceError(epubValidationMessage(metaError));
        return;
      }
      setReplaceError(null);
      // Existing upload pipeline (same hook + same commit as the node):
      // block id/position unchanged, panel stays bound to the same block.
      upload.mutate(file, {
        onSuccess: (asset) => {
          commitEpubBlockAsset(docBlock.id, asset.assetUuid, file.name);
        },
      });
      return;
    }
    const metaError = validatePdfFileMeta(file);
    if (metaError) {
      setReplaceError(pdfValidationMessage(metaError));
      return;
    }
    setReplaceError(null);
    // Existing upload pipeline (same hook + same commit as the node):
    // block id/position unchanged, panel stays bound to the same block.
    upload.mutate(file, {
      onSuccess: (asset) => {
        commitPdfBlockAsset(docBlock.id, asset.assetUuid, file.name);
      },
    });
  };

  const onReplaceFileChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0];
    event.target.value = '';
    handleReplaceFile(file);
  };

  const handleDelete = (): void => {
    closeMenu();
    // Standard project delete flow (shared command per kind) + explicit panel
    // close: no empty header remains, no new block is created.
    if (isEpub) {
      deleteEpubBlock(docBlock.id);
    } else {
      deletePdfBlock(docBlock.id);
    }
    close();
  };

  return (
    <Box
      data-testid="pdf-panel-dock"
      sx={{
        display: 'flex',
        flexDirection: 'column',
        // Sizing (40% of the editor area) is owned by the stable slot in
        // LessonEditor; the dock itself fills the slot on any axis, so TOP
        // (column parent) and LEFT/RIGHT (row parent) share one mount.
        flex: 1,
        minWidth: 0,
        minHeight: 0,
        borderRadius: 2,
        bgcolor: 'background.paper',
        border: '1px solid',
        borderColor: 'divider',
        overflow: 'hidden',
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 0.5,
          px: 1,
          py: 0.5,
          borderBottom: '1px solid',
          borderColor: 'divider',
          flexShrink: 0,
        }}
      >
        <Typography variant="subtitle2" sx={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {title}
        </Typography>
        {/* Block actions moved from the (hidden while open) canvas node:
            filename ⋮ −/+ X. Same commands as the node, no duplicates. */}
        {!readOnly && (
          <>
            <Tooltip title={isEpub ? 'Действия с EPUB' : 'Действия с PDF'}>
              <IconButton
                size="small"
                aria-label={isEpub ? 'Действия с EPUB' : 'Действия с PDF'}
                aria-haspopup="menu"
                onClick={(event) => {
                  event.stopPropagation();
                  setMenuAnchor(event.currentTarget);
                }}
              >
                <PanelMenuIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <Menu anchorEl={menuAnchor} open={menuAnchor != null} onClose={closeMenu}>
              <MenuItem
                disabled={upload.isPending}
                onClick={() => {
                  closeMenu();
                  replaceInputRef.current?.click();
                }}
              >
                {isEpub ? 'Заменить EPUB' : 'Заменить PDF'}
              </MenuItem>
              <MenuItem onClick={handleDelete}>{isEpub ? 'Удалить EPUB' : 'Удалить PDF'}</MenuItem>
            </Menu>
            <input
              ref={replaceInputRef}
              type="file"
              accept={isEpub ? EPUB_FILE_ACCEPT : PDF_FILE_ACCEPT}
              hidden
              aria-hidden="true"
              onChange={onReplaceFileChange}
              tabIndex={-1}
            />
          </>
        )}
        {/* Presentation-state switch (no runtime, no viewport changes):
            - NORMAL → MAXIMIZED via `toggleMaximized()` (40% ↔ 100%).
            - MAXIMIZED → COLLAPSED via `collapsePanel()` (panel unmounts,
              block falls back to its compact canvas node). Deliberately NOT
              `toggleMaximized()`: collapsing must atomically set
              `{ isMaximized: false, isCollapsed: true }`.
            The close (X) button below is the only action that calls
            `close()` and fully removes the panel. */}
        {/* Toolbar visibility (PDF view chrome only — the EPUB reader owns
            its own toolbar inside the viewer): hides the `PdfToolbar` row
            inside the docked PDF viewer so the document takes the freed
            space (collapse upward); the PDF runtime — page, zoom, tool,
            annotations — stays mounted and returns untouched. Persisted per
            lesson, works in NORMAL and MAXIMIZED alike. */}
        {!isEpub && (
          <Tooltip title={isToolbarHidden ? 'Показать панель инструментов' : 'Скрыть панель инструментов'}>
            <IconButton
              className="nodrag nopan"
              size="small"
              aria-label={isToolbarHidden ? 'Показать панель инструментов' : 'Скрыть панель инструментов'}
              aria-pressed={isToolbarHidden}
              onPointerDownCapture={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                toggleToolbarHidden();
              }}
            >
              {isToolbarHidden ? <ShowToolbarIcon fontSize="small" /> : <HideToolbarIcon fontSize="small" />}
            </IconButton>
          </Tooltip>
        )}
        {isMaximized ? (
          <Tooltip title={isEpub ? 'Свернуть EPUB' : 'Свернуть PDF'}>
            <IconButton
              className="nodrag nopan"
              size="small"
              aria-label={isEpub ? 'Свернуть EPUB' : 'Свернуть PDF'}
              onPointerDownCapture={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                collapsePanel();
              }}
            >
              <MinimizeIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        ) : (
          <Tooltip title={isEpub ? 'Развернуть EPUB на всю область' : 'Развернуть PDF на всю область'}>
            <IconButton
              className="nodrag nopan"
              size="small"
              aria-label={isEpub ? 'Развернуть EPUB на всю область' : 'Развернуть PDF на всю область'}
              onPointerDownCapture={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                toggleMaximized();
              }}
            >
              <MaximizeIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
        <Tooltip title="Свернуть панель">
          <IconButton size="small" aria-label="Свернуть панель" onClick={close}>
            <CollapseIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Box>
      {(replaceError != null || upload.isError) && (
        <Typography variant="caption" color="error" sx={{ px: 1, py: 0.5 }}>
          {replaceError ?? (isEpub ? 'Не удалось загрузить EPUB. Проверьте размер и формат или повторите попытку.' : 'Не удалось загрузить PDF. Проверьте размер и формат или повторите попытку.')}
        </Typography>
      )}
      {syncError != null && (
        <Typography variant="caption" color="error" sx={{ px: 1, py: 0.5 }}>
          {syncError}
        </Typography>
      )}
      {/* Portal target for the docked block's viewer content (LessonPdfHost
          or LessonEpubHost — always laid out, this dock mounts only while
          docked). Testid kept stable: transplant targets are shared. */}
      <Box
        data-testid="pdf-panel-target"
        ref={panelRef}
        sx={{
          flex: 1,
          minWidth: 0,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      />
    </Box>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, ReactNode } from 'react';
import { Box, IconButton, Menu, MenuItem, Tooltip, Typography } from '@mui/material';
import {
  Close as CollapseIcon,
  Add as ExpandIcon,
  Remove as MinimizeIcon,
  MoreVert as PanelMenuIcon,
  OpenInFull as MaximizeIcon,
} from '@mui/icons-material';
import { useEditorBlock, useEditorReadOnly } from '../model/editorStore';
import { useLessonEditorContext } from './LessonEditorContext';
import { usePdfPanelStore } from '../model/pdfPanelStore';
import { useLessonAssetUpload } from '../hooks/useLessonAsset';
import { commitPdfBlockAsset, deletePdfBlock } from '../blocks/pdf/pdfBlockCommands';
import { PDF_FILE_ACCEPT, pdfValidationMessage, validatePdfFileMeta } from '../blocks/pdf/pdfValidation';
import type { PdfBlock } from '../model/types';

/**
 * Docked expanded-PDF panel (presentation layer only).
 *
 * The panel owns NO PDF runtime: `LessonPdfHost` stays mounted inside its
 * canvas node and portals its viewer DOM into the target div below (see the
 * portal branch in `LessonPdfHost`). Switching dock / collapsing / expanding
 * only moves DOM containers — the PDF instance, current page, zoom,
 * annotations and fields survive untouched.
 *
 * Layout: a flex sibling of the canvas (never an overlay over it, never a
 * ReactFlow node), so canvas positions, sizes and the viewport are unaffected.
 * Exactly one panel exists at a time (the store holds a single
 * `expandedBlockId`); a deleted or unknown block auto-collapses.
 */

export function PdfPanelDock(): ReactNode {
  const { lessonId } = useLessonEditorContext();
  const expandedBlockId = usePdfPanelStore((state) => state.expandedBlockId);
  const close = usePdfPanelStore((state) => state.close);
  const isMaximized = usePdfPanelStore((state) => state.isMaximized);
  const isCollapsed = usePdfPanelStore((state) => state.isCollapsed);
  const toggleMaximized = usePdfPanelStore((state) => state.toggleMaximized);
  const collapsePanel = usePdfPanelStore((state) => state.collapsePanel);
  const expandPanel = usePdfPanelStore((state) => state.expandPanel);
  const setPanelEl = usePdfPanelStore((state) => state.setPanelEl);
  const block = useEditorBlock(expandedBlockId);
  const readOnly = useEditorReadOnly();
  const upload = useLessonAssetUpload(lessonId);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [replaceError, setReplaceError] = useState<string | null>(null);

  // A block that no longer exists (deleted, or a stale persisted id after a
  // server-version load) cannot stay expanded — collapse quietly.
  useEffect(() => {
    if (expandedBlockId != null && (block == null || block.type !== 'PDF')) {
      close();
    }
  }, [expandedBlockId, block, close]);

  // Stable ref callback: inline arrows would detach/reattach the portal
  // target on every render (portal flapping without remount, but churn).
  const panelRef = useCallback(
    (el: HTMLDivElement | null) => {
      setPanelEl(el);
    },
    [setPanelEl],
  );

  if (lessonId <= 0 || expandedBlockId == null || block == null || block.type !== 'PDF') {
    return null;
  }
  const pdfBlock = block as PdfBlock;
  const title = pdfBlock.data.title ? pdfBlock.data.title : 'PDF-документ';

  // Panel header menu (⋮): Replace/Delete reuse the SINGLE shared command
  // implementation (`pdfBlockCommands`) — the same functions the canvas node
  // uses, so no divergent `deletePdfFromPanel` logic can appear.
  const closeMenu = (): void => setMenuAnchor(null);

  const handleReplaceFile = (file: File | undefined): void => {
    if (!file) return;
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
        commitPdfBlockAsset(pdfBlock.id, asset.assetUuid, file.name);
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
    // Standard project delete flow (shared command) + explicit panel close:
    // no empty header remains, no new block is created.
    deletePdfBlock(pdfBlock.id);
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
            <Tooltip title="Действия с PDF">
              <IconButton
                size="small"
                aria-label="Действия с PDF"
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
                Заменить PDF
              </MenuItem>
              <MenuItem onClick={handleDelete}>Удалить PDF</MenuItem>
            </Menu>
            <input
              ref={replaceInputRef}
              type="file"
              accept={PDF_FILE_ACCEPT}
              hidden
              aria-hidden="true"
              onChange={onReplaceFileChange}
              tabIndex={-1}
            />
          </>
        )}
        {/* Presentation-state switch (no runtime, no viewport changes):
            - NORMAL → MAXIMIZED via `toggleMaximized()` (40% ↔ 100%).
            - MAXIMIZED → COLLAPSED via `collapsePanel()` (100% → header
              only). Deliberately NOT `toggleMaximized()`: collapsing must
              atomically set `{ isMaximized: false, isCollapsed: true }`.
            - COLLAPSED → MAXIMIZED via `expandPanel()` (header → 100%).
            The close (X) button below is the only action that calls
            `close()` and fully removes the panel. */}
        {isCollapsed ? (
          <Tooltip title="Развернуть PDF">
            <IconButton
              className="nodrag nopan"
              size="small"
              aria-label="Развернуть PDF"
              onPointerDownCapture={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                expandPanel();
              }}
            >
              <ExpandIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        ) : isMaximized ? (
          <Tooltip title="Свернуть PDF">
            <IconButton
              className="nodrag nopan"
              size="small"
              aria-label="Свернуть PDF"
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
          <Tooltip title="Развернуть PDF на всю область">
            <IconButton
              className="nodrag nopan"
              size="small"
              aria-label="Развернуть PDF на всю область"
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
          {replaceError ?? 'Не удалось загрузить PDF. Проверьте размер и формат или повторите попытку.'}
        </Typography>
      )}
      {/* Portal target for the expanded block's LessonPdfHost content.
          In COLLAPSED the target stays MOUNTED (same DOM identity, so the
          portal, the PDF runtime, page/zoom/annotations/fields/history all
          survive) but leaves layout (`display: none`); only the header above
          keeps layout space and the canvas takes the rest. */}
      <Box
        data-testid="pdf-panel-target"
        ref={panelRef}
        sx={{
          flex: 1,
          minWidth: 0,
          minHeight: 0,
          display: isCollapsed ? 'none' : 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      />
    </Box>
  );
}

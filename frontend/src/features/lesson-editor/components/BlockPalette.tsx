import type { ReactNode, MouseEvent } from 'react';
import { useState } from 'react';
import { Box, Tooltip, Typography, Menu, MenuItem } from '@mui/material';
import { getPaletteDefinitions } from '../registry/blockRegistry';
import { useEditorStore } from '../model/editorStore';
import type { LessonBlockType } from '../model/types';
import { useLessonEditorContext } from './LessonEditorContext';
import { requestImagePick } from '../blocks/image/imagePickRequest';
import { requestAudioPick } from '../blocks/audio/audioPickRequest';
import { requestPdfPick } from '../blocks/pdf/pdfPickRequest';
import { requestEpubPick } from '../blocks/epub/epubPickRequest';
import {
  alignBlocksVertically,
  findAnchorBlock,
  loadBlockLayouts,
  saveBlockLayout,
} from '../model/blockLayout';
import { usePdfPanelStore } from '../model/pdfPanelStore';

/**
 * Block palette (toolbar panel). Consumed from the registry — a future
 * per-user toolbar configuration renders here without touching core editor.
 *
 * The palette only issues commands: the store stays the owner of the
 * mutation invariants (MAX_BLOCKS, read-only, stable ids). Insertion target
 * semantics live here: after the selected block when its id exists,
 * otherwise at the end.
 */
export function BlockPalette(): ReactNode {
  const definitions = getPaletteDefinitions();
  const { disabled, lessonId } = useLessonEditorContext();
  const [audioMenuAnchor, setAudioMenuAnchor] = useState<HTMLElement | null>(null);
  const [pendingAudioId, setPendingAudioId] = useState<string | null>(null);
  const audioMenuOpen = audioMenuAnchor != null;

  const insertAfterSelection = (type: LessonBlockType, event?: MouseEvent<HTMLElement>): void => {
    const { document, selectedBlockId, insertBlockAt } = useEditorStore.getState();
    const blocks = document.blocks;
    // Anchor = explicit selection, else the LAST canvas block (pinned AUDIO
    // skipped — no canvas node). Sequential adds therefore keep stacking
    // even when the click was released: Audio → PDF → Audio always knows
    // the PDF came before it. Array order still decides the insert index.
    const anchorBlock = findAnchorBlock(blocks, selectedBlockId);
    let at = blocks.length;
    if (anchorBlock != null) {
      const index = blocks.findIndex((block) => block.id === anchorBlock.id);
      if (index >= 0) at = index + 1;
    }
    // Geometry snapshot BEFORE the insert (canonical document). The chain
    // slot is computed STRICTLY through `alignBlocksVertically`: the fresh
    // block is appended at the chain end, so it docks exactly under the
    // previous block (`STACK_GAP`) with x = 0 — no escape search, no
    // diagonal. The palette has no live measurements: overlay sizes feed
    // the height map, everything else resolves inside `align` (collapsed
    // PDF → 48, expanded PDF → 700, audio → 64, floors).
    const prevBlocks = blocks;
    const prevLayouts = loadBlockLayouts(lessonId);
    const id = insertBlockAt(type, at);
    if (id == null) return;
    // The canvas adapter renders resting nodes from the CANONICAL
    // block.position, so the slot must be committed to the document —
    // otherwise the block stays at the factory default on top of the
    // previous one. Only the new block is committed: blocks above keep
    // their exact positions even when the ideal chain drifted.
    const panelState = usePdfPanelStore.getState();
    const effectiveExpanded = panelState.isCollapsed ? null : panelState.expandedBlockId;
    const measured = new Map<string, number>();
    for (const block of prevBlocks) {
      const height = prevLayouts.get(block.id)?.height;
      if (typeof height === 'number' && Number.isFinite(height) && height > 0) {
        measured.set(block.id, height);
      }
    }
    const created = useEditorStore.getState().document.blocks.find((block) => block.id === id);
    let entry = { x: 0, y: 0 };
    if (created != null) {
      const aligned = alignBlocksVertically([...prevBlocks, created], effectiveExpanded, measured);
      const slot = aligned[aligned.length - 1];
      if (slot != null) entry = { x: slot.position.x, y: slot.position.y };
    }
    useEditorStore.getState().setBlockPositions([{ id, x: entry.x, y: entry.y }]);
    saveBlockLayout(lessonId, id, entry);
    // IMAGE opens the file picker immediately: no second click inside the block.
    if (type === 'IMAGE' && id != null) {
      requestImagePick(id);
    }
    // AUDIO shows a source-selection menu instead of opening picker immediately.
    if (type === 'AUDIO' && id != null) {
      if (event?.currentTarget) {
        setPendingAudioId(id);
        setAudioMenuAnchor(event.currentTarget as HTMLElement);
      }
      return;
    }
    // Same one-click flow for PDF. `requestPdfPick` opens the native picker
    // synchronously and MUST stay in this click handler: moving it into an
    // effect/async continuation loses browser user activation.
    if (type === 'PDF' && id != null) {
      requestPdfPick(id);
    }
    // Same one-click flow for EPUB (synchronous user activation, as above).
    if (type === 'EPUB' && id != null) {
      requestEpubPick(id);
    }
  };

  return (
    <Box
      component="nav"
      aria-label="Блоки урока"
      sx={{
        width: { sm: 200, md: 220 },
        flexShrink: 0,
        display: 'flex',
        flexDirection: 'column',
        gap: 0.25,
        p: 0.75,
        alignSelf: 'flex-start',
        position: 'sticky',
        top: 84,
        maxHeight: 'calc(100vh - 100px)',
        overflowY: 'auto',
      }}
    >
      <Typography
        variant="overline"
        sx={{
          px: 1,
          color: 'text.disabled',
          letterSpacing: '0.08em',
        }}
      >
        Блоки
      </Typography>

      {definitions.map((definition) => (
        <Tooltip
          key={definition.type}
          title={definition.description ?? definition.label}
          placement="right"
        >
          {/* Disabled <button> elements do not fire the pointer events MUI
              Tooltip listens on; the non-disabled span wrapper keeps the
              tooltip reachable while the button stays disabled. */}
          <Box component="span" sx={{ display: 'block' }}>
            <Box
              component="button"
              type="button"
              disabled={disabled}
              aria-label={`Добавить блок: ${definition.label}`}
              onClick={(e: MouseEvent<HTMLElement>) => insertAfterSelection(definition.type, e)}
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                px: 1.5,
                py: 0.75,
                borderRadius: 1.5,
                border: 'none',
                bgcolor: 'transparent',
                cursor: 'pointer',
                textAlign: 'left',
                color: 'text.primary',
                fontSize: 14,
                fontWeight: 500,
                fontFamily: 'inherit',
                '&:hover': { bgcolor: 'action.hover' },
                '&:focus-visible': {
                  outline: '2px solid',
                  outlineColor: 'primary.main',
                  outlineOffset: 1,
                },
              }}
            >
              <Box
                component="span"
                sx={{ display: 'flex', color: 'text.secondary' }}
                aria-hidden="true"
              >
                {definition.icon}
              </Box>

              <Box component="span">
                {definition.label}
              </Box>
            </Box>
          </Box>
        </Tooltip>
      ))}

      {/* Audio source selection menu */}
      <Menu open={audioMenuOpen} anchorEl={audioMenuAnchor} onClose={() => setAudioMenuAnchor(null)}>
        <MenuItem
          onClick={() => {
            setAudioMenuAnchor(null);
            if (pendingAudioId) {
              requestAudioPick(pendingAudioId, 'upload');
              setPendingAudioId(null);
            }
          }}
        >
          Загрузить с компьютера
        </MenuItem>
        <MenuItem
          onClick={() => {
            setAudioMenuAnchor(null);
            if (pendingAudioId) {
              requestAudioPick(pendingAudioId, 'existing');
              setPendingAudioId(null);
            }
          }}
        >
          Выбрать загруженное аудио
        </MenuItem>
      </Menu>
    </Box>
  );
}
import type { ReactNode } from 'react';
import { Box, Tooltip, Typography } from '@mui/material';
import { getPaletteDefinitions } from '../registry/blockRegistry';
import { useEditorStore } from '../model/editorStore';
import type { LessonBlockType } from '../model/types';
import { useLessonEditorContext } from './LessonEditorContext';
import { requestImagePick } from '../blocks/image/imagePickRequest';
import { requestAudioPick } from '../blocks/audio/audioPickRequest';
import { requestPdfPick } from '../blocks/pdf/pdfPickRequest';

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
  const { disabled } = useLessonEditorContext();

  const insertAfterSelection = (type: LessonBlockType): void => {
    const { document, selectedBlockId, insertBlockAt } = useEditorStore.getState();
    const blocks = document.blocks;
    let at = blocks.length;
    if (selectedBlockId != null) {
      const index = blocks.findIndex((block) => block.id === selectedBlockId);
      if (index >= 0) at = index + 1;
    }
    const id = insertBlockAt(type, at);
    // IMAGE opens the file picker immediately: no second click inside the block.
    if (type === 'IMAGE' && id != null) {
      requestImagePick(id);
    }
    // Same one-click flow for AUDIO.
    if (type === 'AUDIO' && id != null) {
      requestAudioPick(id);
    }
    // Same one-click flow for PDF. `requestPdfPick` opens the native picker
    // synchronously and MUST stay in this click handler: moving it into an
    // effect/async continuation loses browser user activation.
    if (type === 'PDF' && id != null) {
      requestPdfPick(id);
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
              onClick={() => insertAfterSelection(definition.type)}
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
    </Box>
  );
}
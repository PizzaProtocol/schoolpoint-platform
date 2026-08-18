import type { ReactNode } from 'react';
import { Menu, MenuItem, ListItemIcon, ListItemText } from '@mui/material';
import { getPaletteDefinitions } from '../registry/blockRegistry';
import type { LessonBlockType } from '../model/types';
import { getTextSelectionSnapshot } from '../model/textSelectionSnapshot';

/**
 * Add-block menu (Task 5.3).
 *
 * The big floating «Добавить» CTA at the bottom center of the canvas is gone:
 * blocks are added ONLY through the «+» button in the compact Canvas Tool
 * Palette (and the A hotkey). This component owns the menu itself — every
 * registered type is listed, «Текст» inserts a new document block at the
 * center of the current viewport, every other type stays disabled until its
 * canvas editor lands. Insertion goes through the canonical document store
 * (editorStore.insertBlockAt) — no mocks, no local fake API. The menu is
 * fully controlled by the parent: it renders when `anchorEl` is set and the
 * parent clears it on close.
 */

/** Block types with a real canvas editor in V1. */
export const ENABLED_CANVAS_TYPES: ReadonlySet<LessonBlockType> = new Set<LessonBlockType>(['TEXT', 'MATH', 'HEADING']);

interface AddBlockToolbarProps {
  /** The palette «+» button the menu is anchored to; null keeps it closed. */
  anchorEl: HTMLElement | null;
  /** Close the menu — the parent clears the anchor. */
  onClose: () => void;
  /** Insert a block of the given type into the document (at canvas center). */
  onCreateBlock(type: LessonBlockType): void;
}

export function AddBlockToolbar({ anchorEl, onClose, onCreateBlock }: AddBlockToolbarProps): ReactNode {
  const definitions = getPaletteDefinitions();
  // The menu mounts after the anchor appeared, so the snapshot read is fresh
  // for the current editing session (the menu itself never moves focus).
  const convertActive = getTextSelectionSnapshot()?.kind === 'convertible';

  const handleSelect = (type: LessonBlockType): void => {
    // Defense in depth: a disabled palette entry must never insert a block,
    // even when a synthetic/fast click slips past the aria-disabled item.
    if (!ENABLED_CANVAS_TYPES.has(type)) return;
    onClose();
    onCreateBlock(type);
  };

  return (
    <Menu
      anchorEl={anchorEl}
      open={anchorEl != null}
      onClose={onClose}
      anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      transformOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      // The menu's modal would restore focus to the palette «+» button on
      // close — AFTER the new block's editor already took focus (autoFocus).
      // Keep the editor focused so Add → Текст → type works out of the box.
      disableRestoreFocus
      slotProps={{ paper: { sx: { maxHeight: 420, width: 240 } } }}
    >
      {definitions.map((definition) => {
        const enabled = ENABLED_CANVAS_TYPES.has(definition.type);
        const description =
          definition.type === 'HEADING' && convertActive
            ? 'Преобразовать выделение в заголовок'
            : definition.description;
        return (
          <MenuItem key={definition.type} onClick={() => handleSelect(definition.type)} disabled={!enabled}>
            <ListItemIcon>{definition.icon}</ListItemIcon>
            <ListItemText
              primary={definition.label}
              secondary={enabled ? description : 'Скоро в редакторе холста'}
              slotProps={{
                primary: { sx: { fontSize: '0.875rem' } },
                secondary: { sx: { fontSize: '0.75rem' } },
              }}
            />
          </MenuItem>
        );
      })}
    </Menu>
  );
}

import { useState } from 'react';
import type { ReactNode } from 'react';
import { Box, IconButton, Tooltip, Menu, MenuItem, ListItemIcon, ListItemText } from '@mui/material';
import { EmojiEmotions as IconPickerIcon } from '@mui/icons-material';
import { INLINE_ICONS, type InlineIconDefinition } from '../model/inlineIconRegistry';
import { TEXT_TOOLBAR_MENU_Z_INDEX } from './toolbarLayers';

interface InlineIconPickerProps {
  onSelect(iconId: InlineIconDefinition['id']): void;
  /**
   * Reports whether the picker menu is open. The menu is an MUI Portal that
   * steals focus when it opens — the parent toolbar must count it as an open
   * picker so the blur neither unmounts the toolbar nor propagates to the
   * editor's parent (which would destroy the editing surface mid-gesture).
   */
  onOpenChange?(open: boolean): void;
}

/**
 * Dropdown picker for inline icons. Renders as a compact toolbar button;
 * opens a menu grid with all available Fluent Emoji icons.
 */
export function InlineIconPicker({ onSelect, onOpenChange }: InlineIconPickerProps): ReactNode {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);

  const openPicker = (el: HTMLElement): void => {
    setAnchorEl(el);
    onOpenChange?.(true);
  };

  const closePicker = (): void => {
    setAnchorEl(null);
    onOpenChange?.(false);
  };

  return (
    <>
      <Tooltip title="Иконка">
        <IconButton
          size="small"
          aria-label="Иконка"
          aria-haspopup="menu"
          onClick={(e) => openPicker(e.currentTarget)}
          sx={{ width: 32, height: 32, minWidth: 32, p: 0.5 }}
        >
          <IconPickerIcon fontSize="small" />
        </IconButton>
      </Tooltip>
      <Menu
        anchorEl={anchorEl}
        open={anchorEl != null}
        onClose={closePicker}
        sx={{ zIndex: TEXT_TOOLBAR_MENU_Z_INDEX }}
        slotProps={{ paper: { sx: { minWidth: 200, p: 1 } } }}
      >
        {INLINE_ICONS.map((icon) => (
          <MenuItem
            key={icon.id}
            onMouseDown={(e) => {
              e.preventDefault();
            }}
            onClick={() => {
              onSelect(icon.id);
              closePicker();
            }}
          >
            <ListItemIcon sx={{ minWidth: 28 }}>
              <Box
                component="img"
                src={icon.asset}
                alt=""
                aria-hidden="true"
                sx={{ width: 20, height: 20 }}
              />
            </ListItemIcon>
            <ListItemText primary={icon.label} />
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

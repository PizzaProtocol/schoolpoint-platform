import React from 'react';
import { IconButton, Menu, MenuItem, Tooltip, Typography, ListItemIcon } from '@mui/material';
import MoreHorizIcon from '@mui/icons-material/MoreHoriz';
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh';
import ImageIcon from '@mui/icons-material/Image';
import VisibilityIcon from '@mui/icons-material/Visibility';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import RefreshIcon from '@mui/icons-material/Refresh';

export interface ComposerOverflowMenuProps {
  /** Auto-detect fields. Hidden when undefined. */
  onDetectFields?: () => void;
  detecting?: boolean;
  detectDisabled?: boolean;
  detectLabel?: string;
  /** Non-interactive field counter row (PDF standard: raw "{n} полей"). */
  fieldsCount: number;
  /** Switch to read-only preview. Hidden when undefined. */
  onPreview?: () => void;
  previewLabel?: string;
  /** Delete current image/page. Hidden when undefined. */
  onDeleteImage?: () => void;
  deleteLabel?: string;
  deleteDisabled?: boolean;
  /** Replace the file. Hidden when undefined. */
  onChangeFile?: () => void;
  changeFileLabel?: string;
}

/**
 * Shared ⋯ overflow menu for exercise composers (IMAGE now, PDF later).
 *
 * Mirrors the PdfToolbar "Дополнительные действия" menu 1:1 — detect,
 * field-count info, preview, delete, change file — adapted to a
 * single-image surface via config props. Parents own all behavior;
 * this component owns only structure, order and visuals.
 */
export function ComposerOverflowMenu({
  onDetectFields,
  detecting = false,
  detectDisabled = false,
  detectLabel = 'Найти поля',
  fieldsCount,
  onPreview,
  previewLabel = 'Предпросмотр',
  onDeleteImage,
  deleteLabel = 'Удалить изображение',
  deleteDisabled = false,
  onChangeFile,
  changeFileLabel = 'Сменить файл',
}: ComposerOverflowMenuProps): React.JSX.Element {
  const [anchorEl, setAnchorEl] = React.useState<null | HTMLElement>(null);
  const menuOpen = Boolean(anchorEl);

  const handleMenuOpen = (e: React.MouseEvent<HTMLElement>) => setAnchorEl(e.currentTarget);
  const handleMenuClose = () => setAnchorEl(null);
  const withClose = (fn?: () => void) => () => {
    handleMenuClose();
    fn?.();
  };

  return (
    <>
      <Tooltip title="Дополнительные действия" placement="bottom">
        <IconButton
          size="small"
          onClick={handleMenuOpen}
          aria-label="Дополнительные действия"
          aria-haspopup="true"
          aria-expanded={menuOpen ? 'true' : undefined}
        >
          <MoreHorizIcon fontSize="small" />
        </IconButton>
      </Tooltip>
      <Menu
        anchorEl={anchorEl}
        open={menuOpen}
        onClose={handleMenuClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        {onDetectFields && (
          <MenuItem onClick={withClose(onDetectFields)} disabled={detecting || detectDisabled}>
            <ListItemIcon><AutoFixHighIcon fontSize="small" /></ListItemIcon>
            {detecting ? 'Поиск…' : detectLabel}
          </MenuItem>
        )}
        <MenuItem disabled sx={{ opacity: 1, '&.Mui-disabled': { opacity: 1 } }}>
          <ListItemIcon><ImageIcon fontSize="small" color="disabled" /></ListItemIcon>
          <Typography variant="body2" color="text.secondary">{fieldsCount} полей</Typography>
        </MenuItem>
        {onPreview && (
          <MenuItem onClick={withClose(onPreview)}>
            <ListItemIcon><VisibilityIcon fontSize="small" /></ListItemIcon>
            {previewLabel}
          </MenuItem>
        )}
        {onDeleteImage && (
          <MenuItem
            onClick={withClose(onDeleteImage)}
            disabled={deleteDisabled}
            sx={{ color: deleteDisabled ? undefined : 'error.main' }}
          >
            <ListItemIcon>
              <DeleteOutlineIcon fontSize="small" color={deleteDisabled ? 'disabled' : 'error'} />
            </ListItemIcon>
            {deleteLabel}
          </MenuItem>
        )}
        {onChangeFile && (
          <MenuItem onClick={withClose(onChangeFile)}>
            <ListItemIcon><RefreshIcon fontSize="small" /></ListItemIcon>
            {changeFileLabel}
          </MenuItem>
        )}
      </Menu>
    </>
  );
}

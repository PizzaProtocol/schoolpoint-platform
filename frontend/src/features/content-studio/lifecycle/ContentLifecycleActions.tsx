import React, { useState } from 'react';
import {
  Box, Divider, IconButton, ListItemIcon, Menu, MenuItem, Tooltip,
} from '@mui/material';
import ArchiveIcon from '@mui/icons-material/Archive';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import MoreHorizIcon from '@mui/icons-material/MoreHoriz';
import VisibilityIcon from '@mui/icons-material/Visibility';
import type { ContentViewModel } from './types';

export interface ContentLifecycleActionsProps {
  /** Готовая модель жизненного цикла (компонент только рендерит её конфигурацию). */
  model: ContentViewModel;
  /** Показ содержимого (раскрытие строки) — доступен всегда. */
  onView?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onArchive?: () => void;
}

/**
 * Secondary Actions карточки (Material Design 3): группа действий с меньшим
 * приоритетом, чем Primary CTA «Опубликовать».
 * <p>
 * Самое частое действие — «Редактировать» — вынесено в видимую icon-кнопку,
 * остальные (Просмотреть, Архивировать, Удалить) собраны в компактное меню
 * «⋮». Группа рендерится только исходя из декларативной модели — без switch
 * по статусу.
 */
export const ContentLifecycleActions: React.FC<ContentLifecycleActionsProps> = ({
  model,
  onView,
  onEdit,
  onDelete,
  onArchive,
}) => {
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);

  const run = (action?: () => void) => () => {
    setMenuAnchor(null);
    action?.();
  };

  const showEdit = model.canEdit || model.canEditViaDraft;
  const showArchive = model.canArchive;
  const showDelete = model.canDelete;
  const showView = onView != null;
  const hasMenuItems = showView || showArchive || showDelete;
  const showGroupDivider = showView && (showArchive || showDelete);
  const hasGroups = showEdit || hasMenuItems;

  if (!hasGroups) return null;

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25, flexShrink: 0 }}>
      {showEdit && (
        <Tooltip title="Редактировать">
          <IconButton
            size="small"
            aria-label="Редактировать"
            onClick={(e) => {
              e.stopPropagation();
              onEdit?.();
            }}
            sx={{ color: 'text.secondary' }}
          >
            <EditIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      )}
      {hasMenuItems && (
        <IconButton
          size="small"
          aria-label="Действия"
          sx={{ color: 'text.secondary' }}
          onClick={(e) => {
            e.stopPropagation();
            setMenuAnchor(e.currentTarget);
          }}
        >
          <MoreHorizIcon fontSize="small" />
        </IconButton>
      )}
      <Menu
        anchorEl={menuAnchor}
        open={menuAnchor != null}
        onClose={() => setMenuAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { elevation: 2, sx: { minWidth: 180 } } }}
      >
        {showView && (
          <MenuItem onClick={run(onView)}>
            <ListItemIcon><VisibilityIcon fontSize="small" /></ListItemIcon>
            Просмотреть
          </MenuItem>
        )}
        {showGroupDivider && <Divider />}
        {showArchive && (
          <MenuItem onClick={run(onArchive)}>
            <ListItemIcon><ArchiveIcon fontSize="small" /></ListItemIcon>
            Архивировать
          </MenuItem>
        )}
        {showDelete && (
          <MenuItem onClick={run(onDelete)} sx={{ color: 'error.main' }}>
            <ListItemIcon sx={{ color: 'error.main' }}><DeleteIcon fontSize="small" /></ListItemIcon>
            Удалить
          </MenuItem>
        )}
      </Menu>
    </Box>
  );
};

export default ContentLifecycleActions;
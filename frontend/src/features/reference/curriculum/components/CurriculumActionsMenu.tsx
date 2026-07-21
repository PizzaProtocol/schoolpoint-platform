import React, { useState } from 'react';
import {
  IconButton,
  Menu,
  MenuItem,
  ListItemIcon,
  ListItemText,
} from '@mui/material';
import {
  MoreVert as MoreVertIcon,
  Edit as EditIcon,
  Archive as ArchiveIcon,
  Publish as PublishIcon,
  Restore as RestoreIcon,
} from '@mui/icons-material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { PermissionGuard } from '../../../../auth/permissions/PermissionGuard';
import type { CurriculumEntry } from '../types/curriculum';

interface CurriculumActionsMenuProps {
  entry: CurriculumEntry;
  onEdit: (entry: CurriculumEntry) => void;
  onPublish: (id: number) => void;
  onArchive: (id: number) => void;
  onRestore: (id: number) => void;
}

export const CurriculumActionsMenu: React.FC<CurriculumActionsMenuProps> = ({
  entry,
  onEdit,
  onPublish,
  onArchive,
  onRestore,
}) => {
  const { t } = useTranslation();
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);

  const handleOpen = (e: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(e.currentTarget);
  };

  const handleClose = () => {
    setAnchorEl(null);
  };

  const handleAction = (action: () => void) => {
    handleClose();
    action();
  };

  const isPublished = entry.active;

  return (
    <>
      <IconButton size="small" onClick={handleOpen}>
        <MoreVertIcon fontSize="small" />
      </IconButton>
      <Menu
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={handleClose}
        transformOrigin={{ horizontal: 'right', vertical: 'top' }}
        anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
      >
        {isPublished && (
          <PermissionGuard permission={'CURRICULUM_EDIT'}>
            <MenuItem onClick={() => handleAction(() => onEdit(entry))}>
              <ListItemIcon><EditIcon fontSize="small" /></ListItemIcon>
              <ListItemText>{t('curriculum.actionEdit')}</ListItemText>
            </MenuItem>
          </PermissionGuard>
        )}
        {isPublished && (
          <PermissionGuard permission={'CURRICULUM_ARCHIVE'}>
            <MenuItem onClick={() => handleAction(() => onArchive(entry.id))}>
              <ListItemIcon><ArchiveIcon fontSize="small" /></ListItemIcon>
              <ListItemText>{t('curriculum.actionArchive')}</ListItemText>
            </MenuItem>
          </PermissionGuard>
        )}
        {!isPublished && (
          <PermissionGuard permission={'CURRICULUM_PUBLISH'}>
            <MenuItem onClick={() => handleAction(() => onPublish(entry.id))}>
              <ListItemIcon><PublishIcon fontSize="small" /></ListItemIcon>
              <ListItemText>{t('curriculum.actionPublish')}</ListItemText>
            </MenuItem>
          </PermissionGuard>
        )}
        {!isPublished && (
          <PermissionGuard permission={'CURRICULUM_EDIT'}>
            <MenuItem onClick={() => handleAction(() => onEdit(entry))}>
              <ListItemIcon><EditIcon fontSize="small" /></ListItemIcon>
              <ListItemText>{t('curriculum.actionEdit')}</ListItemText>
            </MenuItem>
          </PermissionGuard>
        )}
        {!isPublished && (
          <PermissionGuard permission={'CURRICULUM_ARCHIVE'}>
            <MenuItem onClick={() => handleAction(() => onRestore(entry.id))}>
              <ListItemIcon><RestoreIcon fontSize="small" /></ListItemIcon>
              <ListItemText>{t('curriculum.actionRestore')}</ListItemText>
            </MenuItem>
          </PermissionGuard>
        )}
      </Menu>
    </>
  );
};

import { Menu, MenuItem, ListItemIcon, ListItemText, CircularProgress } from '@mui/material';
import { Edit as EditIcon, Delete as DeleteIcon, Add as AddIcon } from '@mui/icons-material';
import { useTranslation } from '../../../shared/i18n/useTranslation';

interface GradeSubjectMenuProps {
  anchorEl: HTMLElement | null;
  isDeleting?: boolean;
  onClose: () => void;
  onEdit: () => void;
  onAddTopic: () => void;
  onDelete: () => void;
}

export const GradeSubjectMenu: React.FC<GradeSubjectMenuProps> = ({
  anchorEl,
  isDeleting,
  onClose,
  onEdit,
  onAddTopic,
  onDelete,
}) => {
  const { t } = useTranslation();

  return (
    <Menu anchorEl={anchorEl} open={!!anchorEl} onClose={onClose}>
      <MenuItem onClick={onEdit}>
        <ListItemIcon><EditIcon fontSize="small" /></ListItemIcon>
        <ListItemText>{t('common.edit')}</ListItemText>
      </MenuItem>
      <MenuItem onClick={onAddTopic}>
        <ListItemIcon><AddIcon fontSize="small" /></ListItemIcon>
        <ListItemText>{t('education.topics.createButton')}</ListItemText>
      </MenuItem>
      <MenuItem onClick={onDelete} disabled={isDeleting}>
        <ListItemIcon>
          {isDeleting ? <CircularProgress size={16} /> : <DeleteIcon fontSize="small" />}
        </ListItemIcon>
        <ListItemText>{t('common.delete')}</ListItemText>
      </MenuItem>
    </Menu>
  );
};

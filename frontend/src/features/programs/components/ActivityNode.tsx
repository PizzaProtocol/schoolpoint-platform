import { useState } from 'react';
import {
  Box, Typography, Chip, IconButton, Menu, MenuItem, ListItemIcon, ListItemText, CircularProgress,
} from '@mui/material';
import {
  MoreVert as MoreIcon, Edit as EditIcon, Delete as DeleteIcon,
} from '@mui/icons-material';
import { useTranslation, type TranslationKeys } from '../../../shared/i18n/useTranslation';
import { PermissionGuard } from '../../../auth/permissions/PermissionGuard';
import { PermissionCode } from '../../../auth/permissions/permission-codes';
import type { Activity, ActivityType } from '../types/Activity';

interface ActivityNodeProps {
  activity: Activity;
  onEdit: (activity: Activity) => void;
  onDelete: (id: number) => void;
  isDeleting?: boolean;
}

const ACTIVITY_TYPE_COLORS: Record<ActivityType, 'primary' | 'secondary' | 'success' | 'warning'> = {
  QUIZ: 'primary',
  MEDIA: 'secondary',
  TASK: 'success',
  ASSIGNMENT: 'warning',
};

const ACTIVITY_TYPE_LABELS: Record<ActivityType, TranslationKeys> = {
  QUIZ: 'education.activities.typeQuiz' as TranslationKeys,
  MEDIA: 'education.activities.typeMedia' as TranslationKeys,
  TASK: 'education.activities.typeTask' as TranslationKeys,
  ASSIGNMENT: 'education.activities.typeAssignment' as TranslationKeys,
};

const ACTIVITY_ICONS: Record<ActivityType, string> = {
  QUIZ: 'quiz',
  MEDIA: 'play_circle',
  TASK: 'assignment',
  ASSIGNMENT: 'description',
};

export const ActivityNode: React.FC<ActivityNodeProps> = ({ activity, onEdit, onDelete, isDeleting }) => {
  const { t } = useTranslation();
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);

  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1.5,
        py: 0.75,
        px: 2,
        ml: 4,
        borderRadius: 1,
        '&:hover': { bgcolor: 'action.hover' },
        opacity: isDeleting ? 0.5 : 1,
      }}
    >
      <Box
        component="span"
        sx={{
          fontSize: 18,
          lineHeight: 1,
          color: 'text.secondary',
          fontFamily: '"Material Symbols Rounded"',
        }}
      >
        {ACTIVITY_ICONS[activity.type] ?? 'help'}
      </Box>
      <Typography variant="body2" sx={{ flex: 1 }}>{activity.name}</Typography>
      <Chip
        label={t(ACTIVITY_TYPE_LABELS[activity.type])}
        size="small"
        color={ACTIVITY_TYPE_COLORS[activity.type]}
        variant="outlined"
      />
      <PermissionGuard permission={PermissionCode.ACTIVITY_CREATE}>
        <IconButton size="small" onClick={(e) => setAnchorEl(e.currentTarget)}>
          <MoreIcon fontSize="small" />
        </IconButton>
      </PermissionGuard>
      <Menu anchorEl={anchorEl} open={!!anchorEl} onClose={() => setAnchorEl(null)}>
        <MenuItem onClick={() => { setAnchorEl(null); onEdit(activity); }}>
          <ListItemIcon><EditIcon fontSize="small" /></ListItemIcon>
          <ListItemText>{t('common.edit')}</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => { setAnchorEl(null); onDelete(activity.id); }} disabled={isDeleting}>
          <ListItemIcon>{isDeleting ? <CircularProgress size={16} /> : <DeleteIcon fontSize="small" />}</ListItemIcon>
          <ListItemText>{t('common.delete')}</ListItemText>
        </MenuItem>
      </Menu>
    </Box>
  );
};

import { useState } from 'react';
import {
  Box, Typography, IconButton, Menu, MenuItem, ListItemIcon, ListItemText,
  Collapse, CircularProgress, Button, Alert,
} from '@mui/material';
import {
  ExpandMore, ChevronRight, MoreVert as MoreIcon, Edit as EditIcon,
  Delete as DeleteIcon, Add as AddIcon,
} from '@mui/icons-material';
import { useTranslation, type TranslationKeys } from '../../../shared/i18n/useTranslation';
import { PermissionGuard } from '../../../auth/permissions/PermissionGuard';
import { PermissionCode } from '../../../auth/permissions/permission-codes';
import { useActivities, useCreateActivity, useDeleteActivity, useUpdateActivity } from '../hooks/useActivities';
import { ActivityForm } from './ActivityForm';
import { ActivityNode } from './ActivityNode';
import type { Lesson } from '../types/Lesson';
import type { Activity, ActivityType } from '../types/Activity';

interface LessonNodeProps {
  lesson: Lesson;
  onEdit: (lesson: Lesson) => void;
  onDelete: (id: number) => void;
  isDeleting?: boolean;
}

export const LessonNode: React.FC<LessonNodeProps> = ({ lesson, onEdit, onDelete, isDeleting }) => {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [activityFormOpen, setActivityFormOpen] = useState(false);
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null);

  const { data: activities, isLoading: activitiesLoading, isError: activitiesError, refetch: refetchActivities } = useActivities(expanded ? lesson.id : null);
  const createActivity = useCreateActivity();
  const deleteActivity = useDeleteActivity();
  const updateActivity = useUpdateActivity();

  const handleCreateActivity = (data: { name: string; type: string; description?: string }) => {
    createActivity.mutate({ ...data, type: data.type as ActivityType, lessonId: lesson.id }, {
      onSuccess: () => { setActivityFormOpen(false); },
    });
  };

  const handleUpdateActivity = (data: { name: string; type: string; description?: string }) => {
    if (!editingActivity) return;
    updateActivity.mutate({ id: editingActivity.id, data: { ...data, type: data.type as ActivityType } }, {
      onSuccess: () => { setEditingActivity(null); },
    });
  };

  const handleDeleteActivity = (id: number) => {
    deleteActivity.mutate(id);
  };

  return (
    <Box>
      <Box
        sx={{
          display: 'flex', alignItems: 'center', gap: 1, py: 0.75, px: 2, ml: 3,
          borderRadius: 1, cursor: 'pointer',
          '&:hover': { bgcolor: 'action.hover' },
          opacity: isDeleting ? 0.5 : 1,
        }}
        onClick={() => setExpanded(!expanded)}
      >
        {expanded ? <ExpandMore fontSize="small" /> : <ChevronRight fontSize="small" />}
        <Box
          component="span"
          sx={{ fontSize: 18, lineHeight: 1, fontFamily: '"Material Symbols Rounded"', color: 'primary.main' }}
        >
          menu_book
        </Box>
        <Typography variant="body2" sx={{ fontWeight: 500, flex: 1 }}>
          {t('education.lessons.lessonLabel' as TranslationKeys)}: {lesson.name}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {lesson.activityCount ?? 0} {t('education.activities.title' as TranslationKeys).toLowerCase()}
        </Typography>
        <PermissionGuard permission={PermissionCode.LESSON_CREATE}>
          <IconButton size="small" onClick={(e) => { e.stopPropagation(); setAnchorEl(e.currentTarget); }}>
            <MoreIcon fontSize="small" />
          </IconButton>
        </PermissionGuard>
        <Menu anchorEl={anchorEl} open={!!anchorEl} onClose={() => setAnchorEl(null)}>
          <MenuItem onClick={() => { setAnchorEl(null); onEdit(lesson); }}>
            <ListItemIcon><EditIcon fontSize="small" /></ListItemIcon>
            <ListItemText>{t('common.edit')}</ListItemText>
          </MenuItem>
          <MenuItem onClick={() => { setAnchorEl(null); setActivityFormOpen(true); }}>
            <ListItemIcon><AddIcon fontSize="small" /></ListItemIcon>
            <ListItemText>{t('education.activities.createButton' as TranslationKeys)}</ListItemText>
          </MenuItem>
          <MenuItem onClick={() => { setAnchorEl(null); onDelete(lesson.id); }} disabled={isDeleting}>
            <ListItemIcon>{isDeleting ? <CircularProgress size={16} /> : <DeleteIcon fontSize="small" />}</ListItemIcon>
            <ListItemText>{t('common.delete')}</ListItemText>
          </MenuItem>
        </Menu>
      </Box>
      <Collapse in={expanded}>
        <Box sx={{ ml: 1, borderLeft: '2px solid', borderColor: 'divider', pl: 1 }}>
          {activitiesLoading && (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
              <CircularProgress size={20} />
            </Box>
          )}
          {activitiesError && (
            <Alert severity="error" sx={{ mx: 2, my: 1 }} action={
              <Button size="small" onClick={() => refetchActivities()}>{t('common.retry')}</Button>
            }>
              {t('common.loadFailed')}
            </Alert>
          )}
          {activities?.length === 0 && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', px: 2, py: 1 }}>
              {t('education.activities.empty' as TranslationKeys)}
            </Typography>
          )}
          {activities?.map((activity) => (
            <ActivityNode
              key={activity.id}
              activity={activity}
              onEdit={setEditingActivity}
              onDelete={handleDeleteActivity}
              isDeleting={deleteActivity.isPending}
            />
          ))}
        </Box>
      </Collapse>
      <ActivityForm
        open={activityFormOpen}
        isPending={createActivity.isPending}
        onClose={() => setActivityFormOpen(false)}
        onSubmit={handleCreateActivity}
      />
      {editingActivity && (
        <ActivityForm
          open={!!editingActivity}
          isPending={updateActivity.isPending}
          onClose={() => setEditingActivity(null)}
          onSubmit={handleUpdateActivity}
        />
      )}
    </Box>
  );
};

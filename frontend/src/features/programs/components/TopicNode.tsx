import { useState } from 'react';
import {
  Box, Typography, IconButton, Menu, MenuItem, ListItemIcon, ListItemText,
  Collapse, CircularProgress, Button, Alert, Chip,
} from '@mui/material';
import {
  ExpandMore, ChevronRight, MoreVert as MoreIcon, Edit as EditIcon,
  Delete as DeleteIcon, Add as AddIcon, Publish as PublishIcon,
  Unpublished as UnpublishedIcon,
} from '@mui/icons-material';
import { useTranslation, type TranslationKeys } from '../../../shared/i18n/useTranslation';
import { PermissionGuard } from '../../../auth/permissions/PermissionGuard';
import { PermissionCode } from '../../../auth/permissions/permission-codes';
import { ConfirmDialog } from '../../../shared/design-system/components/ConfirmDialog';
import { useLessons, useCreateLesson, useDeleteLesson, useUpdateLesson } from '../hooks/useLessons';
import { usePublishTopic, useUnpublishTopic } from '../hooks/useTopics';
import { LessonForm } from './LessonForm';
import { LessonNode } from './LessonNode';
import type { Topic } from '../types/Topic';
import type { Lesson } from '../types/Lesson';

const STATUS_COLORS: Record<string, 'warning' | 'success'> = {
  DRAFT: 'warning',
  PUBLISHED: 'success',
};

interface TopicNodeProps {
  topic: Topic;
  onEdit: (topic: Topic) => void;
  onDelete: (id: number) => void;
  isDeleting?: boolean;
}

export const TopicNode: React.FC<TopicNodeProps> = ({ topic, onEdit, onDelete, isDeleting }) => {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [lessonFormOpen, setLessonFormOpen] = useState(false);
  const [editingLesson, setEditingLesson] = useState<Lesson | null>(null);
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false);
  const [unpublishConfirmOpen, setUnpublishConfirmOpen] = useState(false);

  const { data: lessons, isLoading: lessonsLoading, isError: lessonsError, refetch: refetchLessons } = useLessons(expanded ? topic.id : null);
  const createLesson = useCreateLesson();
  const deleteLesson = useDeleteLesson();
  const updateLesson = useUpdateLesson();
  const publishTopic = usePublishTopic(topic.gradeSubjectId);
  const unpublishTopic = useUnpublishTopic(topic.gradeSubjectId);

  const handleCreateLesson = (data: { name: string; description?: string; order?: number }) => {
    createLesson.mutate({ ...data, topicId: topic.id }, {
      onSuccess: () => { setLessonFormOpen(false); },
    });
  };

  const handleUpdateLesson = (data: { name: string; description?: string; order?: number }) => {
    if (!editingLesson) return;
    updateLesson.mutate({ id: editingLesson.id, data }, {
      onSuccess: () => { setEditingLesson(null); },
    });
  };

  const handleDeleteLesson = (id: number) => {
    deleteLesson.mutate(id);
  };

  const handlePublish = () => {
    publishTopic.mutate(topic.id, {
      onSuccess: () => setPublishConfirmOpen(false),
    });
  };

  const handleUnpublish = () => {
    unpublishTopic.mutate(topic.id, {
      onSuccess: () => setUnpublishConfirmOpen(false),
    });
  };

  return (
    <Box>
      <Box
        sx={{
          display: 'flex', alignItems: 'center', gap: 1, py: 0.75, px: 2, ml: 2,
          borderRadius: 1, cursor: 'pointer',
          '&:hover': { bgcolor: 'action.hover' },
          opacity: isDeleting ? 0.5 : 1,
        }}
        onClick={() => setExpanded(!expanded)}
      >
        {expanded ? <ExpandMore fontSize="small" /> : <ChevronRight fontSize="small" />}
        <Box
          component="span"
          sx={{ fontSize: 18, lineHeight: 1, fontFamily: '"Material Symbols Rounded"', color: 'warning.main' }}
        >
          topic
        </Box>
        <Typography variant="body2" sx={{ fontWeight: 500, flex: 1 }}>{topic.name}</Typography>
        <Chip
          label={t(`education.topics.status${topic.status}` as TranslationKeys)}
          color={STATUS_COLORS[topic.status]}
          size="small"
          variant="outlined"
        />
        <Typography variant="caption" color="text.secondary">
          {topic.lessonCount ?? 0} {t('education.lessons.title' as TranslationKeys).toLowerCase()}
        </Typography>
        <PermissionGuard permission={PermissionCode.TOPIC_CREATE}>
          <IconButton size="small" onClick={(e) => { e.stopPropagation(); setAnchorEl(e.currentTarget); }}>
            <MoreIcon fontSize="small" />
          </IconButton>
        </PermissionGuard>
        <Menu anchorEl={anchorEl} open={!!anchorEl} onClose={() => setAnchorEl(null)}>
          <MenuItem onClick={() => { setAnchorEl(null); onEdit(topic); }}>
            <ListItemIcon><EditIcon fontSize="small" /></ListItemIcon>
            <ListItemText>{t('common.edit')}</ListItemText>
          </MenuItem>
          <MenuItem onClick={() => { setAnchorEl(null); setLessonFormOpen(true); }}>
            <ListItemIcon><AddIcon fontSize="small" /></ListItemIcon>
            <ListItemText>{t('education.lessons.createButton' as TranslationKeys)}</ListItemText>
          </MenuItem>
          {topic.status === 'DRAFT' && (
            <MenuItem onClick={() => { setAnchorEl(null); setPublishConfirmOpen(true); }}>
              <ListItemIcon><PublishIcon fontSize="small" /></ListItemIcon>
              <ListItemText>{t('education.topics.publishButton' as TranslationKeys)}</ListItemText>
            </MenuItem>
          )}
          {topic.status === 'PUBLISHED' && (
            <MenuItem onClick={() => { setAnchorEl(null); setUnpublishConfirmOpen(true); }}>
              <ListItemIcon><UnpublishedIcon fontSize="small" /></ListItemIcon>
              <ListItemText>{t('education.topics.unpublishButton' as TranslationKeys)}</ListItemText>
            </MenuItem>
          )}
          <MenuItem onClick={() => { setAnchorEl(null); onDelete(topic.id); }} disabled={isDeleting}>
            <ListItemIcon>{isDeleting ? <CircularProgress size={16} /> : <DeleteIcon fontSize="small" />}</ListItemIcon>
            <ListItemText>{t('common.delete')}</ListItemText>
          </MenuItem>
        </Menu>
      </Box>
      <Collapse in={expanded}>
        <Box sx={{ ml: 1, borderLeft: '2px solid', borderColor: 'divider', pl: 1 }}>
          {lessonsLoading && (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
              <CircularProgress size={20} />
            </Box>
          )}
          {lessonsError && (
            <Alert severity="error" sx={{ mx: 2, my: 1 }} action={
              <Button size="small" onClick={() => refetchLessons()}>{t('common.retry')}</Button>
            }>
              {t('common.loadFailed')}
            </Alert>
          )}
          {lessons?.length === 0 && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', px: 2, py: 1 }}>
              {t('education.lessons.empty' as TranslationKeys)}
            </Typography>
          )}
          {lessons?.map((lesson) => (
            <LessonNode
              key={lesson.id}
              lesson={lesson}
              onEdit={setEditingLesson}
              onDelete={handleDeleteLesson}
              isDeleting={deleteLesson.isPending}
            />
          ))}
        </Box>
      </Collapse>
      <LessonForm
        open={lessonFormOpen}
        isPending={createLesson.isPending}
        onClose={() => setLessonFormOpen(false)}
        onSubmit={handleCreateLesson}
      />
      {editingLesson && (
        <LessonForm
          open={!!editingLesson}
          isPending={updateLesson.isPending}
          onClose={() => setEditingLesson(null)}
          onSubmit={handleUpdateLesson}
        />
      )}
      <ConfirmDialog
        open={publishConfirmOpen}
        title={t('education.topics.publishConfirmTitle' as TranslationKeys)}
        message={t('education.topics.publishConfirmMessage' as TranslationKeys)}
        confirmLabel={t('education.topics.publishButton' as TranslationKeys)}
        isPending={publishTopic.isPending}
        onConfirm={handlePublish}
        onCancel={() => setPublishConfirmOpen(false)}
      />
      <ConfirmDialog
        open={unpublishConfirmOpen}
        title={t('education.topics.unpublishConfirmTitle' as TranslationKeys)}
        message={t('education.topics.unpublishConfirmMessage' as TranslationKeys)}
        confirmLabel={t('education.topics.unpublishButton' as TranslationKeys)}
        isPending={unpublishTopic.isPending}
        onConfirm={handleUnpublish}
        onCancel={() => setUnpublishConfirmOpen(false)}
      />
    </Box>
  );
};
import { useState } from 'react';
import {
  Box, Typography, IconButton, Menu, MenuItem, ListItemIcon, ListItemText,
  Collapse, CircularProgress, Button, Alert, Chip,
} from '@mui/material';
import {
  ExpandMore, ChevronRight, MoreVert as MoreIcon,
  Edit as EditIcon, Delete as DeleteIcon, Add as AddIcon,
} from '@mui/icons-material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { useTopics, useCreateTopic, useDeleteTopic, useUpdateTopic } from '../hooks/useTopics';
import { useUpdateGradeSubject } from '../hooks/useGradeSubjects';
import { GradeSubjectForm } from './GradeSubjectForm';
import { TopicForm } from './TopicForm';
import { TopicNode } from './TopicNode';
import type { GradeSubject } from '../types/GradeSubject';
import type { Topic, CreateTopicRequest } from '../types/Topic';

interface GradeSubjectNodeProps {
  gradeSubject: GradeSubject;
  onDelete: (id: number) => void;
  isDeleting?: boolean;
}

export const GradeSubjectNode: React.FC<GradeSubjectNodeProps> = ({ gradeSubject, onDelete, isDeleting }) => {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [gsEditOpen, setGsEditOpen] = useState(false);
  const [topicFormOpen, setTopicFormOpen] = useState(false);
  const [editingTopic, setEditingTopic] = useState<Topic | null>(null);

  const { data: topics, isLoading: topicsLoading, isError: topicsError, refetch: refetchTopics } = useTopics(expanded ? gradeSubject.id : null);
  const updateGradeSubject = useUpdateGradeSubject();
  const createTopic = useCreateTopic();
  const deleteTopic = useDeleteTopic();
  const updateTopic = useUpdateTopic();

  const handleCreateTopic = (data: CreateTopicRequest) => {
    createTopic.mutate(data, {
      onSuccess: () => { setTopicFormOpen(false); },
    });
  };

  const handleUpdateTopic = (data: Partial<CreateTopicRequest>) => {
    if (!editingTopic) return;
    updateTopic.mutate({ id: editingTopic.id, data }, {
      onSuccess: () => { setEditingTopic(null); },
    });
  };

  const handleDeleteTopic = (id: number) => {
    deleteTopic.mutate(id);
  };

  const handleEdit = (data: { title?: string; description?: string | null }) => {
    updateGradeSubject.mutate({ id: gradeSubject.id, data }, {
      onSuccess: () => { setGsEditOpen(false); },
    });
  };

  return (
    <Box>
      <Box
        sx={{
          display: 'flex', alignItems: 'center', gap: 1, py: 1, px: 2, ml: 1,
          borderRadius: 1, cursor: 'pointer',
          '&:hover': { bgcolor: 'action.hover' },
          opacity: isDeleting ? 0.5 : 1,
        }}
        onClick={() => setExpanded(!expanded)}
      >
        {expanded ? <ExpandMore fontSize="small" /> : <ChevronRight fontSize="small" />}
        <Box
          component="span"
          sx={{ fontSize: 20, lineHeight: 1, fontFamily: '"Material Symbols Rounded"', color: 'primary.main' }}
        >
          book
        </Box>
        <Typography variant="subtitle2" sx={{ fontWeight: 600, flex: 1 }}>
          {gradeSubject.subjectName ?? `#${gradeSubject.subjectId}`}
          {gradeSubject.gradeName && (
            <Chip label={gradeSubject.gradeName} size="small" sx={{ ml: 1 }} variant="outlined" />
          )}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {gradeSubject.topicCount ?? 0} {t('education.topics.title').toLowerCase()}
        </Typography>
        <IconButton size="small" onClick={(e) => { e.stopPropagation(); setAnchorEl(e.currentTarget); }}>
          <MoreIcon fontSize="small" />
        </IconButton>
        <Menu anchorEl={anchorEl} open={!!anchorEl} onClose={() => setAnchorEl(null)}>
          <MenuItem onClick={() => { setAnchorEl(null); setGsEditOpen(true); }}>
            <ListItemIcon><EditIcon fontSize="small" /></ListItemIcon>
            <ListItemText>{t('common.edit')}</ListItemText>
          </MenuItem>
          <MenuItem onClick={() => { setAnchorEl(null); setTopicFormOpen(true); }}>
            <ListItemIcon><AddIcon fontSize="small" /></ListItemIcon>
            <ListItemText>{t('education.topics.createButton')}</ListItemText>
          </MenuItem>
          <MenuItem onClick={() => { setAnchorEl(null); onDelete(gradeSubject.id); }} disabled={isDeleting}>
            <ListItemIcon>{isDeleting ? <CircularProgress size={16} /> : <DeleteIcon fontSize="small" />}</ListItemIcon>
            <ListItemText>{t('common.delete')}</ListItemText>
          </MenuItem>
        </Menu>
      </Box>
      <Collapse in={expanded}>
        <Box sx={{ ml: 1, borderLeft: '2px solid', borderColor: 'divider', pl: 1 }}>
          {topicsLoading && (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
              <CircularProgress size={20} />
            </Box>
          )}
          {topicsError && (
            <Alert severity="error" sx={{ mx: 2, my: 1 }} action={
              <Button size="small" onClick={() => refetchTopics()}>{t('common.retry')}</Button>
            }>
              {t('common.loadFailed')}
            </Alert>
          )}
          {topics?.length === 0 && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', px: 2, py: 1 }}>
              {t('education.topics.empty')}
            </Typography>
          )}
          {topics?.map((topic) => (
            <TopicNode
              key={topic.id}
              topic={topic}
              onEdit={setEditingTopic}
              onDelete={handleDeleteTopic}
              isDeleting={deleteTopic.isPending}
            />
          ))}
        </Box>
      </Collapse>
      <GradeSubjectForm
        open={gsEditOpen}
        mode="edit"
        gradeSubject={gradeSubject}
        isPending={updateGradeSubject.isPending}
        onClose={() => setGsEditOpen(false)}
        onSubmit={handleEdit}
      />
      <TopicForm
        open={topicFormOpen}
        isPending={createTopic.isPending}
        onClose={() => setTopicFormOpen(false)}
        onSubmit={(data) => handleCreateTopic({ ...data, gradeSubjectId: gradeSubject.id })}
      />
      {editingTopic && (
        <TopicForm
          open={!!editingTopic}
          isPending={updateTopic.isPending}
          onClose={() => setEditingTopic(null)}
          onSubmit={handleUpdateTopic}
        />
      )}
    </Box>
  );
};

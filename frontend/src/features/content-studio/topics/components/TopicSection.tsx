import { useState } from 'react';
import {
  Box, Typography, Button, IconButton, Chip, Skeleton,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField,
} from '@mui/material';
import {
  Add as AddIcon, Delete as DeleteIcon, Edit as EditIcon,
  Publish as PublishIcon, Unarchive as UnarchiveIcon,
} from '@mui/icons-material';
import { useTopics, useCreateTopic, useUpdateTopic, useDeleteTopic, usePublishTopic, useArchiveTopic, useRestoreTopic } from '../hooks/useTopics';
import { ConfirmDialog } from '../../../../shared/design-system/components/ConfirmDialog';
import type { Topic, TopicContext } from '../types/Topic';

interface TopicSectionProps {
  context: TopicContext;
  title: string;
}

export const TopicSection: React.FC<TopicSectionProps> = ({ context, title }) => {
  const { data: topics, isLoading } = useTopics(context);
  const createTopic = useCreateTopic(context);
  const updateTopic = useUpdateTopic(context);
  const deleteTopic = useDeleteTopic(context);
  const publishTopic = usePublishTopic(context);
  const archiveTopic = useArchiveTopic(context);
  const restoreTopic = useRestoreTopic(context);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Topic | null>(null);
  const [editTarget, setEditTarget] = useState<Topic | null>(null);

  const [formTitle, setFormTitle] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [sortOrder, setSortOrder] = useState(1);
  const [estimatedHours, setEstimatedHours] = useState('');

  const resetForm = () => {
    setFormTitle('');
    setCode('');
    setDescription('');
    setSortOrder(1);
    setEstimatedHours('');
    setEditTarget(null);
  };

  const openCreate = () => {
    resetForm();
    setDialogOpen(true);
  };

  const openEdit = (topic: Topic) => {
    setEditTarget(topic);
    setFormTitle(topic.title);
    setCode(topic.code);
    setDescription(topic.description || '');
    setSortOrder(topic.sortOrder);
    setEstimatedHours(topic.estimatedHours?.toString() || '');
    setDialogOpen(true);
  };

  const handleSave = () => {
    const data = {
      title: formTitle,
      code,
      description: description || undefined,
      sortOrder,
      estimatedHours: estimatedHours ? Number(estimatedHours) : undefined,
      visibilityScope: 'PRIVATE',
    };
    if (editTarget) {
      updateTopic.mutate({ id: editTarget.id, data }, { onSuccess: () => { setDialogOpen(false); resetForm(); } });
    } else {
      createTopic.mutate(data, { onSuccess: () => { setDialogOpen(false); resetForm(); } });
    }
  };

  if (isLoading) {
    return (
      <Box sx={{ p: 2, pl: 5, display: 'flex', flexDirection: 'column', gap: 1 }}>
        {Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} variant="rounded" height={44} />)}
      </Box>
    );
  }

  return (
    <Box sx={{ p: 2, pl: 5, display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="subtitle2" color="text.secondary">
          Темы «{title}» ({topics?.length ?? 0})
        </Typography>
        <Button size="small" startIcon={<AddIcon />} onClick={openCreate}>
          Добавить тему
        </Button>
      </Box>

      {(!topics || topics.length === 0) && (
        <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
          В этом предмете пока нет тем
        </Typography>
      )}

      {topics?.map((topic, idx) => (
        <Box
          key={topic.id}
          sx={{
            display: 'flex', alignItems: 'center', gap: 2, p: 1.5,
            borderBottom: idx < topics.length - 1 ? '1px solid' : 'none',
            borderColor: 'divider',
            '&:hover': { bgcolor: 'action.hover' },
          }}
        >
          <Typography variant="body2" color="text.secondary" sx={{ minWidth: 24, fontWeight: 600 }}>
            {topic.sortOrder}
          </Typography>
          <Box sx={{ flex: 1 }}>
            <Typography variant="body1" sx={{ fontWeight: 500 }}>
              {topic.title}
            </Typography>
            {topic.description && (
              <Typography variant="caption" color="text.secondary">
                {topic.description}
              </Typography>
            )}
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Chip
              label={topic.status === 'PUBLISHED' ? 'Опубликована' : topic.status === 'ARCHIVED' ? 'Архивирована' : 'Черновик'}
              size="small"
              color={topic.status === 'PUBLISHED' ? 'success' : topic.status === 'ARCHIVED' ? 'default' : 'warning'}
              variant="outlined"
            />
            {topic.estimatedHours && (
              <Chip label={`${topic.estimatedHours} ч`} size="small" variant="outlined" />
            )}
            {topic.status === 'DRAFT' && (
              <IconButton size="small" color="success" onClick={() => publishTopic.mutate(topic.id)} title="Опубликовать">
                <PublishIcon fontSize="small" />
              </IconButton>
            )}
            {topic.status === 'PUBLISHED' && (
              <IconButton size="small" color="warning" onClick={() => archiveTopic.mutate(topic.id)} title="Архивировать">
                <DeleteIcon fontSize="small" />
              </IconButton>
            )}
            {topic.status === 'ARCHIVED' && (
              <IconButton size="small" onClick={() => restoreTopic.mutate(topic.id)} title="Восстановить">
                <UnarchiveIcon fontSize="small" />
              </IconButton>
            )}
            <IconButton size="small" onClick={() => openEdit(topic)}>
              <EditIcon fontSize="small" />
            </IconButton>
            <IconButton size="small" color="error" onClick={() => setDeleteTarget(topic)}>
              <DeleteIcon fontSize="small" />
            </IconButton>
          </Box>
        </Box>
      ))}

      <TopicDialog
        open={dialogOpen}
        title={editTarget ? 'Редактировать тему' : 'Создать тему'}
        titleValue={formTitle}
        codeValue={code}
        descriptionValue={description}
        sortOrderValue={sortOrder}
        estimatedHoursValue={estimatedHours}
        isPending={createTopic.isPending || updateTopic.isPending}
        onTitleChange={setFormTitle}
        onCodeChange={setCode}
        onDescriptionChange={setDescription}
        onSortOrderChange={setSortOrder}
        onEstimatedHoursChange={setEstimatedHours}
        onSave={handleSave}
        onClose={() => { setDialogOpen(false); resetForm(); }}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="Удаление темы"
        message={`Вы уверены, что хотите удалить тему "${deleteTarget?.title}"?`}
        confirmLabel="Удалить"
        confirmColor="error"
        isPending={deleteTopic.isPending}
        onConfirm={() => deleteTarget && deleteTopic.mutate(deleteTarget.id, { onSuccess: () => setDeleteTarget(null) })}
        onCancel={() => setDeleteTarget(null)}
      />
    </Box>
  );
};

interface TopicDialogProps {
  open: boolean;
  title: string;
  titleValue: string;
  codeValue: string;
  descriptionValue: string;
  sortOrderValue: number;
  estimatedHoursValue: string;
  isPending: boolean;
  onTitleChange: (v: string) => void;
  onCodeChange: (v: string) => void;
  onDescriptionChange: (v: string) => void;
  onSortOrderChange: (v: number) => void;
  onEstimatedHoursChange: (v: string) => void;
  onSave: () => void;
  onClose: () => void;
}

export const TopicDialog: React.FC<TopicDialogProps> = ({
  open, title, titleValue, codeValue, descriptionValue,
  sortOrderValue, estimatedHoursValue, isPending,
  onTitleChange, onCodeChange, onDescriptionChange,
  onSortOrderChange, onEstimatedHoursChange,
  onSave, onClose,
}) => (
  <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
    <DialogTitle sx={{ fontWeight: 600 }}>{title}</DialogTitle>
    <DialogContent>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
        <TextField label="Название" value={titleValue} onChange={(e) => onTitleChange(e.target.value)} fullWidth required />
        <TextField label="Код" value={codeValue} onChange={(e) => onCodeChange(e.target.value)} fullWidth required helperText="Уникальный код темы" />
        <TextField label="Описание" value={descriptionValue} onChange={(e) => onDescriptionChange(e.target.value)} fullWidth multiline rows={3} />
        <TextField label="Порядок сортировки" type="number" value={sortOrderValue} onChange={(e) => onSortOrderChange(Number(e.target.value))} fullWidth />
        <TextField label="Оценочное время (часы)" type="number" value={estimatedHoursValue} onChange={(e) => onEstimatedHoursChange(e.target.value)} fullWidth />
      </Box>
    </DialogContent>
    <DialogActions sx={{ px: 3, pb: 2 }}>
      <Button onClick={onClose} disabled={isPending}>Отмена</Button>
      <Button variant="contained" onClick={onSave} disabled={isPending || !titleValue || !codeValue}>
        Сохранить
      </Button>
    </DialogActions>
  </Dialog>
);

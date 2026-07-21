import React, { useState, useEffect } from 'react';
import { Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField, Grid } from '@mui/material';
import { useCreateTopic, usePatchTopic } from '../hooks/useTopicsCrud';
import type { CurriculumTopic, PatchTopicRequest } from '../types/topics.types';

type Mode = 'create' | 'edit';

interface TopicDialogProps {
  mode: Mode;
  parentId: number;
  topic?: CurriculumTopic | null;
  open: boolean;
  onClose: () => void;
}

export const TopicDialog: React.FC<TopicDialogProps> = ({ mode, parentId, topic, open, onClose }) => {
  const createMutation = useCreateTopic(parentId);
  const patchMutation = usePatchTopic(parentId);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [sortOrder, setSortOrder] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      if (mode === 'edit' && topic) {
        setName(topic.name);
        setCode(topic.code ?? '');
        setDescription(topic.description ?? '');
        setSortOrder(topic.sortOrder);
      } else {
        setName('');
        setCode('');
        setDescription('');
        setSortOrder(0);
      }
      setError('');
    }
  }, [open, mode, topic]);

  const handleSubmit = async () => {
    if (!name.trim()) { setError('Название обязательно'); return; }
    setError('');
    try {
      if (mode === 'create') {
        await createMutation.mutateAsync({ name, code: code || undefined, description: description || undefined, sortOrder });
      } else if (mode === 'edit' && topic) {
        const body: PatchTopicRequest = { version: topic.version };
        if (name !== topic.name) body.name = name;
        if (code !== (topic.code ?? '')) body.code = code || undefined;
        if (description !== (topic.description ?? '')) body.description = description || undefined;
        if (sortOrder !== topic.sortOrder) body.sortOrder = sortOrder;
        await patchMutation.mutateAsync({ id: topic.id, body });
      }
      onClose();
    } catch { setError('Ошибка сохранения'); }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{mode === 'create' ? 'Создать тему' : 'Редактировать тему'}</DialogTitle>
      <DialogContent>
        <Grid container spacing={2} sx={{ mt: 0.5 }}>
          <Grid item xs={12}>
            <TextField label="Название *" size="small" fullWidth value={name}
              onChange={(e) => setName(e.target.value)} error={!!error} helperText={error} />
          </Grid>
          <Grid item xs={6}>
            <TextField label="Код" size="small" fullWidth value={code}
              onChange={(e) => setCode(e.target.value)} />
          </Grid>
          <Grid item xs={6}>
            <TextField label="Порядок сортировки" type="number" size="small" fullWidth value={sortOrder}
              onChange={(e) => setSortOrder(Math.max(0, Number(e.target.value)))} />
          </Grid>
          <Grid item xs={12}>
            <TextField label="Описание" size="small" fullWidth multiline rows={3} value={description}
              onChange={(e) => setDescription(e.target.value)} />
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Отмена</Button>
        <Button variant="contained" onClick={handleSubmit} disabled={createMutation.isPending || patchMutation.isPending}>
          {mode === 'create' ? 'Создать' : 'Сохранить'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

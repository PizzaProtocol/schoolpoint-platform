import React, { useState, useEffect } from 'react';
import { Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField, Grid, CircularProgress } from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import type { TopicResponse } from '../types/topics.types';

type Mode = 'create' | 'edit';

interface TopicDialogProps {
  mode: Mode;
  gradeSubjectId: number;
  topic?: TopicResponse | null;
  open: boolean;
  isPending?: boolean;
  onClose: () => void;
  onSubmit: (data: { title: string; code: string; description?: string; sortOrder: number }) => void;
}

export const TopicDialog: React.FC<TopicDialogProps> = ({ mode, gradeSubjectId, topic, open, isPending, onClose, onSubmit }) => {
  const { t } = useTranslation();
  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [sortOrder, setSortOrder] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      if (mode === 'edit' && topic) {
        setTitle(topic.title);
        setCode(topic.code ?? '');
        setDescription(topic.description ?? '');
        setSortOrder(topic.sortOrder);
      } else {
        setTitle('');
        setCode('');
        setDescription('');
        setSortOrder(0);
      }
      setError('');
    }
  }, [open, mode, topic]);

  const handleSubmit = () => {
    if (!title.trim()) { setError('Title is required'); return; }
    if (!code.trim()) { setError('Code is required'); return; }
    setError('');
    onSubmit({ title: title.trim(), code: code.trim(), description: description.trim() || undefined, sortOrder });
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{mode === 'create' ? t('topics.createTitle') : t('topics.editTitle')}</DialogTitle>
      <DialogContent>
        <Grid container spacing={2} sx={{ mt: 0.5 }}>
          <Grid item xs={12}>
            <TextField label={t('topics.fieldTitle')} size="small" fullWidth required value={title}
              onChange={(e) => setTitle(e.target.value)} error={!!error} helperText={error} />
          </Grid>
          <Grid item xs={6}>
            <TextField label={t('topics.fieldCode')} size="small" fullWidth required value={code}
              onChange={(e) => setCode(e.target.value)} />
          </Grid>
          <Grid item xs={6}>
            <TextField label={t('topics.fieldSortOrder')} type="number" size="small" fullWidth value={sortOrder}
              onChange={(e) => setSortOrder(Math.max(0, Number(e.target.value)))} />
          </Grid>
          <Grid item xs={12}>
            <TextField label={t('topics.fieldDescription')} size="small" fullWidth multiline rows={3} value={description}
              onChange={(e) => setDescription(e.target.value)} />
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={isPending}>{t('common.cancel')}</Button>
        <Button variant="contained" onClick={handleSubmit} disabled={isPending}>
          {isPending ? <CircularProgress size={20} color="inherit" /> : (mode === 'create' ? t('common.create') : t('common.save'))}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

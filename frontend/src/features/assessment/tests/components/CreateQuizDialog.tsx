import React, { useState } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField, MenuItem, FormControlLabel, Switch, Grid,
} from '@mui/material';
import { useCreateQuiz } from '../hooks/useQuizMutations';
import type { QuizCreateRequest } from '../types/quiz.types';

const QUIZ_TYPES = ['CONTROL', 'INDEPENDENT', 'HOMEWORK', 'TRAINING', 'EXAM', 'OLYMPIAD', 'VERIFICATION'];
const ATTEMPT_OPTIONS = [1, 2, 3, 0];

interface CreateQuizDialogProps {
  open: boolean;
  onClose: () => void;
}

export const CreateQuizDialog: React.FC<CreateQuizDialogProps> = ({ open, onClose }) => {
  const createMutation = useCreateQuiz();
  const [form, setForm] = useState<QuizCreateRequest>({
    title: '', description: '', quizType: 'TRAINING',
    timeLimitMinutes: 0, attemptLimit: 0, randomOrder: false, shuffleAnswers: false,
  });
  const [error, setError] = useState('');

  const handleChange = (field: keyof QuizCreateRequest, value: unknown) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async () => {
    if (!form.title.trim()) { setError('Title is required'); return; }
    setError('');
    try {
      const payload = {
        ...form,
        timeLimitMinutes: form.timeLimitMinutes || undefined,
        attemptLimit: form.attemptLimit || undefined,
      };
      await createMutation.mutateAsync(payload);
      onClose();
      setForm({ title: '', description: '', quizType: 'TRAINING', timeLimitMinutes: 0, attemptLimit: 0, randomOrder: false, shuffleAnswers: false });
    } catch {
      setError('Failed to create quiz');
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Создать тест</DialogTitle>
      <DialogContent>
        <Grid container spacing={2} sx={{ mt: 0.5 }}>
          <Grid item xs={12}>
            <TextField label="Название теста" size="small" fullWidth required value={form.title}
              onChange={(e) => handleChange('title', e.target.value)} error={!!error} helperText={error} />
          </Grid>
          <Grid item xs={12}>
            <TextField label="Описание" size="small" fullWidth multiline rows={2} value={form.description}
              onChange={(e) => handleChange('description', e.target.value)} />
          </Grid>
          <Grid item xs={6}>
            <TextField select label="Тип теста" size="small" fullWidth value={form.quizType}
              onChange={(e) => handleChange('quizType', e.target.value)}>
              {QUIZ_TYPES.map((qt) => <MenuItem key={qt} value={qt}>{qt}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid item xs={3}>
            <TextField label="Время (мин)" type="number" size="small" fullWidth value={form.timeLimitMinutes}
              onChange={(e) => handleChange('timeLimitMinutes', Math.max(0, Number(e.target.value)))} />
          </Grid>
          <Grid item xs={3}>
            <TextField select label="Попытки" size="small" fullWidth value={form.attemptLimit}
              onChange={(e) => handleChange('attemptLimit', Number(e.target.value))}>
              {ATTEMPT_OPTIONS.map((a) => <MenuItem key={a} value={a}>{a === 0 ? '∞' : a}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid item xs={6}>
            <FormControlLabel control={<Switch checked={form.randomOrder} onChange={(e) => handleChange('randomOrder', e.target.checked)} />} label="Перемешать вопросы" />
          </Grid>
          <Grid item xs={6}>
            <FormControlLabel control={<Switch checked={form.shuffleAnswers} onChange={(e) => handleChange('shuffleAnswers', e.target.checked)} />} label="Перемешать варианты" />
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Отмена</Button>
        <Button onClick={handleSubmit} variant="contained" disabled={createMutation.isPending}>
          {createMutation.isPending ? 'Создание…' : 'Создать'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

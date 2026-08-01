import React, { useState, useEffect } from 'react';
import { Box, Button, FormControl, InputLabel, MenuItem, Paper, Select, TextField, Typography, Alert } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { CONTENT_ROUTES } from '../../../../app/router/routes';
import { useCreateQuiz } from '../hooks/useQuizMutations';
import { cascadeApi } from '../../api/cascadeApi';
import type { QuizCreateRequest } from '../types/quiz.types';

interface CascadeLevel {
  id: number | null;
  loading: boolean;
  options: { id: number; name: string }[];
}

export const CreateTestPage: React.FC = () => {
  const navigate = useNavigate();
  const createMutation = useCreateQuiz();

  const [programs, setPrograms] = useState<CascadeLevel>({ id: null, loading: false, options: [] });
  const [curricula, setCurricula] = useState<CascadeLevel>({ id: null, loading: false, options: [] });
  const [topics, setTopics] = useState<CascadeLevel>({ id: null, loading: false, options: [] });
  const [lessons, setLessons] = useState<CascadeLevel>({ id: null, loading: false, options: [] });

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState('DRAFT');
  const [error, setError] = useState('');

  useEffect(() => {
    cascadeApi.programs()
      .then((items) => setPrograms((p) => ({ ...p, options: items.map((x) => ({ id: x.id, name: x.title })) })))
      .catch(() => setPrograms((p) => ({ ...p, options: [] })));
  }, []);

  const loadCurricula = (programId: number) => {
    setCurricula({ id: null, loading: true, options: [] });
    setTopics({ id: null, loading: false, options: [] });
    setLessons({ id: null, loading: false, options: [] });
    cascadeApi.curricula(programId)
      .then((items) => setCurricula({ id: null, loading: false, options: items.map((x) => ({ id: x.id, name: x.title })) }))
      .catch(() => setCurricula({ id: null, loading: false, options: [] }));
  };

  const loadTopics = (curriculumId: number) => {
    setTopics({ id: null, loading: true, options: [] });
    setLessons({ id: null, loading: false, options: [] });
    cascadeApi.topics(curriculumId)
      .then((items) => setTopics({ id: null, loading: false, options: items.map((x) => ({ id: x.id, name: x.title })) }))
      .catch(() => setTopics({ id: null, loading: false, options: [] }));
  };

  const loadLessons = (topicId: number) => {
    setLessons({ id: null, loading: true, options: [] });
    cascadeApi.lessons(topicId)
      .then((items) => setLessons({ id: null, loading: false, options: items.map((x) => ({ id: x.id, name: x.title })) }))
      .catch(() => setLessons({ id: null, loading: false, options: [] }));
  };

  const handleSubmit = async () => {
    if (!title.trim()) { setError('Название обязательно'); return; }
    if (!lessons.id) { setError('Выберите урок'); return; }
    setError('');
    try {
      await createMutation.mutateAsync({
        title, description, status, lessonId: lessons.id,
        quizType: 'TRAINING', timeLimitMinutes: 0, attemptLimit: 0,
        randomOrder: false, shuffleAnswers: false,
      } as QuizCreateRequest);
      navigate(CONTENT_ROUTES.tests);
    } catch { setError('Ошибка создания теста'); }
  };

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Typography variant="h5" sx={{ fontWeight: 700 }}>Создание теста</Typography>

      <Paper variant="outlined" sx={{ p: 3, borderRadius: 2 }}>
        <Typography sx={{ fontWeight: 700, mb: 2, fontSize: '0.9rem' }}>1. Выберите место в учебной программе</Typography>

        <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
          <FormControl size="small" sx={{ minWidth: 150 }}>
            <InputLabel>Программа *</InputLabel>
            <Select value={programs.id ?? ''} label="Программа *" onChange={(e) => { const v = Number(e.target.value); setPrograms((p) => ({ ...p, id: v })); loadCurricula(v); }}>
              <MenuItem value="">—</MenuItem>
              {programs.options.map((o) => <MenuItem key={o.id} value={o.id}>{o.name}</MenuItem>)}
            </Select>
          </FormControl>

          <FormControl size="small" sx={{ minWidth: 150 }} disabled={!programs.id}>
            <InputLabel>Учебный план *</InputLabel>
            <Select value={curricula.id ?? ''} label="Учебный план *" onChange={(e) => { const v = Number(e.target.value); setCurricula((p) => ({ ...p, id: v })); loadTopics(v); }}>
              <MenuItem value="">—</MenuItem>
              {curricula.options.map((o) => <MenuItem key={o.id} value={o.id}>{o.name}</MenuItem>)}
            </Select>
          </FormControl>

          <FormControl size="small" sx={{ minWidth: 150 }} disabled={!curricula.id}>
            <InputLabel>Тема *</InputLabel>
            <Select value={topics.id ?? ''} label="Тема *" onChange={(e) => { const v = Number(e.target.value); setTopics((p) => ({ ...p, id: v })); loadLessons(v); }}>
              <MenuItem value="">—</MenuItem>
              {topics.options.map((o) => <MenuItem key={o.id} value={o.id}>{o.name}</MenuItem>)}
            </Select>
          </FormControl>

          <FormControl size="small" sx={{ minWidth: 150 }} disabled={!topics.id}>
            <InputLabel>Урок *</InputLabel>
            <Select value={lessons.id ?? ''} label="Урок *" onChange={(e) => setLessons((p) => ({ ...p, id: Number(e.target.value) }))}>
              <MenuItem value="">—</MenuItem>
              {lessons.options.map((o) => <MenuItem key={o.id} value={o.id}>{o.name}</MenuItem>)}
            </Select>
          </FormControl>
        </Box>
      </Paper>

      {lessons.id && (
        <Paper variant="outlined" sx={{ p: 3, borderRadius: 2 }}>
          <Typography sx={{ fontWeight: 700, mb: 2, fontSize: '0.9rem' }}>2. Данные теста</Typography>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <TextField label="Название теста *" size="small" fullWidth value={title} onChange={(e) => setTitle(e.target.value)} />
            <TextField label="Описание" size="small" fullWidth multiline rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
            <FormControl size="small" sx={{ minWidth: 140 }}>
              <InputLabel>Статус</InputLabel>
              <Select value={status} label="Статус" onChange={(e) => setStatus(e.target.value)}>
                <MenuItem value="DRAFT">Черновик</MenuItem>
                <MenuItem value="PUBLISHED">Опубликован</MenuItem>
              </Select>
            </FormControl>
          </Box>
        </Paper>
      )}

      <Box sx={{ display: 'flex', gap: 1.5, justifyContent: 'flex-end' }}>
        <Button onClick={() => navigate(CONTENT_ROUTES.tests)}>Отмена</Button>
        <Button variant="contained" onClick={handleSubmit} disabled={createMutation.isPending || !lessons.id}>
          {createMutation.isPending ? 'Создание…' : 'Создать тест'}
        </Button>
      </Box>
    </Box>
  );
};

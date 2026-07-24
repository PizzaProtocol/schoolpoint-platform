import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Box, Button, Chip, FormControl, InputLabel, Grid, MenuItem, Paper, Skeleton, Select, TextField, Typography } from '@mui/material';
import { ArrowBack as ArrowBackIcon, Clear as ClearIcon, Quiz as QuizIcon } from '@mui/icons-material';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ROUTES } from '../../../../app/router/routes';
import { useGradeLevels } from '../../../reference/grade-levels/hooks/useGradeLevels';
import { useGradeSubjectOptions } from '../../hooks/useGradeSubjectOptions';
import { useProgramsList } from '../../../reference/programs/hooks/usePrograms';
import { QuestionType, ContentScope, type DifficultyLevel } from '../../core/enums';

const QUESTION_TYPES = [
  { value: QuestionType.SINGLE_CHOICE, label: 'Один выбор' },
  { value: QuestionType.MULTIPLE_CHOICE, label: 'Несколько ответов' },
  { value: QuestionType.TRUE_FALSE, label: 'Верно / Неверно' },
  { value: QuestionType.SHORT_TEXT, label: 'Ввод текста' },
  { value: QuestionType.NUMBER, label: 'Числовой ответ' },
];
const DIFFICULTY_LABELS = ['Очень лёгкий', 'Лёгкий', 'Средний', 'Сложный', 'Очень сложный'];
const SCOPE_LABELS: Record<ContentScope, string> = { [ContentScope.PRIVATE]: 'Личная', [ContentScope.SCHOOL]: 'Школьная', [ContentScope.SYSTEM]: 'Системная' };
const STEP_KEYS = ['gradeId', 'subjectId', 'programId', 'topicId', 'chapterId', 'lessonId', 'activityId'];
const STEP_LABELS = ['Класс', 'Предмет', 'Программа', 'Тема', 'Раздел', 'Урок', 'Активность'];

interface AnswerOption { id: string; text: string; correct: boolean }

export const QuestionCreatePage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const prefillActivityId = searchParams.get('activity');

  const [gradeId, setGradeId] = useState<number | null>(null);
  const [subjectId, setSubjectId] = useState<number | null>(null);
  const [programId, setProgramId] = useState<number | null>(null);
  const [topicId, setTopicId] = useState<number | null>(null);
  const [chapterId, setChapterId] = useState<number | null>(null);
  const [lessonId, setLessonId] = useState<number | null>(null);
  const [activityId, setActivityId] = useState<number | null>(prefillActivityId ? Number(prefillActivityId) : null);

  const [title, setTitle] = useState('');
  const [questionText, setQuestionText] = useState('');
  const [questionType, setQuestionType] = useState<QuestionType>(QuestionType.SINGLE_CHOICE);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(3);
  const [points, setPoints] = useState(10);
  const [scope, setScope] = useState<ContentScope>(ContentScope.SCHOOL);
  const [explanation, setExplanation] = useState('');
  const [hint, setHint] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [options, setOptions] = useState<AnswerOption[]>([{ id: '1', text: '', correct: true }, { id: '2', text: '', correct: false }, { id: '3', text: '', correct: false }, { id: '4', text: '', correct: false }]);
  const [triedToSave, setTriedToSave] = useState(false);
  const [formLoading, setFormLoading] = useState(false);
  const [fadeIn, setFadeIn] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  const prevActivityRef = useRef<number | null>(null);

  const context = { gradeId, subjectId, programId, topicId, chapterId, lessonId, activityId };
  const ctxValues = STEP_KEYS.map((k) => context[k as keyof typeof context]);
  const lastSelectedIdx = ctxValues.reduce<number>((last, v, i) => (v != null ? i : last), -1);
  const contextSelected = activityId != null;

  useEffect(() => {
    if (activityId != null && activityId !== prevActivityRef.current) {
      prevActivityRef.current = activityId;
      setFormLoading(true); setTriedToSave(false); setFadeIn(false);
      const timer = setTimeout(() => { setFormLoading(false); setTimeout(() => setFadeIn(true), 50); }, 600);
      return () => clearTimeout(timer);
    }
  }, [activityId]);

  useEffect(() => { if (!contextSelected && fadeIn) setFadeIn(false); }, [contextSelected]);

  const { data: gradeLevels } = useGradeLevels();
  const { data: subjectOptions, subjectMap, curriculumBySubjectId } = useGradeSubjectOptions(gradeId);
  const curriculumId: number | null | undefined = subjectId ? curriculumBySubjectId[subjectId]?.id : undefined;
  const { data: programsPage } = useProgramsList({
    curriculumId: curriculumId ?? null,
    page: 0,
    size: 100,
  });
  const programOptions = programsPage?.content ?? [];

  const activeGrade = gradeLevels?.find((g) => g.id === gradeId);
  const activeSubject = subjectId ? { name: subjectMap[subjectId] ?? '' } : null;

  const validate = useCallback((): Record<string, string> => {
    const e: Record<string, string> = {};
    if (!title.trim()) e.title = 'Укажите название вопроса.';
    if (!questionText.trim()) e.questionText = 'Введите текст вопроса.';
    if ((Object.values(QuestionType) as QuestionType[]).slice(0, 3).includes(questionType)) {
      const filled = options.filter((o) => o.text.trim());
      if (filled.length < 2) e.options = 'Добавьте минимум 2 варианта ответа.';
      else if (!filled.some((o) => o.correct)) e.options = 'Выберите правильный ответ.';
      if (questionType === QuestionType.SINGLE_CHOICE && filled.filter((o) => o.correct).length !== 1) e.options = 'Выберите ровно один правильный ответ.';
    }
    return e;
  }, [title, questionText, questionType, options]);
  const validationErrors = triedToSave ? validate() : {};

  const clearBelow = (key: string) => {
    const reset: Record<string, null> = {};
    const idx = STEP_KEYS.indexOf(key);
    if (idx >= 0) for (let i = idx + 1; i < STEP_KEYS.length; i++) reset[STEP_KEYS[i]] = null;
    return reset;
  };

  const setAndClear = (key: string, value: number | null) => {
    const below = clearBelow(key);
    switch (key) {
      case 'gradeId': setGradeId(value); setSubjectId(below.subjectId); setProgramId(below.programId); setTopicId(below.topicId); setChapterId(below.chapterId); setLessonId(below.lessonId); setActivityId(below.activityId); break;
      case 'subjectId': setSubjectId(value); setProgramId(below.programId); setTopicId(below.topicId); setChapterId(below.chapterId); setLessonId(below.lessonId); setActivityId(below.activityId); break;
      case 'programId': setProgramId(value); setTopicId(below.topicId); setChapterId(below.chapterId); setLessonId(below.lessonId); setActivityId(below.activityId); break;
      case 'topicId': setTopicId(value); setChapterId(below.chapterId); setLessonId(below.lessonId); setActivityId(below.activityId); break;
      case 'chapterId': setChapterId(value); setLessonId(below.lessonId); setActivityId(below.activityId); break;
      case 'lessonId': setLessonId(value); setActivityId(below.activityId); break;
      case 'activityId': setActivityId(value); break;
    }
  };

  const handleOptionChange = (id: string, text: string) => setOptions((prev) => prev.map((o) => (o.id === id ? { ...o, text } : o)));
  const handleCorrectChange = (id: string) => {
    if (questionType === QuestionType.SINGLE_CHOICE || questionType === QuestionType.TRUE_FALSE)
      setOptions((prev) => prev.map((o) => ({ ...o, correct: o.id === id })));
    else setOptions((prev) => prev.map((o) => (o.id === id ? { ...o, correct: !o.correct } : o)));
  };
  const addOption = () => setOptions((prev) => [...prev, { id: String(Date.now()), text: '', correct: false }]);
  const removeOption = (id: string) => { if (options.length > 2) setOptions((prev) => prev.filter((o) => o.id !== id)); };
  const handleAddTag = () => { const t = tagInput.trim(); if (t && !tags.includes(t)) { setTags([...tags, t]); setTagInput(''); } };
  const handleSave = () => { setTriedToSave(true); if (Object.keys(validate()).length > 0) { formRef.current?.scrollIntoView({ behavior: 'smooth' }); return; } navigate(ROUTES.assessmentQuestions); };

  const clearAll = () => { setGradeId(null); setSubjectId(null); setProgramId(null); setTopicId(null); setChapterId(null); setLessonId(null); setActivityId(null); };

  const savedQs = (() => { const p = new URLSearchParams(); if (gradeId) p.set('gradeId', String(gradeId)); if (subjectId) p.set('subjectId', String(subjectId)); if (topicId) p.set('topicId', String(topicId)); if (chapterId) p.set('chapterId', String(chapterId)); if (activityId) p.set('activityId', String(activityId)); return p.toString(); })();

  const fields: Array<{ key: string; label: string; value: number | null; set: (v: number | null) => void; disabled: boolean; options: Array<{ value: number; label: string }> }> = [
    { key: 'gradeId', label: 'Класс', value: gradeId, set: (v) => setAndClear('gradeId', v), disabled: false, options: (gradeLevels ?? []).filter((g) => g.active).sort((a, b) => a.level - b.level).map((g) => ({ value: g.id, label: g.name })) },
    { key: 'subjectId', label: 'Предмет', value: subjectId, set: (v) => setAndClear('subjectId', v), disabled: !gradeId, options: subjectOptions },
    { key: 'programId', label: 'Программа', value: programId, set: (v) => setAndClear('programId', v), disabled: !subjectId, options: programOptions.map((p) => ({ value: p.id, label: p.name })) },
    { key: 'topicId', label: 'Тема', value: topicId, set: (v) => setAndClear('topicId', v), disabled: !programId, options: [{ value: 1, label: 'Алгебра' }, { value: 2, label: 'Геометрия' }] },
    { key: 'chapterId', label: 'Раздел', value: chapterId, set: (v) => setAndClear('chapterId', v), disabled: !topicId, options: [{ value: 1, label: 'Дроби' }, { value: 2, label: 'Уравнения' }] },
    { key: 'lessonId', label: 'Урок', value: lessonId, set: (v) => setAndClear('lessonId', v), disabled: !chapterId, options: [{ value: 1, label: 'Урок №1' }, { value: 2, label: 'Урок №2' }, { value: 3, label: 'Урок №3' }] },
    { key: 'activityId', label: 'Активность', value: activityId, set: (v) => setAndClear('activityId', v), disabled: !lessonId, options: [{ value: 1, label: 'Практика №1' }, { value: 2, label: 'Тест №1' }, { value: 3, label: 'Домашнее задание' }] },
  ];

  const ctxLabels: string[] = [];
  if (activeGrade) ctxLabels.push(activeGrade.name);
  if (activeSubject) ctxLabels.push(activeSubject.name);
  if (programId) {
    const p = programOptions.find((p) => p.id === programId);
    ctxLabels.push(p?.name ?? `Программа #${programId}`);
  }
  if (topicId) ctxLabels.push(`Тема #${topicId}`);
  if (chapterId) ctxLabels.push(`Раздел #${chapterId}`);
  if (lessonId) ctxLabels.push(`Урок #${lessonId}`);
  if (activityId) ctxLabels.push(`Активность #${activityId}`);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', maxWidth: 1280, mx: 'auto', width: '100%', pb: 6, px: { xs: 2, md: 0 } }}>
      {/* Breadcrumb */}
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexWrap: 'wrap' }}>
          {[{ label: 'Контент-центр', onClick: () => navigate(ROUTES.content) }, { label: 'Банк вопросов', onClick: () => navigate(ROUTES.assessmentQuestions) }, ...ctxLabels.map((l) => ({ label: l, onClick: undefined })), { label: 'Новый вопрос', onClick: undefined }].map((cr, i, arr) => (
            <React.Fragment key={i}>
              {i > 0 && <Typography variant="caption" color="text.disabled" sx={{ fontSize: '0.65rem' }}>›</Typography>}
              <Typography variant="caption" onClick={cr.onClick} sx={{ cursor: cr.onClick ? 'pointer' : 'default', color: i === arr.length - 1 ? 'text.primary' : 'text.disabled', fontWeight: i === arr.length - 1 ? 600 : 400, fontSize: '0.7rem', '&:hover': cr.onClick ? { color: 'primary.main' } : {} }}>{cr.label}</Typography>
            </React.Fragment>
          ))}
        </Box>
        <Button size="small" onClick={() => navigate(savedQs ? `${ROUTES.assessmentQuestions}?${savedQs}` : ROUTES.assessmentQuestions)} sx={{ textTransform: 'none', color: 'text.disabled', fontSize: '0.7rem', fontWeight: 500, flexShrink: 0, '&:hover': { color: 'primary.main' } }}>← Назад</Button>
      </Box>

      {/* Header */}
      <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2, mb: 2 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, letterSpacing: '-0.02em', mb: 0.5, lineHeight: 1.2 }}>Новый вопрос</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.4 }}>Создание нового вопроса в выбранной образовательной активности.</Typography>
        </Box>
        {contextSelected && !formLoading && (
          <Box sx={{ display: 'flex', gap: 1, flexShrink: 0 }}>
            <Button variant="outlined" onClick={handleSave} sx={{ textTransform: 'none', borderRadius: 1.5, px: 2 }}>Черновик</Button>
            <Button variant="contained" onClick={handleSave} sx={{ textTransform: 'none', borderRadius: 1.5, px: 2.5, bgcolor: '#2e7d32', '&:hover': { bgcolor: '#1b5e20' } }}>Опубликовать</Button>
          </Box>
        )}
      </Box>

      {/* Context card */}
      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2, boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}>
        <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', mb: 2 }}>
          <Box>
            <Typography variant="subtitle2" sx={{ fontWeight: 700, fontSize: '0.85rem', mb: 0.25 }}>Контекст образовательной программы</Typography>
            <Typography variant="caption" color="text.disabled">Выберите место, в котором будет создан вопрос.</Typography>
          </Box>
          {ctxValues.some(Boolean) && (
            <Button size="small" startIcon={<ClearIcon sx={{ fontSize: 16 }} />} onClick={clearAll}
              sx={{ textTransform: 'none', color: 'text.secondary', fontSize: '0.75rem', flexShrink: 0, ml: 1, '&:hover': { color: 'error.main', bgcolor: 'error.soft' } }}>
              Очистить
            </Button>
          )}
        </Box>
        <Grid container spacing={2}>
          {fields.slice(0, 4).map((f) => (
            <Grid item xs={12} sm={6} md={3} key={f.key}>
              <FormControl fullWidth size="small" sx={{ opacity: f.disabled && !f.value ? 0.4 : 1, transition: 'opacity 0.2s', '& .MuiOutlinedInput-root': { '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: f.disabled ? undefined : 'primary.main' } } }}>
                <InputLabel>{f.label}</InputLabel>
                <Select value={f.value ?? ''} label={f.label} disabled={f.disabled && !f.value}
                  onChange={(e) => f.set(e.target.value ? Number(e.target.value) : null)}>
                  {!f.value && <MenuItem value="" disabled>—</MenuItem>}
                  {f.options.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                </Select>
              </FormControl>
            </Grid>
          ))}
        </Grid>
        <Grid container spacing={2} sx={{ mt: 0.5 }}>
          {fields.slice(4).map((f) => (
            <Grid item xs={12} sm={4} key={f.key}>
              <FormControl fullWidth size="small" sx={{ opacity: f.disabled && !f.value ? 0.4 : 1, transition: 'opacity 0.2s', '& .MuiOutlinedInput-root': { '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: f.disabled ? undefined : 'primary.main' } } }}>
                <InputLabel>{f.label}</InputLabel>
                <Select value={f.value ?? ''} label={f.label} disabled={f.disabled && !f.value}
                  onChange={(e) => f.set(e.target.value ? Number(e.target.value) : null)}>
                  {!f.value && <MenuItem value="" disabled>—</MenuItem>}
                  {f.options.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                </Select>
              </FormControl>
            </Grid>
          ))}
        </Grid>
      </Paper>

      {/* Progress indicator */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, my: 1.5, p: 1.5, borderRadius: 1.5, bgcolor: contextSelected ? 'success.soft' : 'action.hover' }}>
        <Box sx={{ flex: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 0.5 }}>
            <Typography variant="caption" sx={{ fontWeight: 700, color: contextSelected ? 'success.main' : 'text.secondary', fontSize: '0.7rem' }}>
              {contextSelected ? 'Контекст выбран' : lastSelectedIdx >= 0 ? `Шаг ${lastSelectedIdx + 1} из 7` : 'Выберите класс'}
            </Typography>
            <Typography variant="caption" sx={{ fontWeight: 700, color: 'text.disabled', fontSize: '0.65rem' }}>
              {Math.min(lastSelectedIdx + 1, 7)} / 7
            </Typography>
          </Box>
          <Box sx={{ width: '100%', height: 6, borderRadius: 3, bgcolor: 'action.disabledBackground', overflow: 'hidden' }}>
            <Box sx={{ width: `${(Math.min(lastSelectedIdx + 1, 7) / 7) * 100}%`, height: '100%', borderRadius: 3, bgcolor: contextSelected ? 'success.main' : 'primary.main', transition: 'width 0.4s ease, background-color 0.3s' }} />
          </Box>
        </Box>
      </Box>

      {/* Empty state */}
      {!contextSelected && (
        <Box sx={{ opacity: 1, transition: 'opacity 0.25s ease' }}>
          <Paper variant="outlined" sx={{ textAlign: 'center', py: 3.5, px: 4, borderRadius: 2 }}>
            <Box sx={{ color: 'text.disabled', mb: 1.5, display: 'flex', justifyContent: 'center' }}><QuizIcon sx={{ fontSize: 52 }} /></Box>
            <Typography variant="h5" sx={{ fontWeight: 600, mb: 1 }}>Выберите образовательную активность</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 380, mx: 'auto', mb: 2.5, lineHeight: 1.5 }}>
              Чтобы начать создание нового вопроса, последовательно выберите место в образовательной программе.
            </Typography>
            <Box sx={{ display: 'flex', justifyContent: 'center' }}>
              <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                {STEP_LABELS.map((label, i) => {
                  const isCompleted = i < lastSelectedIdx;
                  const isActive = i === lastSelectedIdx + 1 || (lastSelectedIdx === -1 && i === 0);
                  return (
                    <React.Fragment key={label}>
                      {i > 0 && <Box sx={{ width: 1.5, height: 14, bgcolor: isCompleted ? 'success.main' : 'divider', transition: 'background-color 0.3s' }} />}
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 0.25 }}>
                        <Box sx={{ width: 24, height: 24, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: isCompleted ? 'success.main' : isActive ? 'primary.main' : 'action.hover', color: (isCompleted || isActive) ? '#fff' : 'text.disabled', fontSize: '0.65rem', fontWeight: 700, transition: 'all 0.3s' }}>
                          {isCompleted ? '✓' : i + 1}
                        </Box>
                        <Typography variant="body2" sx={{ color: isCompleted ? 'success.main' : isActive ? 'text.primary' : 'text.disabled', fontWeight: isCompleted || isActive ? 600 : 400, fontSize: '0.8rem', transition: 'color 0.3s' }}>{label}</Typography>
                      </Box>
                    </React.Fragment>
                  );
                })}
              </Box>
            </Box>
          </Paper>

          {/* Info card */}
          <Paper variant="outlined" sx={{ mt: 2, p: 2, borderRadius: 2, bgcolor: 'action.hover' }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700, fontSize: '0.8rem', mb: 0.5 }}>Что будет создано</Typography>
            <Typography variant="caption" color="text.disabled" sx={{ display: 'block', mb: 1.25, lineHeight: 1.4, maxWidth: 500 }}>
              После выбора образовательной активности откроется редактор вопроса. Все перечисленные элементы будут доступны для заполнения.
            </Typography>
            <Grid container spacing={0.75}>
              {['Название вопроса', 'Текст вопроса', 'Варианты ответов', 'Правильный ответ'].map((item) => (
                <Grid item xs={6} key={item}><Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}><Typography variant="caption" sx={{ color: 'success.main', fontWeight: 700, fontSize: '0.65rem' }}>✓</Typography><Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.7rem' }}>{item}</Typography></Box></Grid>
              ))}
              {['Баллы', 'Объяснение', 'Подсказки', 'Теги'].map((item) => (
                <Grid item xs={6} key={item}><Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}><Typography variant="caption" sx={{ color: 'success.main', fontWeight: 700, fontSize: '0.65rem' }}>✓</Typography><Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.7rem' }}>{item}</Typography></Box></Grid>
              ))}
            </Grid>
          </Paper>
        </Box>
      )}

      {/* Context path (after activity) */}
      {contextSelected && !formLoading && ctxLabels.length > 0 && (
        <Box sx={{ mb: 2, p: 1.5, borderRadius: 2, bgcolor: 'action.hover', display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', transition: 'opacity 0.2s' }}>
          <Typography variant="caption" sx={{ fontWeight: 600, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: '0.6rem' }}>Создаётся в:</Typography>
          {ctxLabels.map((l, i) => (
            <React.Fragment key={i}>
              {i > 0 && <Typography variant="caption" color="text.disabled" sx={{ fontSize: '0.65rem' }}>›</Typography>}
              <Chip size="small" label={l} variant="outlined" sx={{ borderRadius: 1, height: 22, fontSize: '0.65rem', fontWeight: i === ctxLabels.length - 1 ? 600 : 400, borderColor: i === ctxLabels.length - 1 ? 'primary.main' : 'divider' }} />
            </React.Fragment>
          ))}
        </Box>
      )}

      {/* Skeleton */}
      {contextSelected && formLoading && (
        <Paper variant="outlined" sx={{ p: 3, borderRadius: 2 }}>
          <Skeleton variant="rounded" height={24} width="35%" sx={{ mb: 2 }} />
          <Skeleton variant="rounded" height={44} sx={{ mb: 1.5 }} />
          <Box sx={{ display: 'flex', gap: 1.5, mb: 1.5 }}><Skeleton variant="rounded" height={44} sx={{ flex: 1 }} /><Skeleton variant="rounded" height={44} sx={{ flex: 0.5 }} /><Skeleton variant="rounded" height={44} sx={{ flex: 0.3 }} /></Box>
          <Skeleton variant="rounded" height={100} sx={{ mb: 1.5 }} /><Skeleton variant="rounded" height={44} sx={{ mb: 1.5 }} /><Skeleton variant="rounded" height={100} sx={{ mb: 1.5 }} />
          <Box sx={{ display: 'flex', gap: 1.5 }}><Skeleton variant="rounded" height={44} sx={{ flex: 1 }} /><Skeleton variant="rounded" height={44} sx={{ flex: 1 }} /></Box>
        </Paper>
      )}

      {/* Editor */}
      {contextSelected && !formLoading && (
        <Box ref={formRef} sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, opacity: fadeIn ? 1 : 0, transform: fadeIn ? 'translateY(0)' : 'translateY(10px)', transition: 'opacity 0.3s ease, transform 0.3s ease' }}>
          {triedToSave && Object.keys(validationErrors).length > 0 && (
            <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, bgcolor: 'error.soft', borderColor: 'error.main' }}>
              <Typography variant="caption" sx={{ fontWeight: 700, color: 'error.main', textTransform: 'uppercase', letterSpacing: '0.04em', mb: 0.5, display: 'block' }}>Необходимо исправить</Typography>
              {Object.values(validationErrors).map((msg) => <Typography key={msg} variant="caption" color="error.main" sx={{ display: 'block' }}>• {msg}</Typography>)}
            </Paper>
          )}

          <Paper variant="outlined" sx={{ p: 3, borderRadius: 2 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700, fontSize: '0.85rem', mb: 2 }}>Основная информация</Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <TextField fullWidth size="small" label="Название вопроса *" value={title} error={!!validationErrors.title} helperText={validationErrors.title} onChange={(e) => setTitle(e.target.value)} />
              <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
                <FormControl size="small" sx={{ minWidth: 160, flex: { xs: '1 1 100%', sm: '1 1 auto' } }}><InputLabel>Тип вопроса *</InputLabel>
                  <Select value={questionType} label="Тип вопроса *" onChange={(e) => { setQuestionType(e.target.value as QuestionType); setOptions([{ id: '1', text: '', correct: true }, { id: '2', text: '', correct: false }, { id: '3', text: '', correct: false }, { id: '4', text: '', correct: false }]); }}>{QUESTION_TYPES.map((t) => <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>)}</Select></FormControl>
                <FormControl size="small" sx={{ minWidth: 130, flex: { xs: '1 1 100%', sm: '1 1 auto' } }}><InputLabel>Сложность</InputLabel>
                  <Select value={difficulty} label="Сложность" onChange={(e) => setDifficulty(Number(e.target.value) as DifficultyLevel)}>{DIFFICULTY_LABELS.map((l, i) => <MenuItem key={i + 1} value={i + 1}>{l}</MenuItem>)}</Select></FormControl>
                <TextField size="small" type="number" label="Баллы" value={points} onChange={(e) => setPoints(Math.max(1, parseInt(e.target.value, 10) || 1))} sx={{ width: 90 }} />
                <FormControl size="small" sx={{ minWidth: 120 }}><InputLabel>Область</InputLabel>
                  <Select value={scope} label="Область" onChange={(e) => setScope(e.target.value as ContentScope)}>{Object.entries(SCOPE_LABELS).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}</Select></FormControl>
              </Box>
              <Box><Typography variant="caption" sx={{ fontWeight: 600, display: 'block', mb: 0.5, color: 'text.secondary' }}>Теги</Typography>
                <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mb: 0.5 }}>{tags.map((t) => <Chip key={t} size="small" label={t} onDelete={() => setTags(tags.filter((x) => x !== t))} sx={{ borderRadius: 1, height: 24 }} />)}</Box>
                <Box sx={{ display: 'flex', gap: 0.5 }}><TextField size="small" placeholder="Добавить тег" value={tagInput} onChange={(e) => setTagInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddTag(); } }} sx={{ width: 180 }} /><Button size="small" variant="outlined" onClick={handleAddTag} sx={{ textTransform: 'none', minWidth: 32 }}>+</Button></Box>
              </Box>
              <TextField fullWidth multiline minRows={4} label="Текст вопроса *" value={questionText} error={!!validationErrors.questionText} helperText={validationErrors.questionText} onChange={(e) => setQuestionText(e.target.value)} />
              <TextField fullWidth size="small" label="Подсказка (необязательно)" value={hint} onChange={(e) => setHint(e.target.value)} />
              <TextField fullWidth multiline minRows={2} label="Пояснение (увидит ученик после ответа)" value={explanation} onChange={(e) => setExplanation(e.target.value)} />
            </Box>
          </Paper>

          <Paper variant="outlined" sx={{ p: 3, borderRadius: 2 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700, fontSize: '0.85rem', mb: 2 }}>Ответы</Typography>
            {(questionType === QuestionType.SINGLE_CHOICE || questionType === QuestionType.MULTIPLE_CHOICE || questionType === QuestionType.TRUE_FALSE) ? (
              <><Typography variant="caption" sx={{ fontWeight: 600, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.04em', mb: 1, display: 'block' }}>
                {questionType === QuestionType.SINGLE_CHOICE ? 'Один правильный ответ' : questionType === QuestionType.MULTIPLE_CHOICE ? 'Один или несколько правильных ответов' : 'Верно / Неверно'}</Typography>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                  {options.map((opt, i) => (
                    <Box key={opt.id} sx={{ display: 'flex', alignItems: 'center', gap: 0.75, p: 0.75, borderRadius: 1.5, border: '1px solid', borderColor: opt.correct ? 'success.main' : 'divider', bgcolor: opt.correct ? 'rgba(76, 175, 80, 0.06)' : 'transparent' }}>
                      <Typography variant="body2" sx={{ width: 22, fontWeight: 600, color: 'text.secondary', textAlign: 'center', flexShrink: 0 }}>{String.fromCharCode(65 + i)}.</Typography>
                      <TextField size="small" fullWidth value={opt.text} onChange={(e) => handleOptionChange(opt.id, e.target.value)} disabled={questionType === QuestionType.TRUE_FALSE} placeholder={`Вариант ${i + 1}`} />
                      <Chip size="small" label={opt.correct ? '✓ Правильный' : '—'} variant={opt.correct ? 'filled' : 'outlined'} color={opt.correct ? 'success' : 'default'} onClick={() => handleCorrectChange(opt.id)} sx={{ borderRadius: 1, minWidth: 85, cursor: 'pointer', fontWeight: 600, flexShrink: 0 }} />
                      {options.length > 2 && questionType !== QuestionType.TRUE_FALSE && <Button size="small" color="error" variant="text" onClick={() => removeOption(opt.id)} sx={{ minWidth: 24, p: 0, flexShrink: 0 }}>✕</Button>}
                    </Box>
                  ))}
                </Box>
                {validationErrors.options && <Typography variant="caption" color="error" sx={{ display: 'block', mt: 1 }}>{validationErrors.options}</Typography>}
                {questionType !== QuestionType.TRUE_FALSE && <Button size="small" variant="text" onClick={addOption} sx={{ textTransform: 'none', alignSelf: 'flex-start', mt: 1 }}>+ Добавить вариант</Button>}
              </>
            ) : (
              <Box sx={{ py: 2.5, textAlign: 'center' }}><Typography variant="body2" color="text.disabled">Для этого типа вопроса варианты ответов не требуются. Ученик введёт ответ самостоятельно.</Typography></Box>
            )}
          </Paper>

          <Paper variant="outlined" sx={{ p: 3, borderRadius: 2 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700, fontSize: '0.85rem', mb: 2 }}>Предпросмотр</Typography>
            <Paper variant="outlined" sx={{ p: 3, borderRadius: 2, maxWidth: 600, mx: 'auto', bgcolor: 'background.default' }}>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>{DIFFICULTY_LABELS[difficulty - 1]} · {points} балл(а) · {SCOPE_LABELS[scope]}</Typography>
              <Typography variant="h6" sx={{ fontWeight: 600, mb: 1 }}>{title || 'Название вопроса'}</Typography>
              <Typography variant="body1" sx={{ mb: 2, whiteSpace: 'pre-wrap', lineHeight: 1.6, color: 'text.secondary' }}>{questionText || 'Текст вопроса...'}</Typography>
              {(questionType === QuestionType.SINGLE_CHOICE || questionType === QuestionType.MULTIPLE_CHOICE) && options.filter((o) => o.text).map((opt, i) => (
                <Box key={opt.id} sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 0.4 }}><Typography variant="body2" sx={{ width: 20, fontWeight: 600, color: opt.correct ? 'success.main' : 'text.disabled' }}>{String.fromCharCode(65 + i)}.</Typography><Typography variant="body2" sx={{ color: opt.correct ? 'success.main' : 'text.primary' }}>{opt.text}</Typography></Box>
              ))}
              {questionType === QuestionType.TRUE_FALSE && <><Box sx={{ py: 0.4 }}><Typography variant="body2">○ Верно</Typography></Box><Box sx={{ py: 0.4 }}><Typography variant="body2">○ Неверно</Typography></Box></>}
              {explanation && <Box sx={{ mt: 2, p: 2, borderRadius: 1.5, bgcolor: 'action.hover' }}><Typography variant="caption" sx={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'text.secondary' }}>Пояснение</Typography><Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>{explanation}</Typography></Box>}
            </Paper>
          </Paper>

          {/* Bottom actions bar */}
          <Box sx={{ position: 'sticky', bottom: 0, p: 2, borderRadius: 2, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1, zIndex: 10 }}>
            <Button startIcon={<ArrowBackIcon />} onClick={() => navigate(savedQs ? `${ROUTES.assessmentQuestions}?${savedQs}` : ROUTES.assessmentQuestions)} sx={{ textTransform: 'none', color: 'text.secondary', fontWeight: 500 }}>Отмена</Button>
            <Box sx={{ display: 'flex', gap: 1 }}>
              <Button variant="outlined" onClick={handleSave} sx={{ textTransform: 'none', borderRadius: 1.5, px: 2.5 }}>Сохранить черновик</Button>
              <Button variant="contained" onClick={handleSave} sx={{ textTransform: 'none', borderRadius: 1.5, px: 2.5, bgcolor: '#2e7d32', '&:hover': { bgcolor: '#1b5e20' } }}>Опубликовать</Button>
            </Box>
          </Box>
        </Box>
      )}
    </Box>
  );
};

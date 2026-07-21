import React, { useMemo } from 'react';
import { Autocomplete, Box, FormControl, InputLabel, MenuItem, Select, TextField } from '@mui/material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { useCurriculumGradeSubjects } from '../hooks/useCurriculumGradeSubjects';
import { QuestionStatus, QuestionType } from '../types/question';
import type { Question, QuestionFilters as Filters } from '../types/question';

interface QuestionFiltersProps {
  filters: Filters;
  onChange: (filters: Filters) => void;
  questions?: Question[];
  gradeId?: number | null;
}

export const QuestionFilters: React.FC<QuestionFiltersProps> = ({ filters, onChange, questions = [], gradeId }) => {
  const { t } = useTranslation();
  const { data: subjects = [] } = useCurriculumGradeSubjects(gradeId ?? null);
  const subjectOptions = subjects.map((s) => ({ value: s.subjectId, label: s.subjectName }));

  const selectedSubject = subjectOptions.find((s) => s.value === filters.subjectId);

  const topicOptions: Array<{ id: number; label: string }> = useMemo(() => {
    const ids = new Set<number>();
    questions.forEach((q) => {
      const v = q.currentVersion;
      if (v && filters.subjectId != null && v.subjectId === filters.subjectId && v.topicId != null) {
        ids.add(v.topicId);
      }
    });
    return [...ids].sort((a, b) => a - b).map((id) => ({ id, label: `Topic #${id}` }));
  }, [questions, filters.subjectId]);

  const chapterOptions: Array<{ id: number; label: string }> = useMemo(() => {
    const ids = new Set<number>();
    questions.forEach((q) => {
      const v = q.currentVersion;
      if (v && filters.topicId != null && v.topicId === filters.topicId && v.chapterId != null) {
        ids.add(v.chapterId);
      }
    });
    return [...ids].sort((a, b) => a - b).map((id) => ({ id, label: `Chapter #${id}` }));
  }, [questions, filters.topicId]);

  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch, page: 1 });

  return (
    <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
      <TextField
        size="small" placeholder={t('questions.searchPlaceholder')}
        value={filters.search ?? ''}
        onChange={(e) => set({ search: e.target.value || undefined })}
        sx={{ minWidth: 180 }}
      />

      {/* Subject */}
      <Autocomplete
        options={subjectOptions}
        getOptionLabel={(o) => o.label}
        value={selectedSubject ?? null}
        onChange={(_, v) => set({ subjectId: v?.value, topicId: undefined, chapterId: undefined })}
        disabled={!gradeId}
        renderInput={(params) => (
          <TextField {...params} size="small" label={!gradeId ? 'Сначала выберите класс' : t('questions.fieldSubject')} />
        )}
        sx={{ minWidth: 160 }}
      />

      {/* Topic */}
      <Autocomplete
        options={topicOptions}
        getOptionLabel={(o) => o.label}
        value={topicOptions.find((o) => o.id === filters.topicId) ?? null}
        onChange={(_, v) => set({ topicId: v?.id, chapterId: undefined })}
        disabled={!filters.subjectId}
        renderInput={(params) => <TextField {...params} size="small" label={t('questions.fieldTopic')} />}
        sx={{ minWidth: 140 }}
      />

      {/* Chapter */}
      <Autocomplete
        options={chapterOptions}
        getOptionLabel={(o) => o.label}
        value={chapterOptions.find((o) => o.id === filters.chapterId) ?? null}
        onChange={(_, v) => set({ chapterId: v?.id })}
        disabled={!filters.topicId}
        renderInput={(params) => <TextField {...params} size="small" label={t('questions.fieldChapter')} />}
        sx={{ minWidth: 140 }}
      />

      <FormControl size="small" sx={{ minWidth: 110 }}>
        <InputLabel>{t('questions.colStatus')}</InputLabel>
        <Select
          value={filters.status ?? ''}
          label={t('questions.colStatus')}
          onChange={(e) => set({ status: (e.target.value as QuestionStatus) || undefined })}
        >
          <MenuItem value="">{t('common.all')}</MenuItem>
          {Object.values(QuestionStatus).map((s) => (
            <MenuItem key={s} value={s}>{t(`questions.status${s}` as 'questions.statusDraft')}</MenuItem>
          ))}
        </Select>
      </FormControl>

      <FormControl size="small" sx={{ minWidth: 100 }}>
        <InputLabel>{t('questions.colType')}</InputLabel>
        <Select
          value={filters.type ?? ''}
          label={t('questions.colType')}
          onChange={(e) => set({ type: (e.target.value as QuestionType) || undefined })}
        >
          <MenuItem value="">{t('common.all')}</MenuItem>
          {Object.values(QuestionType).map((t) => (
            <MenuItem key={t} value={t}>{t}</MenuItem>
          ))}
        </Select>
      </FormControl>
    </Box>
  );
};

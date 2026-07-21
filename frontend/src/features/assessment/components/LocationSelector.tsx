import React, { useMemo } from 'react';
import { Autocomplete, Box, TextField, Typography } from '@mui/material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { useCurriculumGradeSubjects } from '../hooks/useCurriculumGradeSubjects';
import type { Question } from '../types/question';

export interface LocationValue {
  subjectId: number | null;
  topicId: number | null;
  chapterId: number | null;
}

interface LocationSelectorProps {
  value: LocationValue;
  onChange: (value: LocationValue) => void;
  questions?: Question[];
  errors?: { subject?: string; topic?: string; chapter?: string };
  gradeId?: number | null;
}

export const LocationSelector: React.FC<LocationSelectorProps> = ({ value, onChange, questions = [], errors, gradeId }) => {
  const { t } = useTranslation();
  const { data: subjects = [] } = useCurriculumGradeSubjects(gradeId ?? null);
  const subjectOptions = subjects.map((s) => ({ value: s.subjectId, label: s.subjectName }));

  const selectedSubject = subjectOptions.find((s) => s.value === value.subjectId);

  const topicOptions: Array<{ id: number; label: string }> = useMemo(() => {
    const ids = new Set<number>();
    questions.forEach((q) => {
      const tv = q.currentVersion;
      if (tv && value.subjectId != null && tv.subjectId === value.subjectId && tv.topicId != null) {
        ids.add(tv.topicId);
      }
    });
    return [...ids].sort((a, b) => a - b).map((id) => ({ id, label: `Topic #${id}` }));
  }, [questions, value.subjectId]);

  const chapterOptions: Array<{ id: number; label: string }> = useMemo(() => {
    const ids = new Set<number>();
    questions.forEach((q) => {
      const tv = q.currentVersion;
      if (tv && value.topicId != null && tv.topicId === value.topicId && tv.chapterId != null) {
        ids.add(tv.chapterId);
      }
    });
    return [...ids].sort((a, b) => a - b).map((id) => ({ id, label: `Chapter #${id}` }));
  }, [questions, value.topicId]);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, p: 2, borderRadius: 2, border: '1px solid', borderColor: 'divider', bgcolor: 'action.hover' }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'text.secondary', mb: 0.5 }}>
        {t('questions.location')}
      </Typography>

      {/* Subject */}
      <Autocomplete
        options={subjectOptions}
        getOptionLabel={(o) => o.label}
        value={selectedSubject ?? null}
        onChange={(_, v) => onChange({ subjectId: v?.value ?? null, topicId: null, chapterId: null })}
        disabled={!gradeId}
        renderInput={(params) => (
          <TextField {...params} size="small" label={!gradeId ? 'Сначала выберите класс' : t('questions.fieldSubject')} error={!!errors?.subject} helperText={errors?.subject} />
        )}
      />

      <Box sx={{ display: 'flex', gap: 0.5, alignItems: 'center' }}>
        <Box sx={{ flex: 1 }}>
          <Autocomplete
            options={topicOptions}
            getOptionLabel={(o) => o.label}
            value={topicOptions.find((o) => o.id === value.topicId) ?? null}
            onChange={(_, v) => onChange({ ...value, topicId: v?.id ?? null, chapterId: null })}
            disabled={!value.subjectId}
            renderInput={(params) => (
              <TextField {...params} size="small" label={t('questions.fieldTopic')} error={!!errors?.topic} helperText={errors?.topic} />
            )}
          />
        </Box>
        <Typography variant="body2" color="text.disabled" sx={{ px: 0.5 }}>→</Typography>
        <Box sx={{ flex: 1 }}>
          <Autocomplete
            options={chapterOptions}
            getOptionLabel={(o) => o.label}
            value={chapterOptions.find((o) => o.id === value.chapterId) ?? null}
            onChange={(_, v) => onChange({ ...value, chapterId: v?.id ?? null })}
            disabled={!value.topicId}
            renderInput={(params) => (
              <TextField {...params} size="small" label={t('questions.fieldChapter')} error={!!errors?.chapter} helperText={errors?.chapter} />
            )}
          />
        </Box>
      </Box>
    </Box>
  );
};

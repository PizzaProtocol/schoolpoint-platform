import React from 'react';
import { Box, FormControl, InputLabel, MenuItem, Select, Stack, TextField, Typography } from '@mui/material';
import { useEditorStore } from '../stores/editorStore';
import { shallow } from 'zustand/shallow';
import { QuestionType, ContentScope, type DifficultyLevel } from '../../core/enums';

const QUESTION_TYPES = [
  { value: QuestionType.SINGLE_CHOICE, label: 'Single Choice' },
  { value: QuestionType.MULTIPLE_CHOICE, label: 'Multiple Choice' },
  { value: QuestionType.TRUE_FALSE, label: 'True/False' },
  { value: QuestionType.SHORT_TEXT, label: 'Short Text' },
  { value: QuestionType.NUMBER, label: 'Number' },
];

const SCOPE_OPTIONS = [
  { value: ContentScope.PRIVATE, label: 'Private' },
  { value: ContentScope.SCHOOL, label: 'School' },
  { value: ContentScope.SYSTEM, label: 'System' },
];

interface GeneralTabProps {
  errors?: Record<string, string>;
}

export const GeneralTab: React.FC<GeneralTabProps> = ({ errors }) => {
  const { title, questionText, explanation, questionType, difficultyLevel, points, contentScope, activityId, updateField } = useEditorStore(
    (s) => ({
      title: s.title,
      questionText: s.questionText,
      explanation: s.explanation,
      questionType: s.questionType,
      difficultyLevel: s.difficultyLevel,
      points: s.points,
      contentScope: s.contentScope,
      activityId: s.activityId,
      updateField: s.updateField,
    }),
    shallow,
  );

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, p: 1 }}>
      {/* Title */}
      <TextField
        fullWidth
        label="Question title *"
        value={title}
        onChange={(e) => updateField('title', e.target.value)}
        error={!!errors?.title}
        helperText={errors?.title}
        size="small"
      />

      {/* Row: Type, Difficulty, Points */}
      <Stack direction="row" spacing={2}>
        <FormControl size="small" sx={{ minWidth: 160 }}>
          <InputLabel>Question type *</InputLabel>
          <Select value={questionType} label="Question type *" onChange={(e) => updateField('questionType', e.target.value as QuestionType)}>
            {QUESTION_TYPES.map((t) => <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>)}
          </Select>
        </FormControl>

        <FormControl size="small" sx={{ minWidth: 120 }}>
          <InputLabel>Difficulty *</InputLabel>
          <Select value={difficultyLevel} label="Difficulty *" onChange={(e) => updateField('difficultyLevel', Number(e.target.value) as DifficultyLevel)}>
            {[1, 2, 3, 4, 5].map((d) => <MenuItem key={d} value={d}>{d} — {['Very Easy', 'Easy', 'Medium', 'Hard', 'Very Hard'][d - 1]}</MenuItem>)}
          </Select>
        </FormControl>

        <TextField
          size="small" type="number" label="Points *" sx={{ width: 100 }}
          value={points} onChange={(e) => updateField('points', Math.max(1, parseInt(e.target.value, 10) || 1))}
          error={!!errors?.points} helperText={errors?.points}
        />
      </Stack>

      {/* Activity */}
      <TextField
        size="small"
        label="Activity *"
        value={activityId ?? ''}
        onChange={(e) => updateField('activityId', parseInt(e.target.value, 10) || null)}
        error={!!errors?.activityId}
        helperText={errors?.activityId}
        placeholder="Select activity..."
        InputProps={{ endAdornment: <Typography variant="caption" color="text.disabled" sx={{ cursor: 'pointer' }}>Change</Typography> }}
      />

      {/* Scope */}
      <FormControl size="small" sx={{ minWidth: 140 }}>
        <InputLabel>Scope</InputLabel>
        <Select value={contentScope} label="Scope" onChange={(e) => updateField('contentScope', e.target.value as ContentScope)}>
          {SCOPE_OPTIONS.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
        </Select>
      </FormControl>

      {/* Question text */}
      <TextField
        fullWidth size="small" multiline minRows={3}
        label="Question text *"
        value={questionText}
        onChange={(e) => updateField('questionText', e.target.value)}
        error={!!errors?.questionText}
        helperText={errors?.questionText}
      />

      {/* Explanation */}
      <TextField
        fullWidth size="small" multiline minRows={2}
        label="Explanation (optional)"
        value={explanation}
        onChange={(e) => updateField('explanation', e.target.value)}
      />
    </Box>
  );
};

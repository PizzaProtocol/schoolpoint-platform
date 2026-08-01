import React from 'react';
import { Box, Paper, Radio, RadioGroup, FormControlLabel, Typography } from '@mui/material';
import { useEditorStore } from '../stores/editorStore';
import { QuestionType } from '../../core/enums';
import { shallow } from 'zustand/shallow';
import type { QuestionOption } from '../../shared/model';

interface PreviewTabProps {
  options: QuestionOption[];
}

export const PreviewTab: React.FC<PreviewTabProps> = ({ options }) => {
  const { title, questionText, questionType, difficultyLevel, points, explanation } = useEditorStore(
    (s) => ({
      title: s.title,
      questionText: s.questionText,
      questionType: s.questionType,
      difficultyLevel: s.difficultyLevel,
      points: s.points,
      explanation: s.explanation,
    }),
    shallow,
  );

  return (
    <Paper variant="outlined" sx={{ p: 3, borderRadius: 2, maxWidth: 640, mx: 'auto' }}>
      {/* Student header */}
      <Box sx={{ mb: 2, pb: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
        <Typography variant="caption" color="text.secondary">
          {difficultyLevel === 1 ? 'Easy' : difficultyLevel === 5 ? 'Hard' : 'Medium'} · {points} points
        </Typography>
      </Box>

      {/* Question title */}
      <Typography variant="h6" sx={{ fontWeight: 600, mb: 1 }}>{title || 'Question title'}</Typography>

      {/* Question text */}
      <Typography variant="body1" sx={{ mb: 3, whiteSpace: 'pre-wrap', lineHeight: 1.6, color: 'text.primary' }}>
        {questionText || 'Question text will appear here...'}
      </Typography>

      {/* Options */}
      {(questionType === QuestionType.SINGLE_CHOICE || questionType === QuestionType.MULTIPLE_CHOICE) && (
        <RadioGroup>
          {options.map((opt, i) => (
            <FormControlLabel
              key={opt.id ?? i}
              value={String(i)}
              control={<Radio />}
              label={
                <Typography variant="body2" sx={{
                  textDecoration: opt.correct ? 'line-through' : 'none',
                  color: opt.correct ? 'text.disabled' : 'text.primary',
                }}>
                  {opt.text || `Option ${i + 1}`}
                </Typography>
              }
              disabled
              sx={{ mb: 0.5 }}
            />
          ))}
        </RadioGroup>
      )}

      {questionType === QuestionType.TRUE_FALSE && (
        <RadioGroup>
          <FormControlLabel value="true" control={<Radio />} label="True" disabled sx={{ mb: 0.5 }} />
          <FormControlLabel value="false" control={<Radio />} label="False" disabled />
        </RadioGroup>
      )}

      {/* Explanation (shown after answering) */}
      {explanation && (
        <Box sx={{ mt: 3, p: 2, borderRadius: 1.5, bgcolor: 'action.hover' }}>
          <Typography variant="caption" sx={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'text.secondary' }}>
            Explanation
          </Typography>
          <Typography variant="body2" sx={{ mt: 0.5, color: 'text.secondary' }}>{explanation}</Typography>
        </Box>
      )}
    </Paper>
  );
};

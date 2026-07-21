import React from 'react';
import { Box, IconButton, Radio, TextField, Typography } from '@mui/material';
import { Delete as DeleteIcon } from '@mui/icons-material';
import { QuestionType } from '../../../core/enums';
import type { QuestionRenderer } from './registry';

const component: React.FC<import('./registry').RendererProps> = ({ options, onChange, readonly }) => (
  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
    {options.map((opt, i) => (
      <Box key={opt.id ?? i} sx={{ display: 'flex', alignItems: 'center', gap: 1, p: 1, borderRadius: 1.5, border: '1px solid', borderColor: 'divider', bgcolor: opt.correct ? 'rgba(76, 175, 80, 0.08)' : 'background.paper' }}>
        <Radio checked={opt.correct} onChange={() => onChange(options.map((o, j) => ({ ...o, correct: j === i })))} disabled={readonly} size="small" />
        <TextField fullWidth size="small" value={opt.text} onChange={(e) => onChange(options.map((o, j) => j === i ? { ...o, text: e.target.value } : o))} disabled={readonly} />
        {!readonly && (
          <IconButton size="small" color="error" onClick={() => onChange(options.filter((_, j) => j !== i).map((o, j) => ({ ...o, orderNumber: j + 1 })))}>
            <DeleteIcon fontSize="small" />
          </IconButton>
        )}
      </Box>
    ))}
    {!readonly && options.length < 10 && (
      <Box sx={{ display: 'flex', gap: 1 }}>
        <TextField size="small" placeholder="New option..." onKeyDown={(e) => {
          if (e.key === 'Enter') {
            const value = (e.target as HTMLInputElement).value.trim();
            if (value) {
              onChange([...options, { id: crypto.randomUUID(), text: value, correct: false, orderNumber: options.length + 1 }]);
              (e.target as HTMLInputElement).value = '';
            }
          }
        }} />
        <Typography variant="caption" color="text.disabled" sx={{ alignSelf: 'center' }}>Enter to add</Typography>
      </Box>
    )}
  </Box>
);

export const SingleChoiceRenderer: QuestionRenderer = {
  type: QuestionType.SINGLE_CHOICE,
  label: 'Single Choice',
  icon: null,
  component,
  validate: (options) => {
    if (options.length < 2) return 'At least 2 options required.';
    if (options.some((o) => !o.text.trim())) return 'All options must have text.';
    if (options.filter((o) => o.correct).length !== 1) return 'Exactly one correct answer required.';
    return null;
  },
  defaultOptions: () => Array.from({ length: 4 }, (_, i) => ({ text: '', correct: false, orderNumber: i + 1 })),
  supportsMedia: false,
};

import React from 'react';
import { Chip } from '@mui/material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import type { DifficultyLevel } from '../types/question';

const DIFFICULTY_COLORS: Record<DifficultyLevel, 'success' | 'warning' | 'error'> = {
  1: 'success',
  2: 'success',
  3: 'warning',
  4: 'error',
  5: 'error',
};

const DIFFICULTY_LABELS: Record<DifficultyLevel, string> = {
  1: 'questions.difficulty1',
  2: 'questions.difficulty2',
  3: 'questions.difficulty3',
  4: 'questions.difficulty4',
  5: 'questions.difficulty5',
};

interface QuestionDifficultyChipProps {
  level: DifficultyLevel;
}

export const QuestionDifficultyChip: React.FC<QuestionDifficultyChipProps> = ({ level }) => {
  const { t } = useTranslation();
  const color = DIFFICULTY_COLORS[level] ?? 'default';
  const labelKey = DIFFICULTY_LABELS[level] ?? 'questions.difficulty3';
  return (
    <Chip size="small" label={t(labelKey as 'questions.difficulty1')} color={color} variant="outlined" sx={{ borderRadius: 1, height: 22, fontSize: '0.7rem', fontWeight: 600 }} />
  );
};

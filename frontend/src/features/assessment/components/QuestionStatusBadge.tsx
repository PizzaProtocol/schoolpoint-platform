import React from 'react';
import { Chip } from '@mui/material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { QuestionStatus } from '../types/question';

const STATUS_CONFIG: Record<QuestionStatus, { labelKey: string; color: 'default' | 'success' | 'warning' | 'error'; variant: 'filled' | 'outlined' }> = {
  [QuestionStatus.DRAFT]: { labelKey: 'questions.statusDraft', color: 'default', variant: 'outlined' },
  [QuestionStatus.IN_REVIEW]: { labelKey: 'questions.statusInReview', color: 'warning', variant: 'filled' },
  [QuestionStatus.PUBLISHED]: { labelKey: 'questions.statusPublished', color: 'success', variant: 'filled' },
  [QuestionStatus.ARCHIVED]: { labelKey: 'questions.statusArchived', color: 'error', variant: 'outlined' },
};

interface QuestionStatusBadgeProps {
  status: QuestionStatus;
}

export const QuestionStatusBadge: React.FC<QuestionStatusBadgeProps> = ({ status }) => {
  const { t } = useTranslation();
  const cfg = STATUS_CONFIG[status] ?? STATUS_CONFIG[QuestionStatus.DRAFT];

  return (
    <Chip
      size="small"
      label={t(cfg.labelKey as 'questions.statusDraft')}
      color={cfg.color}
      variant={cfg.variant}
      sx={{ borderRadius: 1, height: 22, fontSize: '0.7rem', fontWeight: 600 }}
    />
  );
};

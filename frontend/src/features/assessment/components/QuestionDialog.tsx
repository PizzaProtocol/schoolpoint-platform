import React from 'react';
import { Dialog, DialogContent, DialogTitle } from '@mui/material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { QuestionForm } from './QuestionForm';
import type { QuestionVersion, CreateOptionRequest, QuestionType, DifficultyLevel } from '../types/question';

interface QuestionDialogProps {
  open: boolean;
  isPending: boolean;
  onClose: () => void;
  initialData?: QuestionVersion;
  onSubmit: (data: {
    title: string; questionText: string; explanation?: string;
    questionType: QuestionType; difficultyLevel: DifficultyLevel;
    subjectId: number; topicId: number; chapterId: number;
    points: number; xpReward?: number; tagIds?: string[];
    options: CreateOptionRequest[];
  }) => void;
}

export const QuestionDialog: React.FC<QuestionDialogProps> = ({ open, isPending, onClose, onSubmit, initialData }) => {
  const { t } = useTranslation();

  return (
    <Dialog open={open} onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>{initialData ? t('questions.editTitle') : t('questions.createTitle')}</DialogTitle>
      <DialogContent>
        <QuestionForm
          initialData={initialData}
          isPending={isPending}
          onSubmit={onSubmit}
          onCancel={onClose}
          submitLabel={initialData ? t('common.save') : t('questions.createButton')}
        />
      </DialogContent>
    </Dialog>
  );
};

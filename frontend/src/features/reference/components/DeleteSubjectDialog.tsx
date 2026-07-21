import React from 'react';
import {
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
} from '@mui/material';
import { useTranslation, type TranslationKeys } from '../../../shared/i18n/useTranslation';
import type { Subject } from '../types/subject';

interface DeleteSubjectDialogProps {
  open: boolean;
  subject: Subject | null;
  onClose: () => void;
  onConfirm: () => void;
  isDeleting?: boolean;
}

export const DeleteSubjectDialog: React.FC<DeleteSubjectDialogProps> = ({
  open,
  subject,
  onClose,
  onConfirm,
  isDeleting,
}) => {
  const { t } = useTranslation();

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>{t('reference.deleteSubject')}</DialogTitle>
      <DialogContent>
        <Typography variant="body2">
          {t('reference.deleteSubjectConfirm')
            ?.replace('{name}', subject?.name ?? '')}
        </Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={isDeleting}>
          {t('common.cancel')}
        </Button>
        <Button onClick={onConfirm} variant="contained" color="error" disabled={isDeleting}>
          {isDeleting ? <CircularProgress size={20} /> : t('common.delete' as TranslationKeys)}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

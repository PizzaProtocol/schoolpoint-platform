import React from 'react';
import { Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material';
import { useTranslation, type TranslationKeys } from '../../../../shared/i18n/useTranslation';

interface DeleteProgramDialogProps {
  open: boolean;
  programName: string;
  isPending: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export const DeleteProgramDialog: React.FC<DeleteProgramDialogProps> = ({
  open, programName, isPending, onClose, onConfirm,
}) => {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>{t('programs.deleteTitle')}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary">
          {t('programs.deleteConfirm', { name: programName })}
        </Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={isPending}>{t('common.cancel')}</Button>
        <Button variant="contained" color="error" onClick={onConfirm} disabled={isPending}>
          {isPending ? <CircularProgress size={20} color="inherit" /> : t('common.delete' as TranslationKeys)}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

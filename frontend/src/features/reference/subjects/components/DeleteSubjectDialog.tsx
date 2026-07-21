import React from 'react';
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
  CircularProgress,
  Alert,
} from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';

interface DeleteSubjectDialogProps {
  open: boolean;
  subjectName: string;
  isPending: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onConfirm: () => void;
}

export const DeleteSubjectDialog: React.FC<DeleteSubjectDialogProps> = ({
  open, subjectName, isPending, errorMessage, onClose, onConfirm,
}) => {
  const { t } = useTranslation();

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>
        {t('subjects.deleteTitle')}
      </DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary">
          {t('subjects.deleteConfirm', { name: subjectName })}
        </Typography>

        {errorMessage && (
          <Alert severity="error" sx={{ mt: 2, borderRadius: 1 }}>
            {errorMessage}
          </Alert>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={isPending}>
          {t('common.cancel')}
        </Button>
        <Button
          variant="contained"
          color="error"
          onClick={onConfirm}
          disabled={isPending}
        >
          {isPending ? <CircularProgress size={20} color="inherit" /> : t('subjects.deleteButton')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

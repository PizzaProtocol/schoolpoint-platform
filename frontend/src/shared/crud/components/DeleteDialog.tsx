import React from 'react';
import {
  Alert, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Typography,
} from '@mui/material';
import { useTranslation } from '../../../shared/i18n/useTranslation';

interface DeleteDialogProps {
  open: boolean;
  isPending: boolean;
  errorMessage: string | null;
  title: string;
  confirmMessage: string;
  deleteButtonLabel: string;
  onClose: () => void;
  onConfirm: () => void;
}

export const DeleteDialog: React.FC<DeleteDialogProps> = ({
  open, isPending, errorMessage,
  title, confirmMessage, deleteButtonLabel,
  onClose, onConfirm,
}) => {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>{title}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary">
          {confirmMessage}
        </Typography>
        {errorMessage && (
          <Alert severity="error" sx={{ mt: 2, borderRadius: 1 }}>{errorMessage}</Alert>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={isPending}>{t('common.cancel')}</Button>
        <Button variant="contained" color="error" onClick={onConfirm} disabled={isPending}>
          {isPending ? <CircularProgress size={20} color="inherit" /> : deleteButtonLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

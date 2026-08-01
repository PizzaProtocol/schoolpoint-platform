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

interface DeleteGradeLevelDialogProps {
  open: boolean;
  itemName: string;
  isPending: boolean;
  errorMessage: string | null;
  programCount?: number;
  onClose: () => void;
  onConfirm: () => void;
}

export const DeleteGradeLevelDialog: React.FC<DeleteGradeLevelDialogProps> = ({
  open, itemName, isPending, errorMessage, programCount, onClose, onConfirm,
}) => {
  const { t } = useTranslation();

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>
        {t('gradeLevels.dialogs.deleteTitle')}
      </DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary">
          {t('gradeLevels.dialogs.confirmDelete', { name: itemName })}
        </Typography>

        {errorMessage && (
          <Alert severity="error" sx={{ mt: 2, borderRadius: 1 }}>
            {errorMessage}
            {programCount !== undefined && programCount > 0 && (
              <Typography variant="body2" sx={{ mt: 0.5 }}>
                {t('gradeLevels.dialogs.deleteInUse', { count: programCount })}
              </Typography>
            )}
          </Alert>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={isPending}>
          {t('gradeLevels.buttons.cancel')}
        </Button>
        <Button
          variant="contained"
          color="error"
          onClick={onConfirm}
          disabled={isPending}
        >
          {isPending ? <CircularProgress size={20} color="inherit" /> : t('gradeLevels.buttons.delete')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

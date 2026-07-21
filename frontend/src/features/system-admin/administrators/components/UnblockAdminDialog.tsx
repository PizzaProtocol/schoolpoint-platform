import React from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material';
import { useUnlockStaff } from '../hooks/useStaff';
import { useTranslation } from '../../../../shared/i18n/useTranslation';

interface UnblockAdminDialogProps {
  open: boolean;
  adminName: string;
  adminId: number | null;
  onClose: () => void;
  onSuccess?: () => void;
}

export const UnblockAdminDialog: React.FC<UnblockAdminDialogProps> = ({ open, adminName, adminId, onClose, onSuccess }) => {
  const { t } = useTranslation();
  const unlockMutation = useUnlockStaff();

  const handleConfirm = async () => {
    if (adminId === null) return;
    try {
      await unlockMutation.mutateAsync(adminId);
      onSuccess?.();
      onClose();
    } catch {
      // handled by mutation
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>{t('staff.unlockTitle')}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary">
          {t('staff.unlockConfirmDesc', { name: adminName })}
        </Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={unlockMutation.isPending}>{t('common.cancel')}</Button>
        <Button variant="contained" onClick={handleConfirm} disabled={unlockMutation.isPending}>
          {unlockMutation.isPending ? t('staff.unlocking') : t('staff.confirmUnlock')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

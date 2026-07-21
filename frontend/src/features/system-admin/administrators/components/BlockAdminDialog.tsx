import React, { useState } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField, Typography } from '@mui/material';
import { useLockStaff } from '../hooks/useStaff';
import { useTranslation } from '../../../../shared/i18n/useTranslation';

interface BlockAdminDialogProps {
  open: boolean;
  adminName: string;
  adminId: number | null;
  onClose: () => void;
  onSuccess?: () => void;
}

export const BlockAdminDialog: React.FC<BlockAdminDialogProps> = ({ open, adminName, adminId, onClose, onSuccess }) => {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');
  const lockMutation = useLockStaff();

  const handleConfirm = async () => {
    if (adminId === null || !reason.trim()) return;
    try {
      await lockMutation.mutateAsync({ id: adminId, reason: reason.trim() });
      setReason('');
      onSuccess?.();
      onClose();
    } catch {
      // handled by mutation
    }
  };

  const handleClose = () => {
    if (!lockMutation.isPending) {
      setReason('');
      onClose();
    }
  };

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>{t('staff.lockTitle')}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {t('staff.lockConfirmDesc', { name: adminName })}
        </Typography>
        <TextField
          autoFocus
          fullWidth
          size="small"
          multiline
          minRows={2}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={t('staff.lockReasonPlaceholder')}
          error={reason.trim().length === 0}
          helperText={reason.trim().length === 0 ? t('staff.lockReasonRequired') : undefined}
        />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={handleClose} disabled={lockMutation.isPending}>{t('common.cancel')}</Button>
        <Button variant="contained" color="error" onClick={handleConfirm} disabled={lockMutation.isPending || !reason.trim()}>
          {lockMutation.isPending ? t('staff.locking') : t('staff.confirmLock')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

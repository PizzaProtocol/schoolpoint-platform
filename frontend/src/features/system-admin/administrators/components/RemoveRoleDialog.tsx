import React from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material';
import { useRemoveStaffRole } from '../hooks/useStaff';
import { useTranslation } from '../../../../shared/i18n/useTranslation';

interface RemoveRoleDialogProps {
  open: boolean;
  adminName: string;
  adminId: number | null;
  onClose: () => void;
  onSuccess?: () => void;
}

export const RemoveRoleDialog: React.FC<RemoveRoleDialogProps> = ({ open, adminName, adminId, onClose, onSuccess }) => {
  const { t } = useTranslation();
  const removeMutation = useRemoveStaffRole();

  const handleConfirm = async () => {
    if (adminId === null) return;
    try {
      await removeMutation.mutateAsync({ userId: adminId, roleCode: 'ADMINISTRATOR' });
      onSuccess?.();
      onClose();
    } catch {
      // handled by mutation
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>{t('staff.removeTitle')}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary">
          {t('staff.removeConfirmDesc', { name: adminName })}
        </Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={removeMutation.isPending}>{t('common.cancel')}</Button>
        <Button variant="contained" color="error" onClick={handleConfirm} disabled={removeMutation.isPending}>
          {removeMutation.isPending ? t('staff.removing') : t('staff.confirmRemove')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

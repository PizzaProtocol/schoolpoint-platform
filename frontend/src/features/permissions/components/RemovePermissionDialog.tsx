import React from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Button,
} from '@mui/material';
import { useTranslation } from '../../../shared/i18n/useTranslation';

interface RemovePermissionDialogProps {
  open: boolean;
  permissionName: string;
  userName: string;
  actionLoading: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const RemovePermissionDialog: React.FC<RemovePermissionDialogProps> = ({
  open,
  permissionName,
  userName,
  actionLoading,
  onConfirm,
  onCancel,
}) => {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onClose={onCancel}>
      <DialogTitle>{t('permissions.confirmRemoveTitle')}</DialogTitle>
      <DialogContent>
        <DialogContentText>
          {t('permissions.confirmRemoveDesc', { permission: permissionName, user: userName })}
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel}>{t('common.cancel')}</Button>
        <Button onClick={onConfirm} variant="contained" color="error" disabled={actionLoading}>{t('permissions.remove')}</Button>
      </DialogActions>
    </Dialog>
  );
};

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

interface AssignPermissionDialogProps {
  open: boolean;
  permissionName: string;
  userName: string;
  actionLoading: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const AssignPermissionDialog: React.FC<AssignPermissionDialogProps> = ({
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
      <DialogTitle>{t('permissions.confirmAssignTitle')}</DialogTitle>
      <DialogContent>
        <DialogContentText>
          {t('permissions.confirmAssignDesc', { permission: permissionName, user: userName })}
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel}>{t('common.cancel')}</Button>
        <Button onClick={onConfirm} variant="contained" disabled={actionLoading}>{t('permissions.assign')}</Button>
      </DialogActions>
    </Dialog>
  );
};

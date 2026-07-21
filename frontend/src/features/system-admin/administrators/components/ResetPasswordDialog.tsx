import React, { useState, useEffect } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
} from '@mui/material';
import { useResetStaffPassword } from '../hooks/useStaff';
import { useTranslation, type TranslationKeys } from '../../../../shared/i18n/useTranslation';
import { PasswordField } from '../../../../shared/design-system';
import { passwordSchema, createPasswordChecks, PASSWORD_RULES } from '../../../../shared/validation/password';

interface StaffMemberInfo {
  id: number;
  displayName?: string;
  username: string;
  email?: string | null;
  role: string;
}

interface ResetPasswordDialogProps {
  open: boolean;
  staff: StaffMemberInfo | null;
  onClose: () => void;
  onSuccess?: () => void;
  onError?: (message: string) => void;
}

export const ResetPasswordDialog: React.FC<ResetPasswordDialogProps> = ({
  open,
  staff,
  onClose,
  onSuccess,
  onError,
}) => {
  const { t } = useTranslation();
  const resetMutation = useResetStaffPassword();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');

  useEffect(() => {
    if (open) {
      setNewPassword('');
      setConfirmPassword('');
      setPasswordError('');
    }
  }, [open]);

  const validate = (): boolean => {
    if (!newPassword) {
      setPasswordError(t('staff.resetPasswordRequired'));
      return false;
    }
    const result = passwordSchema.safeParse(newPassword);
    if (!result.success) {
      setPasswordError(result.error.errors[0].message);
      return false;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError(t('staff.resetPasswordMismatch'));
      return false;
    }
    setPasswordError('');
    return true;
  };

  const handleConfirm = async () => {
    if (staff === null) return;
    if (!validate()) return;

    const userId = staff.id;

    try {
      await resetMutation.mutateAsync({ userId, newPassword });
      onSuccess?.();
      onClose();
    } catch (err) {
      const msg = extractResetError(err, t);
      onError?.(msg);
      onClose();
    }
  };

  const handleClose = () => {
    if (!resetMutation.isPending) {
      onClose();
    }
  };

  const checks = createPasswordChecks(newPassword);
  const valid = checks.length && checks.digit && checks.uppercase && checks.lowercase && checks.special && newPassword === confirmPassword;

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="xs"
      fullWidth
      TransitionProps={{ timeout: 250 }}
    >
      <DialogTitle sx={{ fontWeight: 600 }}>{t('staff.resetPasswordTitle')}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {t('staff.resetPasswordConfirmDesc')}
        </Typography>

        {staff && (
          <Box sx={{ mb: 2, p: 2, bgcolor: 'action.hover', borderRadius: 1 }}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>{staff.displayName || staff.username}</Typography>
            <Typography variant="caption" color="text.secondary" display="block">{t('staff.tableEmail')}: {staff.email ?? '—'}</Typography>
            <Typography variant="caption" color="text.secondary" display="block">{t('staff.tableRole')}: {staff.role}</Typography>
          </Box>
        )}

        {staff?.email === null || staff?.email === undefined ? (
          <Alert severity="warning" sx={{ borderRadius: 1, mb: 2 }}>
            {t('staff.resetPasswordNoEmail')}
          </Alert>
        ) : null}

        <PasswordField
          autoFocus
          fullWidth
          size="small"
          label={t('staff.resetPasswordNewLabel')}
          value={newPassword}
          onChange={(e) => { setNewPassword(e.target.value); setPasswordError(''); }}
          sx={{ mb: 2 }}
          disabled={resetMutation.isPending}
          error={!!passwordError}
          helperText={passwordError || t('staff.resetPasswordMinLength', { min: PASSWORD_RULES.minLength })}
        />

        <PasswordField
          fullWidth
          size="small"
          label={t('staff.resetPasswordConfirmLabel')}
          value={confirmPassword}
          onChange={(e) => { setConfirmPassword(e.target.value); setPasswordError(''); }}
          error={!!passwordError}
          helperText={passwordError}
          sx={{ mb: 1 }}
          disabled={resetMutation.isPending}
        />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={handleClose} disabled={resetMutation.isPending}>{t('common.cancel')}</Button>
        <Button
          variant="contained"
          color="error"
          onClick={handleConfirm}
          disabled={resetMutation.isPending || !valid}
        >
          {resetMutation.isPending ? t('staff.resettingPassword') : t('staff.confirmResetPassword')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

function extractResetError(err: unknown, t: (key: TranslationKeys) => string): string {
  if (err && typeof err === 'object' && 'response' in err) {
    const axiosErr = err as { response?: { status?: number; data?: { message?: string } } };
    const status = axiosErr.response?.status;
    const msg = axiosErr.response?.data?.message;

    if (status === 400 && msg?.includes?.('Cannot reset own password')) {
      return t('staff.resetErrorSelf');
    }
    if (status === 404) {
      return t('staff.resetErrorNotFound');
    }
    if (status === 403) {
      return t('staff.resetErrorForbidden');
    }
  }
  return t('staff.resetErrorGeneric');
}

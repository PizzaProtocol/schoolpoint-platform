import React, { useState } from 'react';
import {
  Box, Button, Dialog, DialogActions, DialogContent, DialogContentText,
  DialogTitle, Radio, RadioGroup, FormControlLabel, FormControl,
  TextField, Typography, IconButton, Paper,
} from '@mui/material';
import { ContentCopy as CopyIcon } from '@mui/icons-material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { usersApi } from '../api/users-api';
import { passwordSchema } from '../../../shared/validation/password';
import type { PasswordResetResponse } from '../types/users.types';

type Mode = 'auto' | 'manual';

interface ResetPasswordDialogProps {
  open: boolean;
  userId: number;
  username: string;
  userEmail?: string;
  onClose: () => void;
}

export const ResetPasswordDialog: React.FC<ResetPasswordDialogProps> = ({
  open, userId, userEmail, onClose,
}) => {
  const { t } = useTranslation();
  const [mode, setMode] = useState<Mode>('auto');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PasswordResetResponse | null>(null);
  const [error, setError] = useState('');

  const handleClose = () => {
    setMode('auto');
    setNewPassword('');
    setConfirmPassword('');
    setPasswordError('');
    setResult(null);
    setError('');
    onClose();
  };

  const validate = (): boolean => {
    if (mode === 'manual') {
      const result = passwordSchema.safeParse(newPassword);
      if (!result.success) {
        setPasswordError(result.error.errors[0].message);
        return false;
      }
      if (newPassword !== confirmPassword) {
        setPasswordError(t('users.actions.resetPasswordMismatch'));
        return false;
      }
    }
    setPasswordError('');
    return true;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    setLoading(true);
    setError('');
    try {
      const body = mode === 'manual' ? newPassword : undefined;
      const response = await usersApi.resetPassword(userId, body);
      setResult(response);
    } catch {
      setError(t('users.actions.resetPasswordError'));
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    if (result?.temporaryPassword) {
      navigator.clipboard.writeText(result.temporaryPassword);
    }
  };

  if (result) {
    return (
      <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
        <DialogTitle>{t('users.actions.resetPasswordTitle')}</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
            {t(userEmail ? 'users.actions.resetPasswordSentEmail' : 'users.actions.resetPasswordDone')}
          </DialogContentText>
          {!userEmail && result.temporaryPassword && (
            <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, bgcolor: 'action.hover' }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, display: 'block', mb: 0.5 }}>
                {t('users.actions.resetPasswordTempPassword')}
              </Typography>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Typography
                  variant="body2"
                  sx={{ fontFamily: 'monospace', fontWeight: 700, flex: 1, fontSize: '0.9rem' }}
                >
                  {result.temporaryPassword}
                </Typography>
                <IconButton size="small" onClick={handleCopy}>
                  <CopyIcon fontSize="small" />
                </IconButton>
              </Box>
            </Paper>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={handleClose} variant="contained">
            {t('common.ok')}
          </Button>
        </DialogActions>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle>{t('users.actions.resetPasswordTitle')}</DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ mb: 2 }}>
          {t('users.actions.resetPasswordChooseMode')}
        </DialogContentText>

        <FormControl component="fieldset">
          <RadioGroup value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
            <FormControlLabel
              value="auto"
              control={<Radio />}
              label={
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {t('users.actions.resetPasswordAuto')}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {t('users.actions.resetPasswordAutoDesc')}
                  </Typography>
                </Box>
              }
              sx={{ alignItems: 'flex-start', mb: 1.5 }}
            />
            <FormControlLabel
              value="manual"
              control={<Radio />}
              label={
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {t('users.actions.resetPasswordManual')}
                  </Typography>
                </Box>
              }
              sx={{ alignItems: 'flex-start', mb: 1.5 }}
            />
          </RadioGroup>
        </FormControl>

        {mode === 'manual' && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, mt: 1 }}>
            <TextField
              label={t('users.actions.resetPasswordNewLabel')}
              type="password"
              size="small"
              fullWidth
              value={newPassword}
              onChange={(e) => { setNewPassword(e.target.value); setPasswordError(''); }}
              error={!!passwordError}
              helperText={passwordError || t('users.actions.resetPasswordMinLength')}
            />
            <TextField
              label={t('users.actions.resetPasswordConfirmLabel')}
              type="password"
              size="small"
              fullWidth
              value={confirmPassword}
              onChange={(e) => { setConfirmPassword(e.target.value); setPasswordError(''); }}
              error={!!passwordError}
            />
          </Box>
        )}

        {error && (
          <Typography variant="caption" color="error" sx={{ display: 'block', mt: 1 }}>
            {error}
          </Typography>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={handleClose} disabled={loading}>
          {t('common.cancel')}
        </Button>
        <Button onClick={handleSubmit} variant="contained" disabled={loading}>
          {loading ? t('common.loading') : t('users.actions.resetPasswordSubmit')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

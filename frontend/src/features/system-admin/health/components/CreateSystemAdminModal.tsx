import React, { useState } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Alert, Stack, TextField } from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { systemHealthApi } from '../api/system-health.api';

interface CreateSystemAdminModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const CreateSystemAdminModal: React.FC<CreateSystemAdminModalProps> = ({ open, onClose, onSuccess }) => {
  const { t } = useTranslation();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isValid = username.trim().length > 0 && EMAIL_REGEX.test(email) && displayName.trim().length > 0;

  const handleSubmit = async () => {
    if (!isValid) return;
    setIsSaving(true);
    setError(null);
    try {
      await systemHealthApi.createSystemAdmin({ username: username.trim(), email: email.trim(), displayName: displayName.trim() });
      setUsername('');
      setEmail('');
      setDisplayName('');
      onSuccess();
      onClose();
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number; data?: { message?: string } } })?.response?.status;
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      if (status === 409) {
        setError(msg ?? t('systemHealth.createConflict'));
      } else if (status === 403) {
        setError(t('systemHealth.createForbidden'));
      } else {
        setError(t('systemHealth.createFailed'));
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{t('systemHealth.createAdminTitle')}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <TextField
            fullWidth
            size="small"
            label={t('users.username')}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            error={username.length > 0 && username.trim().length === 0}
          />
          <TextField
            fullWidth
            size="small"
            label={t('users.email')}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            error={email.length > 0 && !EMAIL_REGEX.test(email)}
          />
          <TextField
            fullWidth
            size="small"
            label={t('users.displayName')}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            required
            error={displayName.length > 0 && displayName.trim().length === 0}
          />
          {error && (
            <Alert severity="error" sx={{ borderRadius: 1.5 }}>{error}</Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={isSaving}>{t('common.cancel')}</Button>
        <Button variant="contained" onClick={handleSubmit} disabled={!isValid || isSaving}>
          {isSaving ? t('systemHealth.creating') : t('systemHealth.createAdmin')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

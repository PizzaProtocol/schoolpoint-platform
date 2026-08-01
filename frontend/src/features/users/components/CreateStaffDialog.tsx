import React, { useState } from 'react';
import {
  Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Select, TextField, Typography, Alert, Stack, Snackbar,
} from '@mui/material';
import { CheckCircle as CheckCircleIcon } from '@mui/icons-material';
import { useCreateUser } from '../hooks/useUsers';
import { Role } from '../../../shared/types/rbac';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { getRoleMetadata } from '../../../shared/rbac/utils/getRoleMetadata';
import { PasswordField, CredentialField } from '../../../shared/design-system';
import { passwordSchema } from '../../../shared/validation/password';
import type { CreateStaffResponse } from '../types/users.types';

const STAFF_ROLES = [Role.SYSTEM_ADMIN, Role.ADMINISTRATOR, Role.CONTENT_MANAGER];

interface CreateStaffDialogProps {
  open: boolean;
  onClose: () => void;
}

export const CreateStaffDialog: React.FC<CreateStaffDialogProps> = ({ open, onClose }) => {
  const { t } = useTranslation();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>(Role.ADMINISTRATOR);
  const [result, setResult] = useState<CreateStaffResponse | null>(null);
  const [snackbar, setSnackbar] = useState<{ open: boolean; message: string }>({ open: false, message: '' });
  const createMutation = useCreateUser();

  const passwordResult = passwordSchema.safeParse(password);
  const canSubmit = username.trim().length > 0 && passwordResult.success;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    const payload = {
      username: username.trim(),
      email: email.trim() || null,
      password,
      displayName: displayName.trim() || `${firstName.trim()} ${lastName.trim()}`.trim() || username.trim(),
      firstName: firstName.trim() || null,
      lastName: lastName.trim() || null,
      roleCode: role,
    };
    try {
      const res = await createMutation.mutateAsync(payload);
      setResult(res);
    } catch {
      // handled by mutation
    }
  };

  const handleClose = () => {
    if (!createMutation.isPending) {
      setFirstName('');
      setLastName('');
      setDisplayName('');
      setUsername('');
      setEmail('');
      setPassword('');
      setRole(Role.ADMINISTRATOR);
      setResult(null);
      setSnackbar({ open: false, message: '' });
      onClose();
    }
  };

  const handleCopyUsername = () => {
    setSnackbar({ open: true, message: t('users.usernameCopied') });
  };

  const handleCopyPassword = () => {
    setSnackbar({ open: true, message: t('users.passwordCopied') });
  };

  const handleSnackbarClose = () => {
    setSnackbar((s) => ({ ...s, open: false }));
  };

  if (result) {
    return (
      <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>{t('users.staffCreated')}</DialogTitle>
        <DialogContent>
          <Stack spacing={2.5} sx={{ pt: 0.5 }}>
            <Alert
              severity="success"
              icon={<CheckCircleIcon fontSize="inherit" />}
              sx={{ borderRadius: 2 }}
            >
              {t('users.staffCreatedSuccess')}
            </Alert>

            <Stack spacing={2}>
              <CredentialField
                label={t('users.username')}
                value={result.username}
                onCopySuccess={handleCopyUsername}
              />

              <CredentialField
                label={t('users.tempPassword')}
                value={result.temporaryPassword}
                showVisibilityToggle
                onCopySuccess={handleCopyPassword}
              />
            </Stack>

            <Alert severity="warning" sx={{ borderRadius: 2 }}>
              <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>
                {t('users.credentialsWarningTitle')}
              </Typography>
              <Typography variant="body2">
                {t('users.credentialsWarningDesc')}
              </Typography>
              <Typography variant="body2" sx={{ fontWeight: 600, mt: 1 }}>
                {t('users.credentialsMustChange')}
              </Typography>
            </Alert>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="contained" onClick={handleClose}>{t('common.close')}</Button>
        </DialogActions>

        <Snackbar
          open={snackbar.open}
          autoHideDuration={3000}
          onClose={handleSnackbarClose}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        >
          <Alert severity="success" variant="filled" sx={{ borderRadius: 2 }}>
            {snackbar.message}
          </Alert>
        </Snackbar>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>{t('users.createStaff')}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Stack direction="row" spacing={2}>
            <TextField fullWidth size="small" label={t('users.firstName')} value={firstName} onChange={(e) => setFirstName(e.target.value)} />
            <TextField fullWidth size="small" label={t('users.lastName')} value={lastName} onChange={(e) => setLastName(e.target.value)} />
          </Stack>
          <TextField fullWidth size="small" label={t('users.displayName')} value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder={`${firstName} ${lastName}`} />
          <TextField fullWidth size="small" label={t('users.username')} value={username} onChange={(e) => setUsername(e.target.value)} required />
          <TextField
            fullWidth size="small" label={t('users.email')} type="email" value={email}
            onChange={(e) => setEmail(e.target.value)}
            helperText={t('users.emailOptional')}
          />
          <PasswordField
            fullWidth size="small" label={t('users.password')}
            value={password}
            onChange={(e) => { setPassword(e.target.value); }}
            required
            error={password.length > 0 && !passwordResult.success}
            helperText={password.length > 0 && !passwordResult.success
              ? passwordResult.error?.errors?.[0]?.message ?? t('users.passwordRequired')
              : t('users.passwordRequired')
            }
          />
          <Box>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, display: 'block', mb: 0.5 }}>{t('users.role')}</Typography>
            <Select fullWidth size="small" value={role} onChange={(e) => setRole(e.target.value as Role)}>
              {STAFF_ROLES.map((r) => (
                <MenuItem key={r} value={r}>{t(getRoleMetadata(r).translationKey)}</MenuItem>
              ))}
            </Select>
          </Box>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={handleClose} disabled={createMutation.isPending}>{t('common.cancel')}</Button>
        <Button variant="contained" onClick={handleSubmit} disabled={!canSubmit || createMutation.isPending}>
          {createMutation.isPending ? t('common.loading') : t('common.create')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

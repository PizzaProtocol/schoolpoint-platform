import React, { useState, useCallback } from 'react';
import {
  Alert,
  Box,
  Grid,
  Paper,
  Snackbar,
  Typography,
} from '@mui/material';
import {
  LockReset as ResetPasswordIcon,
  Email as EmailIcon,
  LockOpen as UnlockIcon,
  History as HistoryIcon,
} from '@mui/icons-material';
import { PageHeader } from '../../../shared/design-system';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { useBulkResetPasswords, useBulkUnlock, useSendResetLinks } from '../hooks/useAccessRecovery';
import { useRecoveryHistory } from '../hooks/useAccessRecovery';
import { OperationCard } from '../components/OperationCard';
import { OperationWizard } from '../components/OperationWizard';
import { RecoveryHistory } from '../components/RecoveryHistory';
import type { BulkPasswordResetItem, PasswordCreationMode } from '../types';

type ActiveOperation = 'password-reset' | 'send-reset-link' | 'unlock' | null;

export const AccessRecoveryPage: React.FC = () => {
  const { t } = useTranslation();

  const { data: historyResponse } = useRecoveryHistory(0, 1);

  const bulkResetMutation = useBulkResetPasswords();
  const bulkUnlockMutation = useBulkUnlock();
  const sendResetLinksMutation = useSendResetLinks();

  const [wizardOpen, setWizardOpen] = useState(false);
  const [activeOperation, setActiveOperation] = useState<ActiveOperation>(null);
  const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  const showSnackbar = useCallback((message: string, severity: 'success' | 'error') => {
    setSnackbar({ open: true, message, severity });
  }, []);

  const historyCount = historyResponse?.totalElements ?? 0;

  const handleOpenWizard = (operation: ActiveOperation) => {
    setActiveOperation(operation);
    setWizardOpen(true);
  };

  const handleWizardClose = () => {
    setWizardOpen(false);
    setActiveOperation(null);
  };

  const handleWizardSubmit = async (userIds: number[], mode?: string, password?: string): Promise<BulkPasswordResetItem[] | void> => {
    return new Promise((resolve, reject) => {
      if (activeOperation === 'password-reset') {
        const payload: { mode: PasswordCreationMode; userIds: number[]; newPassword?: string } = {
          mode: (mode ?? 'AUTO') as PasswordCreationMode,
          userIds: userIds.map((id) => id),
        };
        if (password) payload.newPassword = password;
        bulkResetMutation.mutate(
          payload,
          {
            onSuccess: (data) => {
              const items = data?.results ?? [];
              showSnackbar(`Сгенерировано ${items.length} временных паролей`, 'success');
              resolve(items);
            },
            onError: () => {
              showSnackbar('Ошибка при генерации паролей', 'error');
              reject();
            },
          },
        );
      } else if (activeOperation === 'send-reset-link') {
        sendResetLinksMutation.mutate(
          { userIds: userIds.map((id) => id) },
          {
            onSuccess: (data) => {
              const sent = data?.sent ?? 0;
              const skippedCount = data?.skipped?.length ?? 0;
              showSnackbar(`Отправлено: ${sent}, пропущено: ${skippedCount}`, 'success');
              resolve([]);
            },
            onError: () => {
              showSnackbar('Ошибка при отправке ссылок', 'error');
              reject();
            },
          },
        );
      } else if (activeOperation === 'unlock') {
        bulkUnlockMutation.mutate(
          { userIds: userIds.map((id) => id) },
          {
            onSuccess: () => {
              showSnackbar(`Разблокировано ${userIds.length} аккаунтов`, 'success');
              resolve([]);
            },
            onError: () => {
              showSnackbar('Ошибка при разблокировке', 'error');
              reject();
            },
          },
        );
      }
    });
  };

  const wizardTitle =
    activeOperation === 'password-reset'
      ? t('accessRecovery.bulkReset')
      : activeOperation === 'send-reset-link'
        ? t('accessRecovery.sendResetLinks')
        : activeOperation === 'unlock'
          ? t('accessRecovery.bulkUnlock')
          : '';

  const hasConfigureStep = activeOperation === 'password-reset';

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 3 }}>
      <PageHeader
        title={t('accessRecovery.title')}
        subtitle={t('accessRecovery.description')}
      />

      {/* Operation Cards */}
      <Grid container spacing={2}>
        <Grid item xs={12} sm={6} md={3}>
          <OperationCard
            icon={<ResetPasswordIcon sx={{ fontSize: 32 }} />}
            label={t('accessRecovery.bulkReset')}
            description={t('accessRecovery.bulkResetDesc')}
            count={historyCount}
            onClick={() => handleOpenWizard('password-reset')}
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <OperationCard
            icon={<EmailIcon sx={{ fontSize: 32 }} />}
            label={t('accessRecovery.sendResetLinks')}
            description={t('accessRecovery.sendResetLinksDesc')}
            count={historyCount}
            onClick={() => handleOpenWizard('send-reset-link')}
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <OperationCard
            icon={<UnlockIcon sx={{ fontSize: 32 }} />}
            label={t('accessRecovery.bulkUnlock')}
            description={t('accessRecovery.bulkUnlockDesc')}
            count={historyCount}
            onClick={() => handleOpenWizard('unlock')}
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <OperationCard
            icon={<HistoryIcon sx={{ fontSize: 32 }} />}
            label={t('accessRecovery.historyTab')}
            description={t('accessRecovery.historyCardDesc')}
            onClick={() => {
              document.getElementById('recovery-history')?.scrollIntoView({ behavior: 'smooth' });
            }}
          />
        </Grid>
      </Grid>

      {/* History Section */}
      <Paper sx={{ borderRadius: 2, overflow: 'hidden' }} id="recovery-history">
        <Box sx={{ px: 2, pt: 2 }}>
          <Typography variant="h6" sx={{ fontWeight: 600 }}>
            {t('accessRecovery.historyTab')}
          </Typography>
        </Box>
        <RecoveryHistory />
      </Paper>

      {/* Operation Wizard */}
      <OperationWizard
        open={wizardOpen}
        title={wizardTitle}
        onClose={handleWizardClose}
        hasConfigureStep={hasConfigureStep}
        onSubmit={handleWizardSubmit}
        isPending={bulkResetMutation.isPending || sendResetLinksMutation.isPending || bulkUnlockMutation.isPending}
      />

      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar((s) => ({ ...s, open: false }))}
      >
        <Alert severity={snackbar.severity} variant="filled" sx={{ borderRadius: 2 }}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

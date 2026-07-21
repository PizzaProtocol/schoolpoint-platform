import React, { useCallback, useState } from 'react';
import {
  Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent,
  DialogTitle, Divider, Step, StepLabel, Stepper, Typography,
} from '@mui/material';
import {
  DeleteForever as DeleteForeverIcon,
  Warning as WarningIcon,
  Report as ReportIcon,
  TaskAlt as TaskAltIcon,
} from '@mui/icons-material';
import { useHardDeleteDryRunMutation, useHardDeleteMutation } from '../hooks/useUsers';
import { HardDeleteReportView } from './HardDeleteReportView';
import { HardDeleteConfirmation, REQUIRED_CONFIRMATION_TEXT } from './HardDeleteConfirmation';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import type { UserId } from '../../../shared/types';
import type { HardDeleteReport } from '../types/users.types';
import type { AxiosError } from 'axios';

type DialogStep = 'warning' | 'dry_run' | 'report' | 'confirmation' | 'deleting' | 'error';

interface HardDeleteDialogProps {
  open: boolean;
  userId: UserId;
  username: string;
  onClose: () => void;
  onSuccess: (username: string) => void;
}

const STEP_INDEX: Record<DialogStep, number> = {
  warning: 0,
  dry_run: 1,
  report: 1,
  confirmation: 2,
  deleting: 3,
  error: 0,
};

const STEP_KEYS = [
  'users.hardDelete.stepWarning',
  'users.hardDelete.stepAnalysis',
  'users.hardDelete.stepConfirmation',
  'users.hardDelete.stepDeletion',
] as const;

const DELETE_ITEM_KEYS = [
  'users.hardDelete.deleteItemProfile',
  'users.hardDelete.deleteItemSettings',
  'users.hardDelete.deleteItemPreferences',
  'users.hardDelete.deleteItemPermissions',
  'users.hardDelete.deleteItemStatusHistory',
  'users.hardDelete.deleteItemAllRelated',
] as const;

function extractErrorMessage(error: unknown): string {
  const axiosError = error as AxiosError<{ message?: string }>;
  return axiosError?.response?.data?.message ?? '';
}

export const HardDeleteDialog: React.FC<HardDeleteDialogProps> = ({
  open, userId, username, onClose, onSuccess,
}) => {
  const { t } = useTranslation();
  const [step, setStep] = useState<DialogStep>('warning');
  const [report, setReport] = useState<HardDeleteReport | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const dryRunMutation = useHardDeleteDryRunMutation();
  const hardDeleteMutation = useHardDeleteMutation();

  const resetState = useCallback(() => {
    setStep('warning');
    setReport(null);
    setErrorMessage('');
    setConfirmText('');
  }, []);

  const handleClose = useCallback(() => {
    resetState();
    onClose();
  }, [resetState, onClose]);

  const handleDryRun = useCallback(async () => {
    setStep('dry_run');
    setErrorMessage('');
    try {
      const result = await dryRunMutation.mutateAsync(userId);
      setReport(result);
      setStep('report');
    } catch (error: unknown) {
      const backendMsg = extractErrorMessage(error);
      setErrorMessage(backendMsg || t('users.hardDelete.errorDryRun'));
      setStep('error');
    }
  }, [userId, dryRunMutation, t]);

  const handleProceedToConfirmation = useCallback(() => {
    setStep('confirmation');
    setConfirmText('');
  }, []);

  const handleHardDelete = useCallback(async () => {
    setStep('deleting');
    setErrorMessage('');
    try {
      await hardDeleteMutation.mutateAsync(userId);
      onSuccess(username);
      handleClose();
    } catch (error: unknown) {
      const backendMsg = extractErrorMessage(error);
      setErrorMessage(backendMsg || t('users.hardDelete.errorHardDelete'));
      setStep('error');
    }
  }, [userId, hardDeleteMutation, onSuccess, username, handleClose, t]);

  const handleBackToReport = useCallback(() => {
    setStep('report');
    setErrorMessage('');
  }, []);

  const isPending = step === 'dry_run' || step === 'deleting';
  const activeStep = STEP_INDEX[step];

  const renderContent = () => {
    if (isPending) {
      return (
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, py: 4 }}>
          <CircularProgress size={40} aria-label={step === 'dry_run' ? t('users.hardDelete.analyzeLoading') : t('users.hardDelete.deletingLoading')} />
          <Typography variant="body2" color="text.secondary">
            {step === 'dry_run' ? t('users.hardDelete.analyzeLoading') : t('users.hardDelete.deletingLoading')}
          </Typography>
        </Box>
      );
    }

    if (step === 'error') {
      return (
        <Alert severity="error" sx={{ borderRadius: 2 }}>
          {errorMessage}
        </Alert>
      );
    }

    if (step === 'warning') {
      return (
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 2 }}>
            <WarningIcon color="warning" sx={{ fontSize: 28 }} />
            <Typography variant="h6" sx={{ fontWeight: 700, fontSize: '1.1rem' }}>
              {t('users.hardDelete.title')}
            </Typography>
          </Box>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {t('users.hardDelete.warningDesc', { username })}
          </Typography>
          <Divider sx={{ my: 1.5 }} />
          <Typography variant="body2" sx={{ fontWeight: 600, mb: 1, color: 'error.main', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            {t('users.hardDelete.willBeDeleted')}
          </Typography>
          <Box component="ul" sx={{ m: 0, pl: 2, '& li': { mb: 0.5 } }}>
            {DELETE_ITEM_KEYS.map((key) => (
              <li key={key}>
                <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.8125rem' }}>
                  {t(key)}
                </Typography>
              </li>
            ))}
          </Box>
          <Divider sx={{ my: 1.5 }} />
          <Alert severity="warning" icon={<ReportIcon />} sx={{ borderRadius: 2 }}>
            <Typography variant="body2" sx={{ fontWeight: 500 }}>
              {t('users.hardDelete.irreversible')}
            </Typography>
          </Alert>
        </Box>
      );
    }

    if (step === 'report' && report) {
      return (
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 2 }}>
            <TaskAltIcon color="success" sx={{ fontSize: 28 }} />
            <Typography variant="h6" sx={{ fontWeight: 700, fontSize: '1.1rem' }}>
              {t('users.hardDelete.analysisComplete')}
            </Typography>
          </Box>
          <HardDeleteReportView report={report} />
        </Box>
      );
    }

    if (step === 'confirmation' && report) {
      return (
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 2 }}>
            <DeleteForeverIcon color="error" sx={{ fontSize: 28 }} />
            <Typography variant="h6" sx={{ fontWeight: 700, fontSize: '1.1rem' }}>
              {t('users.hardDelete.finalConfirmation')}
            </Typography>
          </Box>
          <HardDeleteConfirmation
            value={confirmText}
            onChange={setConfirmText}
            totalRows={report.totalRows}
          />
        </Box>
      );
    }

    return null;
  };

  const renderActions = () => {
    if (isPending) {
      return (
        <Button onClick={handleClose} disabled={isPending} aria-label={t('common.cancel')}>
          {t('common.cancel')}
        </Button>
      );
    }

    if (step === 'error') {
      return (
        <>
          <Button onClick={handleBackToReport} disabled={!report}>
            {t('users.hardDelete.back')}
          </Button>
          <Button onClick={handleClose}>
            {t('common.close')}
          </Button>
        </>
      );
    }

    if (step === 'warning') {
      return (
        <>
          <Button onClick={handleClose} aria-label={t('common.cancel')}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="contained"
            color="warning"
            onClick={handleDryRun}
            startIcon={<ReportIcon />}
          >
            {t('users.hardDelete.checkDeletion')}
          </Button>
        </>
      );
    }

    if (step === 'report') {
      return (
        <>
          <Button onClick={handleClose}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={handleProceedToConfirmation}
            startIcon={<DeleteForeverIcon />}
          >
            {t('users.hardDelete.proceedToDelete')}
          </Button>
        </>
      );
    }

    if (step === 'confirmation') {
      return (
        <>
          <Button onClick={handleBackToReport}>
            {t('users.hardDelete.back')}
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={handleHardDelete}
            disabled={confirmText !== REQUIRED_CONFIRMATION_TEXT}
            startIcon={<DeleteForeverIcon />}
            aria-label={t('users.hardDelete.permanentlyDelete')}
          >
            {t('users.hardDelete.permanentlyDelete')}
          </Button>
        </>
      );
    }

    return null;
  };

  return (
    <Dialog
      open={open}
      onClose={isPending ? undefined : handleClose}
      maxWidth="sm"
      fullWidth
      disableEscapeKeyDown={isPending}
      aria-labelledby="hard-delete-dialog-title"
    >
      <DialogTitle id="hard-delete-dialog-title" sx={{ display: 'none' }}>
        {t('users.hardDelete.title')}
      </DialogTitle>
      <Box sx={{ px: 3, pt: 2 }}>
        <Stepper activeStep={activeStep} alternativeLabel>
          {STEP_KEYS.map((key) => (
            <Step key={key}>
              <StepLabel>{t(key)}</StepLabel>
            </Step>
          ))}
        </Stepper>
      </Box>
      <DialogContent sx={{ py: 3 }}>
        {renderContent()}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
        {renderActions()}
      </DialogActions>
    </Dialog>
  );
};

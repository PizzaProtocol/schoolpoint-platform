import React from 'react';
import {
  Box,
  Chip,
  CircularProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import {
  LockReset as ResetPasswordIcon,
  Email as EmailIcon,
  LockOpen as UnlockIcon,
} from '@mui/icons-material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { useFormatDate } from '../../../shared/hooks/useFormatDate';
import { useRecoveryHistory } from '../hooks/useAccessRecovery';

const eventTypeToLabel: Record<string, string> = {
  ACCESS_RECOVERY_TEMP_PASSWORD_CREATED: 'Создан временный пароль',
  ACCESS_RECOVERY_RESET_LINK_SENT: 'Отправлена ссылка восстановления',
  ACCESS_RECOVERY_ACCOUNT_UNLOCKED: 'Разблокировка аккаунта',
  STAFF_PASSWORD_RESET: 'Сброс пароля',
};

const eventTypeToIcon: Record<string, React.ReactNode> = {
  ACCESS_RECOVERY_TEMP_PASSWORD_CREATED: <ResetPasswordIcon fontSize="small" />,
  ACCESS_RECOVERY_RESET_LINK_SENT: <EmailIcon fontSize="small" />,
  ACCESS_RECOVERY_ACCOUNT_UNLOCKED: <UnlockIcon fontSize="small" />,
  STAFF_PASSWORD_RESET: <ResetPasswordIcon fontSize="small" />,
};

const resultColors: Record<string, 'success' | 'error' | 'warning'> = {
  SUCCESS: 'success',
  FAILURE: 'error',
};

export const RecoveryHistory: React.FC = () => {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const { data: historyData, isLoading, isError } = useRecoveryHistory();

  if (isLoading) {
    return (
      <Box sx={{ p: 4, textAlign: 'center' }}><CircularProgress /></Box>
    );
  }

  if (isError) {
    return (
      <Box sx={{ p: 3, textAlign: 'center' }}>
        <Typography variant="body2" color="text.secondary">
          {t('accessRecovery.historyUnavailable')}
        </Typography>
      </Box>
    );
  }

  const items = historyData?.content ?? [];

  return (
    <TableContainer>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase' }}>
              {t('accessRecovery.historyDate')}
            </TableCell>
            <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase' }}>
              {t('accessRecovery.historyActionType')}
            </TableCell>
            <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase' }}>
              {t('accessRecovery.historyPerformedBy')}
            </TableCell>
            <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase' }}>
              {t('accessRecovery.historyTargetUser')}
            </TableCell>
            <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase' }}>
              {t('accessRecovery.historyResult')}
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {items.map((item) => (
            <TableRow key={item.id} hover>
              <TableCell>
                <Typography variant="body2">
                  {item.createdAt ? formatDate(item.createdAt) : '—'}
                </Typography>
              </TableCell>
              <TableCell>
                <Stack direction="row" spacing={0.5} alignItems="center">
                  {eventTypeToIcon[item.eventType] ?? null}
                  <Typography variant="body2">
                    {eventTypeToLabel[item.eventType] ?? item.eventType}
                  </Typography>
                </Stack>
              </TableCell>
              <TableCell>
                <Typography variant="body2">{item.actorUsername ?? '—'}</Typography>
              </TableCell>
              <TableCell>
                <Typography variant="body2">{item.targetName ?? item.targetId ?? '—'}</Typography>
              </TableCell>
              <TableCell>
                <Chip
                  size="small"
                  label={item.result}
                  color={resultColors[item.result] ?? 'default'}
                  variant="outlined"
                  sx={{ borderRadius: 1, height: 22, fontSize: '0.7rem' }}
                />
              </TableCell>
            </TableRow>
          ))}
          {items.length === 0 && (
            <TableRow>
              <TableCell colSpan={5} sx={{ textAlign: 'center', py: 4 }}>
                <Typography variant="body2" color="text.secondary">
                  {t('accessRecovery.noHistory')}
                </Typography>
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </TableContainer>
  );
};

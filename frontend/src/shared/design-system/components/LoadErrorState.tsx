import React from 'react';
import {
  Box, Button, Typography, alpha,
} from '@mui/material';
import {
  Lock as LockIcon,
  SearchOff as SearchOffIcon,
  Warning as WarningIcon,
  CloudOff as CloudOffIcon,
  HourglassEmpty as HourglassEmptyIcon,
  ErrorOutline as ErrorOutlineIcon,
  Refresh as RefreshIcon,
} from '@mui/icons-material';
import { ForbiddenError } from '../../api/errors/ForbiddenError';
import { NotFoundError } from '../../api/errors/NotFoundError';
import { ServerError } from '../../api/errors/ServerError';

type ErrorKind =
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'BAD_REQUEST'
  | 'SERVER_ERROR'
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'UNKNOWN';

interface ErrorMeta {
  kind: ErrorKind;
  title: string;
  description: string;
  icon: React.ReactNode;
  devPermission?: string;
  devEndpoint?: string;
  devRequestId?: string;
}

function classifyError(error: Error | null | undefined): ErrorKind {
  if (!error) return 'UNKNOWN';

  if (error instanceof ForbiddenError) return 'FORBIDDEN';
  if (error instanceof NotFoundError) return 'NOT_FOUND';
  if (error instanceof ServerError) return 'SERVER_ERROR';

  const msg = error.message?.toLowerCase() ?? '';
  const apiError = 'status' in error ? (error as { status?: number }) : null;

  if (apiError?.status === 400) return 'BAD_REQUEST';
  if (apiError?.status != null && apiError.status >= 500) return 'SERVER_ERROR';
  if (msg.includes('network error') || msg.includes('network') || msg.includes('enotfound') || msg.includes('econnrefused')) return 'NETWORK_ERROR';
  if (msg.includes('timeout') || msg.includes('timed out') || msg.includes('econnaborted')) return 'TIMEOUT';

  return 'UNKNOWN';
}

function buildErrorMeta(error: Error | null | undefined, label: string): ErrorMeta {
  const kind = classifyError(error);
  const isDev = import.meta.env.DEV;

  let devPermission: string | undefined;
  let devEndpoint: string | undefined;
  let devRequestId: string | undefined;

  if (isDev && error instanceof ForbiddenError) {
    devPermission = error.requiredPermission;
    devEndpoint = error.requestMethod && error.requestPath
      ? `${error.requestMethod} ${error.requestPath}`
      : undefined;
    devRequestId = error.requestId;
  }

  const base = label.toLowerCase();

  switch (kind) {
    case 'FORBIDDEN':
      return {
        kind,
        title: 'Недостаточно прав',
        description: `Не удалось загрузить ${base}.`,
        icon: <LockIcon sx={{ fontSize: 28 }} />,
        devPermission,
        devEndpoint,
        devRequestId,
      };
    case 'NOT_FOUND':
      return {
        kind,
        title: 'Объект не найден',
        description: `Не удалось найти ${base}. Возможно ресурс был удалён.`,
        icon: <SearchOffIcon sx={{ fontSize: 28 }} />,
      };
    case 'BAD_REQUEST':
      return {
        kind,
        title: 'Некорректный запрос',
        description: `Не удалось загрузить ${base}.`,
        icon: <WarningIcon sx={{ fontSize: 28 }} />,
      };
    case 'SERVER_ERROR':
      return {
        kind,
        title: 'Ошибка сервера',
        description: `Не удалось получить список ${base}. Попробуйте позже.`,
        icon: <ErrorOutlineIcon sx={{ fontSize: 28 }} />,
      };
    case 'NETWORK_ERROR':
      return {
        kind,
        title: 'Нет соединения',
        description: 'Не удалось连接到 серверу. Проверьте подключение к сети.',
        icon: <CloudOffIcon sx={{ fontSize: 28 }} />,
      };
    case 'TIMEOUT':
      return {
        kind,
        title: 'Сервер не отвечает',
        description: 'Сервер отвечает слишком долго. Попробуйте выполнить запрос ещё раз.',
        icon: <HourglassEmptyIcon sx={{ fontSize: 28 }} />,
      };
    default:
      return {
        kind,
        title: 'Ошибка загрузки',
        description: `Не удалось загрузить ${base}.`,
        icon: <WarningIcon sx={{ fontSize: 28 }} />,
      };
  }
}

interface LoadErrorStateProps {
  error: Error | null | undefined;
  label: string;
  onRetry: () => void;
}

export const LoadErrorState: React.FC<LoadErrorStateProps> = ({ error, label, onRetry }) => {
  const meta = buildErrorMeta(error, label);
  const isDev = import.meta.env.DEV;

  return (
    <Box
      sx={(theme) => ({
        p: 1.25,
        borderRadius: 1,
        border: '1px solid',
        borderColor: theme.palette.mode === 'dark'
          ? alpha(theme.palette.error.main, 0.35)
          : alpha(theme.palette.error.main, 0.2),
        bgcolor: theme.palette.mode === 'dark'
          ? alpha(theme.palette.error.main, 0.06)
          : alpha(theme.palette.error.main, 0.04),
      })}
    >
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
        <Box sx={{ color: 'error.main', mt: 0.15, flexShrink: 0, lineHeight: 0 }}>
          {meta.icon}
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="body2" sx={{ fontWeight: 600, color: 'error.main', mb: 0.25 }}>
            {meta.title}
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
            {meta.description}
          </Typography>

          {isDev && (meta.devPermission || meta.devEndpoint || meta.devRequestId) && (
            <Box
              sx={(theme) => ({
                p: 1,
                borderRadius: 0.5,
                mb: 1,
                bgcolor: theme.palette.mode === 'dark'
                  ? alpha(theme.palette.info.main, 0.08)
                  : alpha(theme.palette.info.main, 0.06),
                border: '1px solid',
                borderColor: theme.palette.mode === 'dark'
                  ? alpha(theme.palette.info.main, 0.2)
                  : alpha(theme.palette.info.main, 0.15),
              })}
            >
              <Typography variant="caption" sx={{ fontWeight: 700, color: 'info.main', display: 'block', mb: 0.5, fontSize: '0.6rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Diagnostic Info
              </Typography>
              {meta.devPermission && (
                <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', fontFamily: 'monospace', fontSize: '0.65rem' }}>
                  Permission: {meta.devPermission}
                </Typography>
              )}
              {meta.devEndpoint && (
                <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', fontFamily: 'monospace', fontSize: '0.65rem' }}>
                  Endpoint: {meta.devEndpoint}
                </Typography>
              )}
              {meta.devRequestId && (
                <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', fontFamily: 'monospace', fontSize: '0.65rem' }}>
                  RequestId: {meta.devRequestId}
                </Typography>
              )}
            </Box>
          )}

          <Button
            size="small"
            variant="outlined"
            color="error"
            startIcon={<RefreshIcon sx={{ fontSize: 14 }} />}
            onClick={onRetry}
            sx={{ fontSize: '0.7rem', minHeight: 26, textTransform: 'none' }}
          >
            Повторить
          </Button>
        </Box>
      </Box>
    </Box>
  );
};

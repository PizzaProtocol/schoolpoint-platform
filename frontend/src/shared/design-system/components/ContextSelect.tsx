import React from 'react';
import {
  FormControl, InputLabel, Select, MenuItem, FormHelperText,
  CircularProgress, Typography, Button, Box,
  type SxProps, type Theme,
} from '@mui/material';
import { Refresh as RefreshIcon } from '@mui/icons-material';
import { ForbiddenError } from '../../api/errors/ForbiddenError';
import { ServerError } from '../../api/errors/ServerError';

interface ContextItem {
  id: number;
  name: string;
}

interface ContextSelectProps {
  label: string;
  value: number | undefined;
  onChange: (id: number) => void;
  items: ContextItem[];
  loading: boolean;
  error: Error | null | undefined;
  onRetry: () => void;
  disabled?: boolean;
  emptyMessage?: string;
  sx?: SxProps<Theme>;
}

function getErrorTitle(error: Error | null | undefined): string {
  if (!error) return '';

  if (error instanceof ForbiddenError) return 'Недостаточно прав';
  if (error instanceof ServerError) return 'Ошибка сервера';

  const msg = error.message?.toLowerCase() ?? '';
  if (msg.includes('network') || msg.includes('enotfound') || msg.includes('econnrefused')) return 'Нет соединения с сервером';
  if (msg.includes('timeout') || msg.includes('timed out') || msg.includes('econnaborted')) return 'Сервер отвечает слишком долго';

  return 'Не удалось загрузить';
}

function getErrorDiagnostic(error: Error | null | undefined): React.ReactNode {
  if (!(error instanceof ForbiddenError)) return null;
  if (!import.meta.env.DEV) return null;

  const lines: string[] = [];
  if (error.requiredPermission) lines.push(`Permission: ${error.requiredPermission}`);
  if (error.requestMethod && error.requestPath) lines.push(`Endpoint: ${error.requestMethod} ${error.requestPath}`);
  if (error.requestId) lines.push(`RequestId: ${error.requestId}`);

  if (lines.length === 0) return null;

  return (
    <Box component="span" sx={{ display: 'block', mt: 0.25 }}>
      {lines.map((line, i) => (
        <Typography
          key={i}
          component="span"
          variant="caption"
          sx={{
            display: 'block',
            fontFamily: 'monospace',
            fontSize: '0.6rem',
            lineHeight: 1.4,
            color: 'text.secondary',
          }}
        >
          {line}
        </Typography>
      ))}
    </Box>
  );
}

export const ContextSelect: React.FC<ContextSelectProps> = ({
  label, value, onChange, items, loading, error, onRetry,
  disabled = false, emptyMessage, sx,
}) => {
  const hasError = error != null;

  return (
    <FormControl
      size="small"
      error={hasError}
      disabled={disabled}
      sx={sx}
    >
      <InputLabel>{label}</InputLabel>
      <Select
        value={value ?? ''}
        label={label}
        onChange={(e) => onChange(Number(e.target.value))}
      >
        {loading && !hasError ? (
          <MenuItem disabled>
            <CircularProgress size={13} sx={{ mr: 1 }} />
            Загрузка...
          </MenuItem>
        ) : !items.length ? (
          <MenuItem disabled>
            <Typography variant="body2" color="text.secondary">
              {emptyMessage ?? `Нет доступных ${label.toLowerCase()}`}
            </Typography>
          </MenuItem>
        ) : (
          items.map((item) => (
            <MenuItem key={item.id} value={item.id}>
              {item.name}
            </MenuItem>
          ))
        )}
      </Select>
      {hasError && (
        <FormHelperText sx={{ display: 'flex', alignItems: 'baseline', gap: 0.5, mt: 0.5 }}>
          <span>{getErrorTitle(error)}</span>
          <Button
            size="small"
            variant="text"
            onClick={onRetry}
            sx={{
              minWidth: 0,
              p: 0,
              fontSize: '0.7rem',
              fontWeight: 600,
              textTransform: 'none',
              textDecoration: 'underline',
              color: 'error.main',
              '&:hover': { color: 'error.dark', bgcolor: 'transparent' },
              lineHeight: 1.2,
              verticalAlign: 'baseline',
            }}
          >
            Повторить
          </Button>
          <RefreshIcon
            onClick={onRetry}
            sx={{
              ml: 0.25, fontSize: 12, cursor: 'pointer', color: 'error.main',
              '&:hover': { color: 'error.dark' },
            }}
          />
          {getErrorDiagnostic(error)}
        </FormHelperText>
      )}
    </FormControl>
  );
};

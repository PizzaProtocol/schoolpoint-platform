import React, { useState, useCallback } from 'react';
import {
  TextField,
  IconButton,
  InputAdornment,
  Tooltip,
} from '@mui/material';
import {
  ContentCopy as CopyIcon,
  Visibility as VisibilityIcon,
  VisibilityOff as VisibilityOffIcon,
} from '@mui/icons-material';
import { useTranslation } from '../../i18n/useTranslation';

export interface CredentialFieldProps {
  label: string;
  value: string;
  copyLabel?: string;
  copySuccessMessage?: string;
  onCopySuccess?: () => void;
  showVisibilityToggle?: boolean;
  helperText?: string;
}

export const CredentialField: React.FC<CredentialFieldProps> = ({
  label,
  value,
  copyLabel,
  copySuccessMessage,
  onCopySuccess,
  showVisibilityToggle = false,
  helperText,
}) => {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      onCopySuccess?.();
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback not needed for modern browsers
    }
  }, [value, onCopySuccess]);

  const handleVisibilityToggle = useCallback(() => {
    setVisible((v) => !v);
  }, []);

  return (
    <TextField
      fullWidth
      size="small"
      label={label}
      value={value}
      type={showVisibilityToggle ? (visible ? 'text' : 'password') : 'text'}
      InputProps={{
        readOnly: true,
        endAdornment: (
          <InputAdornment position="end">
            {showVisibilityToggle && (
              <Tooltip title={visible ? t('users.hidePassword') : t('users.showPassword')}>
                <IconButton
                  edge="end"
                  size="small"
                  onClick={handleVisibilityToggle}
                  onMouseDown={(e) => e.preventDefault()}
                  aria-label={visible ? t('users.hidePassword') : t('users.showPassword')}
                >
                  {visible ? <VisibilityOffIcon fontSize="small" /> : <VisibilityIcon fontSize="small" />}
                </IconButton>
              </Tooltip>
            )}
            <Tooltip title={copied ? (copySuccessMessage ?? t('common.copied')) : (copyLabel ?? t('common.copy'))}>
              <IconButton
                edge="end"
                size="small"
                onClick={handleCopy}
                onMouseDown={(e) => e.preventDefault()}
                aria-label={copied ? (copySuccessMessage ?? t('common.copied')) : (copyLabel ?? t('common.copy'))}
              >
                <CopyIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </InputAdornment>
        ),
      }}
      helperText={helperText}
      sx={{
        '& .MuiInputBase-root': {
          fontFamily: 'monospace',
          fontWeight: 600,
          fontSize: '0.9rem',
        },
      }}
    />
  );
};

import React from 'react';
import { Box, TextField, Typography } from '@mui/material';
import { useTranslation } from '../../../shared/i18n/useTranslation';

export const REQUIRED_CONFIRMATION_TEXT = 'HARD DELETE';

interface HardDeleteConfirmationProps {
  value: string;
  onChange: (value: string) => void;
  totalRows: number;
}

export const HardDeleteConfirmation: React.FC<HardDeleteConfirmationProps> = ({ value, onChange, totalRows }) => {
  const { t } = useTranslation();
  const isValid = value === REQUIRED_CONFIRMATION_TEXT;

  return (
    <Box>
      <Typography variant="body2" color="error.main" sx={{ fontWeight: 600, mb: 1 }}>
        {t('users.hardDelete.confirmationTitle')}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {t('users.hardDelete.confirmationDesc', { count: totalRows })}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1, fontSize: '0.75rem' }}>
        {t('users.hardDelete.typeToConfirm', { text: REQUIRED_CONFIRMATION_TEXT })}
      </Typography>
      <TextField
        autoFocus
        fullWidth
        size="small"
        placeholder={REQUIRED_CONFIRMATION_TEXT}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        slotProps={{ htmlInput: { sx: { fontFamily: 'monospace', fontSize: '0.875rem', letterSpacing: '0.05em' } } }}
        sx={{ '& .MuiOutlinedInput-notchedOutline': { borderColor: value && !isValid ? 'error.main' : 'divider' } }}
      />
    </Box>
  );
};

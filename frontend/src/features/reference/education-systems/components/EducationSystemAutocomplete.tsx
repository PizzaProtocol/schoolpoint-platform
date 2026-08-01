import React from 'react';
import {
  Autocomplete,
  TextField,
  Box,
  Skeleton,
  Typography,
  IconButton,
} from '@mui/material';
import { MaterialSymbol } from '../../../../shared/design-system';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { useEducationSystemsList } from '../hooks/useEducationSystems';
import type { EducationSystem } from '../types/educationSystem';

interface EducationSystemAutocompleteProps {
  value: number | null;
  onChange: (id: number | null) => void;
  disabled?: boolean;
  error?: boolean;
  helperText?: string;
}

export const EducationSystemAutocomplete: React.FC<EducationSystemAutocompleteProps> = ({
  value, onChange, disabled, error, helperText,
}) => {
  const { t } = useTranslation();
  const { data: items = [], isLoading, isError, refetch } = useEducationSystemsList();

  const selected = items.find((item) => item.id === value) ?? null;

  if (isLoading) {
    return (
      <Box>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
          {t('gradeLevels.fields.educationSystem')}
        </Typography>
        <Skeleton variant="rounded" height={40} sx={{ borderRadius: 1 }} />
      </Box>
    );
  }

  if (isError) {
    return (
      <Box>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
          {t('gradeLevels.fields.educationSystem')}
        </Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <TextField
            fullWidth
            size="small"
            placeholder={t('gradeLevels.messages.errorLoad')}
            error
            disabled
            sx={{ flex: 1 }}
          />
          <IconButton onClick={() => refetch()} size="small" color="primary">
            <MaterialSymbol name="refresh" />
          </IconButton>
        </Box>
      </Box>
    );
  }

  return (
    <Autocomplete
      value={selected}
      onChange={(_, newValue) => {
        onChange((newValue as EducationSystem)?.id ?? null);
      }}
      options={items}
      getOptionLabel={(option) => option.name}
      isOptionEqualToValue={(option, value) => option.id === value.id}
      disabled={disabled}
      renderOption={(props, option) => (
        <li {...props} key={option.id}>
          {option.name}
        </li>
      )}
      renderInput={(params) => (
        <TextField
          {...params}
          size="small"
          label={t('gradeLevels.fields.educationSystem')}
          error={error}
          helperText={helperText}
        />
      )}
      noOptionsText={t('gradeLevels.messages.noEducationSystems')}
    />
  );
};

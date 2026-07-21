import React from 'react';
import { Box, MenuItem, Select, TextField } from '@mui/material';
import { useTranslation, type TranslationKeys } from '../../../../shared/i18n/useTranslation';
import type { AdministratorStatus } from '../types/administrators.types';

type StatusFilter = AdministratorStatus | 'ALL';

interface FiltersProps {
  search: string;
  status: StatusFilter;
  onSearchChange: (val: string) => void;
  onStatusChange: (val: StatusFilter) => void;
}

export const AdministratorFilters: React.FC<FiltersProps> = ({ search, status, onSearchChange, onStatusChange }) => {
  const { t } = useTranslation();
  return (
    <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
      <TextField
        size="small"
        placeholder={t('administrators.searchPlaceholder' as TranslationKeys)}
        value={search}
        onChange={(e) => onSearchChange(e.target.value)}
        sx={{ minWidth: 260, flex: 1 }}
      />
      <Select
        size="small"
        value={status}
        onChange={(e) => onStatusChange(e.target.value as StatusFilter)}
        sx={{ minWidth: 150 }}
      >
        <MenuItem value="ALL">{t('administrators.filterAll' as TranslationKeys)}</MenuItem>
        <MenuItem value="ACTIVE">{t('administrators.filterActive' as TranslationKeys)}</MenuItem>
        <MenuItem value="SUSPENDED">{t('administrators.filterSuspended' as TranslationKeys)}</MenuItem>
        <MenuItem value="LOCKED">{t('administrators.filterLocked' as TranslationKeys)}</MenuItem>
      </Select>
    </Box>
  );
};

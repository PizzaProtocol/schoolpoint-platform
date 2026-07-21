import React from 'react';
import { Box, MenuItem, Select, TextField } from '@mui/material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import type { StaffStatus } from '../types/staff.types';

type StatusFilter = StaffStatus | 'ALL';

interface StaffFiltersProps {
  search: string;
  status: StatusFilter;
  onSearchChange: (val: string) => void;
  onStatusChange: (val: StatusFilter) => void;
}

export const StaffFilters: React.FC<StaffFiltersProps> = ({ search, status, onSearchChange, onStatusChange }) => {
  const { t } = useTranslation();
  return (
    <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
      <TextField
        size="small"
        placeholder={t('staff.searchPlaceholder')}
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
        <MenuItem value="ALL">{t('staff.filterAll')}</MenuItem>
        <MenuItem value="ACTIVE">{t('staff.filterActive')}</MenuItem>
        <MenuItem value="SUSPENDED">{t('staff.filterSuspended')}</MenuItem>
        <MenuItem value="LOCKED">{t('staff.filterLocked')}</MenuItem>
      </Select>
    </Box>
  );
};

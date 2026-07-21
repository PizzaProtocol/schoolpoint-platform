import React from 'react';
import {
  Box, FormControl, InputAdornment, InputLabel, MenuItem, Select, Stack, TextField, type SelectChangeEvent,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { Role } from '../../../shared/types/rbac';
import type { UserStatus } from '../../../shared/types';
import type { UserListFilters } from '../types/users.types';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { getRoleMetadata } from '../../../shared/rbac/utils/getRoleMetadata';

const R = { chip: '6px' };

interface UsersFiltersProps {
  filters: UserListFilters;
  onFiltersChange: (filters: UserListFilters) => void;
}

const STATUSES: UserStatus[] = ['ACTIVE', 'BLOCKED', 'DELETED', 'PENDING_EMAIL_VERIFICATION'];

export const UsersFilters: React.FC<UsersFiltersProps> = ({ filters, onFiltersChange }) => {
  const { t } = useTranslation();

  const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    onFiltersChange({ ...filters, search: event.target.value, page: 1 });
  };

  const handleRoleChange = (event: SelectChangeEvent<string>) => {
    const value = event.target.value;
    onFiltersChange({ ...filters, role: value ? (value as Role) : null, page: 1 });
  };

  const handleStatusChange = (event: SelectChangeEvent<string>) => {
    const value = event.target.value;
    onFiltersChange({ ...filters, status: value ? (value as UserStatus) : null, page: 1 });
  };

  return (
    <Box sx={{ px: 1.5, py: 1, borderRadius: R.chip, border: '1px solid', borderColor: 'divider', backgroundColor: 'background.paper' }}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} alignItems={{ xs: 'stretch', md: 'center' }}>
        <TextField
          sx={{ maxWidth: 400, minWidth: 200 }}
          placeholder={t('users.searchPlaceholder')}
          value={filters.search ?? ''}
          onChange={handleSearchChange}
          size="small"
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start"><SearchIcon sx={{ color: 'text.secondary', fontSize: 18 }} /></InputAdornment>
              ),
            },
          }}
        />
        <FormControl sx={{ minWidth: 160, maxWidth: 160 }} size="small">
          <InputLabel id="users-role-filter">{t('users.allRoles')}</InputLabel>
          <Select labelId="users-role-filter" label={t('users.allRoles')} value={filters.role ?? ''} onChange={handleRoleChange}>
            <MenuItem value="">{t('users.allRoles')}</MenuItem>
            {Object.values(Role).map((r) => (<MenuItem key={r} value={r}>{t(getRoleMetadata(r).translationKey)}</MenuItem>))}
          </Select>
        </FormControl>
        <FormControl sx={{ minWidth: 160, maxWidth: 160 }} size="small">
          <InputLabel id="users-status-filter">{t('users.allStatuses')}</InputLabel>
          <Select labelId="users-status-filter" label={t('users.allStatuses')} value={filters.status ?? ''} onChange={handleStatusChange}>
            <MenuItem value="">{t('users.allStatuses')}</MenuItem>
            {STATUSES.map((s) => (
              <MenuItem key={s} value={s}>{t(`status.${s}`)}</MenuItem>
            ))}
          </Select>
        </FormControl>
      </Stack>
    </Box>
  );
};

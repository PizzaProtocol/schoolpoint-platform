import React from 'react';
import { Button, Paper, Stack, TextField } from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { PermissionGuard, PermissionCode } from '../../../../shared/rbac';
import { GradeLevelsFilters } from './GradeLevelsFilters';

interface GradeLevelsToolbarProps {
  search: string;
  onSearchChange: (value: string) => void;
  educationSystemId: string;
  onEducationSystemChange: (value: string) => void;
  isActive: string;
  onIsActiveChange: (value: string) => void;
  onResetFilters: () => void;
  onAdd: () => void;
}

export const GradeLevelsToolbar: React.FC<GradeLevelsToolbarProps> = ({
  search, onSearchChange,
  educationSystemId, onEducationSystemChange,
  isActive, onIsActiveChange,
  onResetFilters,
  onAdd,
}) => {
  const { t } = useTranslation();

  return (
    <Paper sx={{ p: 2, borderRadius: 2 }}>
      <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap">
        <TextField
          size="small"
          placeholder={t('gradeLevels.placeholders.search')}
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          sx={{ minWidth: 260, flex: 1 }}
        />
        <GradeLevelsFilters
          educationSystemId={educationSystemId}
          onEducationSystemChange={onEducationSystemChange}
          isActive={isActive}
          onIsActiveChange={onIsActiveChange}
          onResetFilters={onResetFilters}
        />
        <PermissionGuard permission={PermissionCode.GRADE_LEVEL_CREATE}>
          <Button variant="contained" startIcon={<AddIcon />} onClick={onAdd}>
            {t('gradeLevels.buttons.add')}
          </Button>
        </PermissionGuard>
      </Stack>
    </Paper>
  );
};

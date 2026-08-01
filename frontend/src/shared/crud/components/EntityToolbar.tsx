import React from 'react';
import {
  Button, FormControl, InputLabel, MenuItem, Paper, Select, Stack, TextField,
} from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';

interface EntityToolbarProps {
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder: string;

  activeFilter: string;
  onActiveFilterChange: (value: string) => void;
  filterActiveLabel: string;
  filterAllLabel: string;
  statusActiveLabel: string;
  statusInactiveLabel: string;

  canCreate: boolean;
  createButtonLabel: string;
  onOpenCreate: () => void;
}

export const EntityToolbar: React.FC<EntityToolbarProps> = ({
  search, onSearchChange, searchPlaceholder,
  activeFilter, onActiveFilterChange, filterActiveLabel, filterAllLabel, statusActiveLabel, statusInactiveLabel,
  canCreate, createButtonLabel, onOpenCreate,
}) => {
  return (
    <Paper sx={{ p: 2, borderRadius: 2 }}>
      <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap">
        <TextField
          size="small"
          placeholder={searchPlaceholder}
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          sx={{ minWidth: 260, flex: 1 }}
        />
        <FormControl size="small" sx={{ minWidth: 140 }}>
          <InputLabel>{filterActiveLabel}</InputLabel>
          <Select
            value={activeFilter}
            label={filterActiveLabel}
            onChange={(e) => onActiveFilterChange(e.target.value)}
          >
            <MenuItem value="">{filterAllLabel}</MenuItem>
            <MenuItem value="true">{statusActiveLabel}</MenuItem>
            <MenuItem value="false">{statusInactiveLabel}</MenuItem>
          </Select>
        </FormControl>
        {canCreate && (
          <Button variant="contained" startIcon={<AddIcon />} onClick={onOpenCreate}>
            {createButtonLabel}
          </Button>
        )}
      </Stack>
    </Paper>
  );
};

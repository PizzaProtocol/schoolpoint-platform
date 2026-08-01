import React from 'react';
import {
  Box, Button, Chip, Paper, Stack,
} from '@mui/material';
import {
  Close as CloseIcon,
} from '@mui/icons-material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { useCrudContext } from '../core/CrudContext';

export const BulkActionsBar: React.FC = () => {
  const { t } = useTranslation();
  const crud = useCrudContext();

  if (crud.selection.size === 0) return null;

  return (
    <Paper
      sx={{
        position: 'sticky',
        bottom: 16,
        zIndex: 10,
        p: 1.5,
        borderRadius: 2,
        bgcolor: 'primary.main',
        color: 'primary.contrastText',
      }}
      elevation={4}
    >
      <Stack direction="row" alignItems="center" spacing={1.5}>
        <Chip
          label={t('common.selected', { count: crud.selection.size })}
          size="small"
          color="default"
          sx={{ color: 'inherit', borderColor: 'currentColor' }}
          variant="outlined"
        />
        <Box sx={{ flex: 1 }} />
        <Button
          size="small"
          color="inherit"
          startIcon={<CloseIcon />}
          onClick={crud.clearSelection}
        >
          {t('common.clearSelection')}
        </Button>
      </Stack>
    </Paper>
  );
};

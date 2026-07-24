import React, { useState } from 'react';
import {
  Alert, Box, Button, Typography, Grid, Skeleton, CircularProgress,
} from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import { PageHeader } from '../../../../shared/design-system';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { useEducationSystemsList } from '../hooks/useEducationSystems';
import { EducationSystemCard } from '../components/EducationSystemCard';
import { EducationSystemStatsHeader } from '../components/EducationSystemStatsHeader';
import { EducationSystemViewDialog } from '../components/EducationSystemViewDialog';
import type { EducationSystem } from '../types/educationSystem';

const addButton = (t: (key: string) => string) => (
  <Button variant="contained" startIcon={<AddIcon />}>
    {t('educationSystems.addButton')}
  </Button>
);

export const EducationSystemListPage: React.FC = () => {
  const { t } = useTranslation();
  const { data: items, isLoading, isError, refetch } = useEducationSystemsList();
  const [selectedSystem, setSelectedSystem] = useState<EducationSystem | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const handleOpen = (system: EducationSystem) => {
    setSelectedSystem(system);
    setDialogOpen(true);
  };

  const handleDialogClose = () => {
    setDialogOpen(false);
    setSelectedSystem(null);
  };

  const header = (
    <PageHeader
      title={t('educationSystems.title')}
      subtitle={t('educationSystems.description')}
      actions={addButton(t)}
    />
  );

  if (isError) {
    return (
      <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
        {header}
        <Alert severity="error" sx={{ borderRadius: 1.5 }} action={<Button color="inherit" size="small" onClick={() => refetch()}>{t('common.retry')}</Button>}>
          {t('educationSystems.errorLoad')}
        </Alert>
      </Box>
    );
  }

  if (isLoading || !items) {
    return (
      <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
        {header}
        <EducationSystemStatsHeader systems={[]} isLoading />
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
          <CircularProgress />
        </Box>
        <Grid container spacing={2}>
          {Array.from({ length: 6 }).map((_, i) => (
            <Grid item xs={12} sm={6} md={4} key={i}>
              <Skeleton variant="rounded" height={280} sx={{ borderRadius: 3 }} />
            </Grid>
          ))}
        </Grid>
      </Box>
    );
  }

  if (items.length === 0) {
    return (
      <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
        {header}
        <EducationSystemStatsHeader systems={items} isLoading={false} />
        <Box sx={{ textAlign: 'center', py: 8, px: 2 }}>
          <Typography variant="h5" sx={{ fontWeight: 600, mb: 1 }}>{t('educationSystems.emptyTitle')}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{t('educationSystems.emptyDesc')}</Typography>
        </Box>
      </Box>
    );
  }

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      {header}
      <EducationSystemStatsHeader systems={items} isLoading={false} />
      <Grid container spacing={2}>
        {items.map((system, i) => (
          <Grid item xs={12} sm={6} md={4} key={system.id}>
            <EducationSystemCard
              system={system}
              index={i}
              onOpen={handleOpen}
            />
          </Grid>
        ))}
      </Grid>
      <EducationSystemViewDialog
        open={dialogOpen}
        item={selectedSystem}
        onClose={handleDialogClose}
      />
    </Box>
  );
};

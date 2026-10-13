import React, { useState } from 'react';
import {
  Box, Button, Chip, CircularProgress, FormControl, InputLabel, MenuItem, Select, Stack,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography,
} from '@mui/material';
import { Add as AddIcon, AutoAwesome as GenerateIcon } from '@mui/icons-material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import {
  useClassTemplates, useCreateClassTemplate, useGenerateClassTemplates,
  useActivateClassTemplate, useDeactivateClassTemplate,
} from '../hooks/useClassTemplates';
import { LoadErrorState, ConfirmDialog } from '../../../../shared/design-system';
import { ClassTemplateDialog } from './ClassTemplateDialog';
import { GenerateTemplatesDialog } from './GenerateTemplatesDialog';
import { STATUS_FILTERS, type StatusFilter, type ClassTemplate } from '../types/classReference';

export const ClassTemplateTab: React.FC = () => {
  const { t } = useTranslation();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const activeParam = statusFilter === 'all' ? undefined : statusFilter === 'active';
  const { data, isLoading, isError, error, refetch } = useClassTemplates(activeParam);

  const [createOpen, setCreateOpen] = useState(false);
  const [generateOpen, setGenerateOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<{ id: number; name: string; action: 'activate' | 'deactivate' } | null>(null);

  const createMutation = useCreateClassTemplate();
  const generateMutation = useGenerateClassTemplates();
  const activateMutation = useActivateClassTemplate();
  const deactivateMutation = useDeactivateClassTemplate();
  const isPending = createMutation.isPending || generateMutation.isPending || activateMutation.isPending || deactivateMutation.isPending;

  const handleConfirmAction = (item: ClassTemplate, action: 'activate' | 'deactivate') => {
    setConfirmTarget({ id: item.id, name: item.displayName, action });
    setConfirmOpen(true);
  };

  const handleConfirm = () => {
    if (!confirmTarget) return;
    const fn = confirmTarget.action === 'activate' ? activateMutation : deactivateMutation;
    fn.mutate(confirmTarget.id, { onSuccess: () => setConfirmOpen(false) });
  };

  if (isLoading) return <Box sx={{ textAlign: 'center', py: 4 }}><CircularProgress /></Box>;
  if (isError) return <LoadErrorState error={error} label={t('classReference.classTemplates')} onRetry={refetch} />;

  return (
    <Box>
      <Stack direction="row" spacing={1.5} sx={{ mb: 2 }} alignItems="center">
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => setCreateOpen(true)}>{t('classReference.createTemplate')}</Button>
        <Button variant="outlined" startIcon={<GenerateIcon />} onClick={() => setGenerateOpen(true)}>{t('classReference.generateTemplates')}</Button>
        <FormControl size="small" sx={{ minWidth: 140 }}>
          <InputLabel>{t('classReference.filterStatus')}</InputLabel>
          <Select value={statusFilter} label={t('classReference.filterStatus')} onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}>
            <MenuItem value={STATUS_FILTERS.ALL}>{t('classReference.filterAll')}</MenuItem>
            <MenuItem value={STATUS_FILTERS.ACTIVE}>{t('classReference.statusActive')}</MenuItem>
            <MenuItem value={STATUS_FILTERS.INACTIVE}>{t('classReference.statusInactive')}</MenuItem>
          </Select>
        </FormControl>
      </Stack>

      {!data?.length ? (
        <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>{t('classReference.noData')}</Typography>
      ) : (
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase' }}>{t('classReference.templateDisplayName')}</TableCell>
                <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase' }}>{t('classReference.colStatus')}</TableCell>
                <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase' }}>{t('classReference.colActions')}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.map((item) => (
                <TableRow key={item.id} hover>
                  <TableCell><Typography variant="body2" sx={{ fontWeight: 500 }}>{item.displayName}</Typography></TableCell>
                  <TableCell>
                    <Chip size="small" label={item.active ? t('classReference.statusActive') : t('classReference.statusInactive')} color={item.active ? 'success' : 'default'} variant="outlined" sx={{ borderRadius: 1, height: 22, fontSize: '0.7rem' }} />
                  </TableCell>
                  <TableCell>
                    {item.active ? (
                      <Button size="small" color="error" onClick={() => handleConfirmAction(item, 'deactivate')}>{t('classReference.deactivateButton')}</Button>
                    ) : (
                      <Button size="small" color="success" onClick={() => handleConfirmAction(item, 'activate')}>{t('classReference.activateButton')}</Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      <ClassTemplateDialog open={createOpen} isPending={isPending} onClose={() => setCreateOpen(false)} onSubmit={(data) => createMutation.mutate(data, { onSuccess: () => setCreateOpen(false) })} />
      <GenerateTemplatesDialog open={generateOpen} isPending={isPending} onClose={() => setGenerateOpen(false)} onSubmit={(data) => generateMutation.mutate(data, { onSuccess: () => setGenerateOpen(false) })} />

      <ConfirmDialog
        open={confirmOpen}
        title={confirmTarget?.action === 'deactivate' ? t('classReference.deactivateTitle') : t('classReference.activateTitle')}
        message={confirmTarget?.action === 'deactivate'
          ? t('classReference.deactivateConfirm').replace('{name}', confirmTarget?.name ?? '')
          : t('classReference.activateConfirm').replace('{name}', confirmTarget?.name ?? '')}
        confirmLabel={confirmTarget?.action === 'deactivate' ? t('classReference.deactivateButton') : t('classReference.activateButton')}
        confirmColor={confirmTarget?.action === 'deactivate' ? 'error' : 'primary'}
        isPending={isPending}
        onConfirm={handleConfirm}
        onCancel={() => setConfirmOpen(false)}
      />
    </Box>
  );
};

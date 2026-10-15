import React, { useState } from 'react';
import {
  Box, Button, Chip, CircularProgress, FormControl, InputLabel, MenuItem, Select, Stack,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography,
} from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { useClassLetters, useCreateClassLetter, useUpdateClassLetter, useActivateClassLetter, useDeactivateClassLetter } from '../hooks/useClassLetters';
import { LoadErrorState, ConfirmDialog } from '../../../../shared/design-system';
import { ClassLetterDialog } from './ClassLetterDialog';
import { STATUS_FILTERS, type StatusFilter, type ClassLetter } from '../types/classReference';

export const ClassLetterTab: React.FC = () => {
  const { t } = useTranslation();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const activeParam = statusFilter === 'all' ? undefined : statusFilter === 'active';
  const { data, isLoading, isError, error, refetch } = useClassLetters(activeParam);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editItem, setEditItem] = useState<ClassLetter | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<{ id: number; name: string; action: 'activate' | 'deactivate' } | null>(null);

  const createMutation = useCreateClassLetter();
  const updateMutation = useUpdateClassLetter();
  const activateMutation = useActivateClassLetter();
  const deactivateMutation = useDeactivateClassLetter();
  const isPending = createMutation.isPending || updateMutation.isPending || activateMutation.isPending || deactivateMutation.isPending;

  const handleCreate = () => { setEditItem(null); setDialogOpen(true); };
  const handleEdit = (item: ClassLetter) => { setEditItem(item); setDialogOpen(true); };
  const handleConfirmAction = (id: number, name: string, action: 'activate' | 'deactivate') => {
    setConfirmTarget({ id, name, action });
    setConfirmOpen(true);
  };

  const handleDialogSubmit = (data: { code: string; name: string; sortOrder: number }) => {
    if (editItem) {
      updateMutation.mutate({ id: editItem.id, data: { name: data.name, sortOrder: data.sortOrder } }, { onSuccess: () => setDialogOpen(false) });
    } else {
      createMutation.mutate(data, { onSuccess: () => setDialogOpen(false) });
    }
  };

  const handleConfirm = () => {
    if (!confirmTarget) return;
    const fn = confirmTarget.action === 'activate' ? activateMutation : deactivateMutation;
    fn.mutate(confirmTarget.id, { onSuccess: () => setConfirmOpen(false) });
  };

  if (isLoading) return <Box sx={{ textAlign: 'center', py: 4 }}><CircularProgress /></Box>;
  if (isError) return <LoadErrorState error={error} label={t('classReference.classLetters')} onRetry={refetch} />;

  return (
    <Box>
      <Stack direction="row" spacing={1.5} sx={{ mb: 2 }} alignItems="center">
        <Button variant="contained" startIcon={<AddIcon />} onClick={handleCreate}>{t('classReference.createLetter')}</Button>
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
                <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase' }}>{t('classReference.letterCode')}</TableCell>
                <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase' }}>{t('classReference.letterName')}</TableCell>
                <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase' }}>{t('classReference.letterSortOrder')}</TableCell>
                <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase' }}>{t('classReference.colStatus')}</TableCell>
                <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase' }}>{t('classReference.colActions')}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.map((item) => (
                <TableRow key={item.id} hover>
                  <TableCell><Typography variant="body2" sx={{ fontFamily: 'monospace', fontWeight: 500 }}>{item.code}</Typography></TableCell>
                  <TableCell><Typography variant="body2">{item.name}</Typography></TableCell>
                  <TableCell><Typography variant="body2" color="text.secondary">{item.sortOrder}</Typography></TableCell>
                  <TableCell>
                    <Chip size="small" label={item.active ? t('classReference.statusActive') : t('classReference.statusInactive')} color={item.active ? 'success' : 'default'} variant="outlined" sx={{ borderRadius: 1, height: 22, fontSize: '0.7rem' }} />
                  </TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={0.5}>
                      <Button size="small" onClick={() => handleEdit(item)}>{t('classReference.editButton')}</Button>
                      {item.active ? (
                        <Button size="small" color="error" onClick={() => handleConfirmAction(item.id, item.name, 'deactivate')}>{t('classReference.deactivateButton')}</Button>
                      ) : (
                        <Button size="small" color="success" onClick={() => handleConfirmAction(item.id, item.name, 'activate')}>{t('classReference.activateButton')}</Button>
                      )}
                    </Stack>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      <ClassLetterDialog open={dialogOpen} mode={editItem ? 'edit' : 'create'} item={editItem} isPending={isPending} onClose={() => setDialogOpen(false)} onSubmit={handleDialogSubmit} />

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

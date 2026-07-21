import React, { useState, useCallback } from 'react';
import {
  Autocomplete, Box, Button, CircularProgress, Dialog, DialogActions,
  DialogContent, DialogTitle, TextField, Typography,
} from '@mui/material';
import { roleAssignmentApi, type UserSearchResult } from '../../../roles/api/roleAssignmentApi';
import { useAssignStaff } from '../hooks/useStaff';
import { useTranslation } from '../../../../shared/i18n/useTranslation';

interface AssignModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export const AssignAdministratorModal: React.FC<AssignModalProps> = ({ open, onClose, onSuccess }) => {
  const { t } = useTranslation();
  const [options, setOptions] = useState<UserSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedUser, setSelectedUser] = useState<UserSearchResult | null>(null);
  const [, setSearchQuery] = useState('');
  const [step, setStep] = useState<'search' | 'confirm'>('search');

  const assignMutation = useAssignStaff();

  const handleSearch = useCallback(async (query: string) => {
    if (query.length < 3) {
      setOptions([]);
      return;
    }
    setSearching(true);
    try {
      const res = await roleAssignmentApi.searchUsers(query, 0, 10);
      setOptions(res.content);
    } catch {
      setOptions([]);
    } finally {
      setSearching(false);
    }
  }, []);

  const handleSelect = (_: unknown, value: UserSearchResult | null) => {
    setSelectedUser(value);
  };

  const handleNext = () => {
    if (selectedUser) setStep('confirm');
  };

  const handleConfirm = async () => {
    if (!selectedUser) return;
    try {
      await assignMutation.mutateAsync({ userId: selectedUser.id, roleCode: 'ADMINISTRATOR' });
      setStep('search');
      setSelectedUser(null);
      setSearchQuery('');
      setOptions([]);
      onSuccess?.();
      onClose();
    } catch {
      // error handled by mutation
    }
  };

  const resetState = () => {
    setStep('search');
    setSelectedUser(null);
    setSearchQuery('');
    setOptions([]);
  };

  const handleClose = () => {
    if (!assignMutation.isPending) {
      resetState();
      onClose();
    }
  };

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>{t('staff.assignTitle')}</DialogTitle>
      <DialogContent>
        {step === 'search' && (
          <Box sx={{ pt: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Typography variant="body2" color="text.secondary">{t('staff.assignSearchDesc')}</Typography>
            <Autocomplete
              options={options}
              getOptionLabel={(o) => `${o.displayName} (${o.email})`}
              loading={searching}
              noOptionsText={t('common.noOptions')}
              loadingText={t('common.loading')}
              value={selectedUser}
              onChange={handleSelect}
              onInputChange={(_, val) => handleSearch(val)}
              renderInput={(params) => (
                <TextField
                  {...params}
                  size="small"
                  placeholder={t('staff.assignSearchPlaceholder')}
                  slotProps={{
                    input: {
                      ...params.InputProps,
                      endAdornment: searching ? <CircularProgress size={20} /> : params.InputProps.endAdornment,
                    },
                  }}
                />
              )}
            />
          </Box>
        )}
        {step === 'confirm' && selectedUser && (
          <Box sx={{ pt: 2, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            <Typography variant="body2" color="text.secondary">{t('staff.assignConfirmDesc')}</Typography>
            <Box sx={{ p: 2, borderRadius: 2, bgcolor: 'action.hover' }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>{selectedUser.displayName}</Typography>
              <Typography variant="caption" color="text.secondary">{selectedUser.email}</Typography>
            </Box>
          </Box>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={handleClose} disabled={assignMutation.isPending}>{t('common.cancel')}</Button>
        {step === 'search' ? (
          <Button variant="contained" onClick={handleNext} disabled={!selectedUser}>
            {t('common.continue')}
          </Button>
        ) : (
          <Button variant="contained" onClick={handleConfirm} disabled={assignMutation.isPending}>
            {assignMutation.isPending ? t('staff.assigning') : t('staff.confirmAssign')}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
};

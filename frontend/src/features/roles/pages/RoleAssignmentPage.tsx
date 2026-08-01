import React, { useState, useCallback } from 'react';
import {
  Box,
  Snackbar,
  Alert,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Button,
  Typography,
  Chip,
} from '@mui/material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { PageHeader } from '../../../shared/design-system';
import { useRoleAssignment } from '../hooks/useRoleAssignment';
import type { RoleCode } from '../../../shared/types/rbac';
import { UserSearchPanel } from '../components/UserSearchPanel';
import { RoleAssignmentPanel } from '../components/RoleAssignmentPanel';

export const RoleAssignmentPage: React.FC = () => {
  const { t } = useTranslation();
  const {
    state,
    onSearchChange,
    selectUser,
    selectRole,
    loadRoleDetails,
    openConfirmDialog,
    closeConfirmDialog,
    executeAssign,
  } = useRoleAssignment();

  const [snackbar, setSnackbar] = useState<{ message: string; severity: 'success' | 'error' } | null>(null);

  const handleAssign = useCallback(async (roleCode: RoleCode) => {
    if (!state.assignmentData) return;

    const role = state.assignmentData.availableRoles.find(r => r.code === roleCode);
    if (!role) return;

    openConfirmDialog(role.displayName, roleCode);
  }, [state.assignmentData, openConfirmDialog]);

  const handleConfirmAssign = useCallback(async () => {
    if (!state.confirmDialog || !state.assignmentData) return;

    const { roleCode } = state.confirmDialog;
    const userId = state.assignmentData.user.id;

    const result = await executeAssign(userId, roleCode);

    closeConfirmDialog();

    if (result.success) {
      setSnackbar({ message: t('roleAssignment.assignSuccess'), severity: 'success' });
    } else {
      setSnackbar({ message: result.message ?? t('roleAssignment.assignError'), severity: 'error' });
    }
  }, [state.confirmDialog, state.assignmentData, executeAssign, closeConfirmDialog, t]);

  const handleRoleSelect = useCallback(async (roleCode: RoleCode | null) => {
    selectRole(roleCode);
    if (roleCode !== null) {
      loadRoleDetails(roleCode);
    }
  }, [selectRole, loadRoleDetails]);

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <PageHeader
        eyebrow={t('roleAssignment.eyebrow')}
        title={t('roleAssignment.title')}
        subtitle={t('roleAssignment.subtitle')}
      />

      <Box sx={{ display: 'flex', gap: 2, flex: 1, flexDirection: { xs: 'column', md: 'row' } }}>
        <Box sx={{ width: { xs: '100%', md: '35%' }, flexShrink: 0 }}>
          <UserSearchPanel
            query={state.searchQuery}
            results={state.searchResults}
            loading={state.searchLoading}
            error={state.searchError}
            selectedUserId={state.selectedUser?.id ?? null}
            onSearchChange={onSearchChange}
            onSelectUser={selectUser}
          />
        </Box>

        <Box sx={{ flex: 1, minWidth: 0 }}>
          <RoleAssignmentPanel
            assignmentData={state.assignmentData}
            loading={state.assignmentLoading}
            error={state.assignmentError}
            selectedRoleCode={state.selectedRoleCode}
            actionLoading={state.actionLoading}
            onSelectRole={handleRoleSelect}
            onAssign={handleAssign}
          />
        </Box>
      </Box>

      <Dialog open={state.confirmDialog !== null} onClose={closeConfirmDialog} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>{t('roleAssignment.confirmTitle')}</DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            <Box>
              <Typography variant="caption" color="text.secondary">{t('roleAssignment.confirmUser')}</Typography>
              <Typography variant="body2" sx={{ fontWeight: 500 }}>{state.assignmentData?.user.displayName}</Typography>
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary">{t('roleAssignment.currentRole')}</Typography>
              <Box sx={{ mt: 0.5 }}>
                <Chip label={state.assignmentData?.currentRole?.displayName ?? state.assignmentData?.currentRole?.code ?? t('roleAssignment.noRole')} size="small" color="primary" variant="outlined" />
              </Box>
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary">{t('roleAssignment.newRole')}</Typography>
              <Box sx={{ mt: 0.5 }}>
                <Chip label={state.confirmDialog?.roleName ?? state.confirmDialog?.roleCode ?? ''} size="small" color="primary" />
              </Box>
            </Box>
            <DialogContentText sx={{ mt: 1 }}>{t('roleAssignment.confirmWarning')}</DialogContentText>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeConfirmDialog}>{t('common.cancel')}</Button>
          <Button onClick={handleConfirmAssign} variant="contained" color="warning">{t('roleAssignment.confirmChangeRole')}</Button>
        </DialogActions>
      </Dialog>

      {snackbar && (
        <Snackbar open autoHideDuration={4000} onClose={() => setSnackbar(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
          <Alert severity={snackbar.severity} variant="filled" onClose={() => setSnackbar(null)}>
            {snackbar.message}
          </Alert>
        </Snackbar>
      )}
    </Box>
  );
};

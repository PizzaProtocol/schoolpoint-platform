import React, { useState, useMemo } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  IconButton,
  InputLabel,
  MenuItem,
  Radio,
  RadioGroup,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  ContentCopy as CopyIcon,
  ArrowBack as BackIcon,
  ArrowForward as ForwardIcon,
  CheckCircle as CheckIcon,
  Deselect as DeselectIcon,
  SelectAll as SelectAllIcon,
} from '@mui/icons-material';
import { Role } from '../../../shared/types/rbac';
import { useStaffList } from '../../system-admin/administrators/hooks/useStaff';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { PasswordField } from '../../../shared/design-system';
import { getRoleMetadata } from '../../../shared/rbac/utils/getRoleMetadata';
import type { StaffStatus } from '../../system-admin/administrators/types/staff.types';
import type { BulkPasswordResetItem } from '../types';

type WizardStep = 'select' | 'configure' | 'confirm' | 'result';

const STAFF_ROLES = [Role.SYSTEM_ADMIN, Role.ADMINISTRATOR, Role.CONTENT_MANAGER] as const;

interface OperationWizardProps {
  open: boolean;
  title: string;
  onClose: () => void;
  hasConfigureStep?: boolean;
  onSubmit: (userIds: number[], mode?: string, password?: string) => Promise<BulkPasswordResetItem[] | void>;
  onResult?: (items: BulkPasswordResetItem[]) => void;
  isPending?: boolean;
}

export const OperationWizard: React.FC<OperationWizardProps> = ({
  open,
  title,
  onClose,
  hasConfigureStep = false,
  onSubmit,
  onResult,
  isPending = false,
}) => {
  const { t } = useTranslation();

  const [step, setStep] = useState<WizardStep>('select');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StaffStatus | 'ALL'>('ALL');
  const [roleFilter, setRoleFilter] = useState<string>('');
  const [emailFilter, setEmailFilter] = useState<string>('');
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [passwordMode, setPasswordMode] = useState<'auto' | 'manual'>('auto');
  const [manualPassword, setManualPassword] = useState('');
  const [resultItems, setResultItems] = useState<BulkPasswordResetItem[]>([]);
  const [operationError, setOperationError] = useState<string | null>(null);

  const { data: listData, isLoading: listLoading } = useStaffList({ search, status: statusFilter, page: 0, size: 200 });
  const rawItems = useMemo(() => listData?.content ?? [], [listData]);

  const items = useMemo(() => {
    let filtered = rawItems;
    if (roleFilter) {
      filtered = filtered.filter((u) => u.role === roleFilter);
    }
    if (emailFilter === 'yes') {
      filtered = filtered.filter((u) => u.email != null && u.email !== '');
    } else if (emailFilter === 'no') {
      filtered = filtered.filter((u) => u.email == null || u.email === '');
    }
    return filtered;
  }, [rawItems, roleFilter, emailFilter]);

  const allSelected = items.length > 0 && selectedIds.size === items.length;
  const someSelected = selectedIds.size > 0;

  const resetWizard = () => {
    setStep('select');
    setSearch('');
    setStatusFilter('ALL');
    setRoleFilter('');
    setEmailFilter('');
    setSelectedIds(new Set());
    setPasswordMode('auto');
    setManualPassword('');
    setResultItems([]);
    setOperationError(null);
  };

  const handleClose = () => {
    if (!isPending) {
      resetWizard();
      onClose();
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (allSelected) setSelectedIds(new Set());
    else setSelectedIds(new Set(items.map((u) => u.id)));
  };

  const clearSelection = () => setSelectedIds(new Set());

  const selectedUsers = useMemo(() => items.filter((u) => selectedIds.has(u.id)), [items, selectedIds]);
  const canProceed = selectedIds.size > 0;

  const handleNext = () => {
    if (step === 'select' && hasConfigureStep && canProceed) setStep('configure');
    else if (step === 'select' && canProceed) setStep('confirm');
    else if (step === 'configure' && canProceed) setStep('confirm');
  };

  const handleBack = () => {
    if (step === 'configure') setStep('select');
    else if (step === 'confirm' && hasConfigureStep) setStep('configure');
    else if (step === 'confirm') setStep('select');
  };

  const handleSubmit = async () => {
    setOperationError(null);
    const ids = [...selectedIds];

    if (passwordMode === 'manual') {
      const trimmed = manualPassword.trim();
      if (!trimmed) {
        setOperationError('Введите временный пароль');
        return;
      }
      if (trimmed.length < 8) {
        setOperationError('Пароль должен содержать минимум 8 символов');
        return;
      }
    }

    const mode = passwordMode === 'manual' ? 'MANUAL' : 'AUTO';
    const password = passwordMode === 'manual' ? manualPassword : undefined;
    try {
      const result = await onSubmit(ids, mode, password) ?? [];
      setResultItems(result);
      onResult?.(result);
      setStep('result');
    } catch (err: unknown) {
      const message =
        (err && typeof err === 'object' && 'response' in err)
          ? ((err as { response?: { data?: { message?: string } } }).response?.data?.message ?? 'Операция временно недоступна')
          : 'Операция временно недоступна';
      setOperationError(message);
    }
  };

  const copyToClipboard = async (text: string) => {
    try { await navigator.clipboard.writeText(text); } catch { /* ignore */ }
  };

  const renderStepContent = () => {
    switch (step) {
      case 'select':
        return (
          <>
            <Stack spacing={1.5} sx={{ mb: 2 }}>
              <TextField
                size="small"
                placeholder={t('accessRecovery.searchPlaceholder')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                sx={{ minWidth: 260 }}
              />
              <Stack direction="row" spacing={1.5} flexWrap="wrap">
                <FormControl size="small" sx={{ minWidth: 160 }}>
                  <InputLabel>{t('accessRecovery.statusLabel')}</InputLabel>
                  <Select value={statusFilter} label={t('accessRecovery.statusLabel')} onChange={(e) => setStatusFilter(e.target.value as StaffStatus | 'ALL')}>
                    <MenuItem value="ALL">{t('accessRecovery.allStatuses')}</MenuItem>
                    <MenuItem value="ACTIVE">{t('accessRecovery.statusActive')}</MenuItem>
                    <MenuItem value="LOCKED">{t('accessRecovery.statusLocked')}</MenuItem>
                    <MenuItem value="SUSPENDED">{t('accessRecovery.statusSuspended')}</MenuItem>
                  </Select>
                </FormControl>
                <FormControl size="small" sx={{ minWidth: 160 }}>
                  <InputLabel>{t('accessRecovery.roleLabel')}</InputLabel>
                  <Select value={roleFilter} label={t('accessRecovery.roleLabel')} onChange={(e) => setRoleFilter(e.target.value)}>
                    <MenuItem value="">{t('accessRecovery.allRoles')}</MenuItem>
                    {STAFF_ROLES.map((role) => (
                      <MenuItem key={role} value={role}>
                        {t(getRoleMetadata(role).translationKey)}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <FormControl size="small" sx={{ minWidth: 160 }}>
                  <InputLabel>{t('accessRecovery.emailLabel')}</InputLabel>
                  <Select value={emailFilter} label={t('accessRecovery.emailLabel')} onChange={(e) => setEmailFilter(e.target.value)}>
                    <MenuItem value="">{t('accessRecovery.emailAll')}</MenuItem>
                    <MenuItem value="yes">{t('accessRecovery.emailHas')}</MenuItem>
                    <MenuItem value="no">{t('accessRecovery.emailNone')}</MenuItem>
                  </Select>
                </FormControl>
              </Stack>
              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Typography variant="caption" color="text.secondary">
                  {items.length} {t('accessRecovery.employees')}
                </Typography>
                <Stack direction="row" spacing={0.5}>
                  <Button size="small" startIcon={<SelectAllIcon />} onClick={toggleSelectAll} disabled={items.length === 0}>
                    {t('accessRecovery.selectAll')}
                  </Button>
                  {someSelected && (
                    <Button size="small" startIcon={<DeselectIcon />} onClick={clearSelection}>
                      {t('accessRecovery.clearSelection')}
                    </Button>
                  )}
                </Stack>
              </Stack>
            </Stack>

            {listLoading ? (
              <Box sx={{ p: 4, textAlign: 'center' }}><CircularProgress /></Box>
            ) : (
              <TableContainer sx={{ maxHeight: 320 }}>
                <Table size="small" stickyHeader>
                  <TableHead>
                    <TableRow>
                      <TableCell padding="checkbox"><Checkbox checked={allSelected} onChange={toggleSelectAll} /></TableCell>
                      <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase' }}>{t('accessRecovery.tableName')}</TableCell>
                      <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase' }}>{t('accessRecovery.tableEmail')}</TableCell>
                      <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase' }}>{t('accessRecovery.tableRole')}</TableCell>
                      <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase' }}>{t('accessRecovery.tableStatus')}</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {items.map((user) => {
                      const roleKey = user.role ? getRoleMetadata(user.role as Role).translationKey : null;
                      return (
                        <TableRow key={user.id} hover selected={selectedIds.has(user.id)}>
                          <TableCell padding="checkbox"><Checkbox checked={selectedIds.has(user.id)} onChange={() => toggleSelect(user.id)} /></TableCell>
                          <TableCell>
                            <Typography variant="body2" sx={{ fontWeight: 500 }}>{user.displayName || user.username}</Typography>
                          </TableCell>
                          <TableCell><Typography variant="body2" color="text.secondary">{user.email ?? '—'}</Typography></TableCell>
                          <TableCell>
                            {roleKey ? (
                              <Chip size="small" label={t(roleKey as 'roles.STUDENT')} variant="outlined" sx={{ borderRadius: 1, fontWeight: 500, height: 22, fontSize: '0.7rem' }} />
                            ) : '—'}
                          </TableCell>
                          <TableCell>
                            <Chip size="small" label={user.status === 'ACTIVE' ? t('accessRecovery.statusActive') : user.status === 'LOCKED' ? t('accessRecovery.statusLocked') : t('accessRecovery.statusSuspended')} color={user.status === 'ACTIVE' ? 'success' : user.status === 'LOCKED' ? 'error' : 'warning'} variant="outlined" sx={{ borderRadius: 1, height: 22, fontSize: '0.7rem' }} />
                          </TableCell>
                        </TableRow>
                      );
                    })}
                    {items.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={5} sx={{ textAlign: 'center', py: 4 }}>
                          <Typography variant="body2" color="text.secondary">{t('accessRecovery.noUsers')}</Typography>
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </>
        );

      case 'configure':
        return (
          <Box sx={{ py: 1 }}>
            <Typography variant="subtitle2" gutterBottom sx={{ fontWeight: 600 }}>
              {t('accessRecovery.passwordModeTitle')}
            </Typography>
            <FormControl component="fieldset">
              <RadioGroup value={passwordMode} onChange={(e) => {
              const mode = e.target.value as 'auto' | 'manual';
              setPasswordMode(mode);
              if (mode === 'auto') setManualPassword('');
            }}>
                <FormControlLabel value="auto" control={<Radio />} label={t('accessRecovery.passwordModeAuto')} />
                <FormControlLabel value="manual" control={<Radio />} label={t('accessRecovery.passwordModeManual')} />
              </RadioGroup>
            </FormControl>
            {passwordMode === 'manual' && (
              <PasswordField
                fullWidth
                size="small"
                label={t('accessRecovery.manualPasswordLabel')}
                value={manualPassword}
                onChange={(e) => setManualPassword(e.target.value)}
                sx={{ mt: 1 }}
              />
            )}
            <Alert severity="info" sx={{ mt: 2, borderRadius: 1 }}>
              {t('accessRecovery.passwordModeHint')}
            </Alert>
          </Box>
        );

      case 'confirm':
        return (
          <Box sx={{ py: 1 }}>
            <Alert severity="info" sx={{ mb: 2, borderRadius: 1 }}>
              {t('accessRecovery.confirmOperation').replace('{count}', String(selectedIds.size))}
            </Alert>
            <Box sx={{ maxHeight: 200, overflowY: 'auto' }}>
              {selectedUsers.map((user) => (
                <Typography key={user.id} variant="body2" sx={{ py: 0.25 }}>
                  • {user.displayName || user.username} ({user.email ?? '—'})
                </Typography>
              ))}
            </Box>
            {operationError && (
              <Alert severity="error" sx={{ mt: 2, borderRadius: 1 }}>{operationError}</Alert>
            )}
          </Box>
        );

      case 'result':
        return (
          <Box sx={{ py: 1 }}>
            <Box sx={{ textAlign: 'center', mb: 2 }}>
              <CheckIcon sx={{ fontSize: 48, color: 'success.main' }} />
              <Typography variant="h6" sx={{ fontWeight: 600, mt: 1 }}>
                {t('accessRecovery.operationComplete')}
              </Typography>
            </Box>

            {resultItems.length > 0 && (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 600 }}>{t('accessRecovery.tableName')}</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>{t('accessRecovery.tableTemporaryPassword')}</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>{t('accessRecovery.tableActions')}</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {resultItems.map((item) => (
                      <TableRow key={item.userId}>
                        <TableCell>{item.username}</TableCell>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontFamily: 'monospace', fontWeight: 600, letterSpacing: '0.05em' }}>
                            {item.temporaryPassword}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Tooltip title="Copy">
                            <IconButton size="small" onClick={() => copyToClipboard(item.temporaryPassword)}>
                              <CopyIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Box>
        );
    }
  };

  const stepLabels = hasConfigureStep
    ? [t('accessRecovery.wizardSelect'), t('accessRecovery.wizardConfigure'), t('accessRecovery.wizardConfirm'), t('accessRecovery.wizardResult')]
    : [t('accessRecovery.wizardSelect'), t('accessRecovery.wizardConfirm'), t('accessRecovery.wizardResult')];

  const currentStepIndex = hasConfigureStep
    ? (step === 'select' ? 0 : step === 'configure' ? 1 : step === 'confirm' ? 2 : 3)
    : (step === 'select' ? 0 : step === 'confirm' ? 1 : 2);

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ fontWeight: 600 }}>{title}</DialogTitle>
      <DialogContent dividers>
        <Stack direction="row" spacing={0.5} sx={{ mb: 2 }}>
          {stepLabels.map((_label, i) => (
            <Box
              key={i}
              sx={{
                flex: 1,
                height: 4,
                borderRadius: 2,
                bgcolor: i <= currentStepIndex ? 'primary.main' : 'divider',
                transition: 'background-color 0.3s',
              }}
            />
          ))}
        </Stack>
        <Typography variant="caption" color="text.secondary" sx={{ mb: 2, display: 'block' }}>
          {t('accessRecovery.stepInfo')
            .replace('{current}', String(currentStepIndex + 1))
            .replace('{total}', String(stepLabels.length))}: {stepLabels[currentStepIndex]}
        </Typography>

        {renderStepContent()}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2, justifyContent: 'space-between' }}>
        <Box>
          {step !== 'select' && step !== 'result' && (
            <Button onClick={handleBack} startIcon={<BackIcon />} disabled={isPending}>
              {t('accessRecovery.wizardBack')}
            </Button>
          )}
        </Box>
        <Box>
          <Button onClick={handleClose} disabled={isPending} sx={{ mr: 1 }}>
            {step === 'result' ? t('common.close') : t('common.cancel')}
          </Button>
          {(step === 'select' || step === 'configure') && (
            <Button variant="contained" onClick={handleNext} disabled={!canProceed || isPending} endIcon={<ForwardIcon />}>
              {t('accessRecovery.wizardNext')}
            </Button>
          )}
          {step === 'confirm' && (
            <Button variant="contained" color="primary" onClick={handleSubmit} disabled={isPending}>
              {isPending ? <CircularProgress size={20} color="inherit" /> : t('accessRecovery.wizardExecute')}
            </Button>
          )}
        </Box>
      </DialogActions>
    </Dialog>
  );
};

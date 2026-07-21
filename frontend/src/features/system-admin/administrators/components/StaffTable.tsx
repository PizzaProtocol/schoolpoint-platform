import React, { useState } from 'react';
import {
  Avatar, Box, Chip, IconButton, Menu, MenuItem, Skeleton, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Typography, ListItemIcon, ListItemText, Divider,
} from '@mui/material';
import {
  MoreVert as MoreVertIcon,
  LockReset as ResetPasswordIcon,
  Block as BlockIcon,
  LockOpen as UnlockIcon,
  PersonOff as RemoveIcon,
} from '@mui/icons-material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import type { Role } from '../../../../shared/types/rbac';
import { useFormatDate } from '../../../../shared/hooks/useFormatDate';
import { getRoleMetadata } from '../../../../shared/rbac/utils/getRoleMetadata';
import type { StaffSummary, StaffStatus } from '../types/staff.types';
import { getUserDisplayName, getUserInitials } from '../../../../shared/utils/userHelpers';

const STATUS_BADGE: Record<StaffStatus, string> = {
  ACTIVE: '#2e7d32',
  SUSPENDED: '#ed6c02',
  LOCKED: '#d32f2f',
};

interface StaffTableProps {
  items: StaffSummary[] | undefined;
  isLoading: boolean;
  onResetPassword: (item: StaffSummary) => void;
  onLock: (item: StaffSummary) => void;
  onUnlock: (item: StaffSummary) => void;
  onRemove: (item: StaffSummary) => void;
}

export const StaffTable: React.FC<StaffTableProps> = ({
  items, isLoading, onResetPassword, onLock, onUnlock, onRemove,
}) => {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const [menuAnchor, setMenuAnchor] = useState<{ el: HTMLElement; item: StaffSummary } | null>(null);

  if (isLoading) {
    return (
      <Box sx={{ p: 2 }}>
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} variant="rounded" height={56} sx={{ mb: 1, borderRadius: 1 }} />
        ))}
      </Box>
    );
  }

  if (!items || items.length === 0) return null;

  const handleAction = (action: (item: StaffSummary) => void) => {
    if (menuAnchor) {
      action(menuAnchor.item);
      setMenuAnchor(null);
    }
  };

  return (
    <TableContainer>
      <Table>
        <TableHead>
          <TableRow>
            <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', minWidth: 220 }}>
              {t('staff.tableName')}
            </TableCell>
            <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', minWidth: 130 }}>
              {t('staff.tableRole')}
            </TableCell>
            <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', minWidth: 90 }}>
              {t('staff.tableStatus')}
            </TableCell>
            <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', minWidth: 160 }}>
              {t('staff.tableSecurity')}
            </TableCell>
            <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', minWidth: 200 }}>
              {t('staff.tableEmail')}
            </TableCell>
            <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', minWidth: 130 }}>
              {t('staff.tableLastLogin')}
            </TableCell>
            <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', minWidth: 130 }}>
              {t('staff.tableAssignedAt')}
            </TableCell>
            <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', minWidth: 60 }}>
              {t('staff.tableActions')}
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {items.map((item) => {
            const badgeColor = STATUS_BADGE[item.status] ?? '#9e9e9e';
            const roleKey = item.role ? getRoleMetadata(item.role as Role).translationKey : null;
            const displayName = getUserDisplayName(item);

            const initials = getUserInitials(item) || '?';
            return (
              <TableRow key={item.id} hover>
                <TableCell>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                    <Avatar sx={{ width: 36, height: 36, fontSize: '0.875rem', fontWeight: 600, backgroundColor: 'action.selected', color: 'text.primary' }}>
                      {initials}
                    </Avatar>
                    <Box>
                      <Typography variant="body2" sx={{ fontWeight: 500 }}>
                        {displayName || t('staff.noName')}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {item.username ?? '—'}
                      </Typography>
                    </Box>
                  </Box>
                </TableCell>
                <TableCell>
                  {roleKey ? (
                    <Chip size="small" label={t(roleKey as 'roles.STUDENT')} variant="outlined" sx={{ borderRadius: 1, fontWeight: 500, height: 22, fontSize: '0.7rem' }} />
                  ) : (
                    <Typography variant="body2" color="text.disabled">—</Typography>
                  )}
                </TableCell>
                <TableCell>
                  <Box sx={{ display: 'inline-flex', px: 1, py: 0.25, borderRadius: 1, fontSize: '0.75rem', fontWeight: 600, bgcolor: `${badgeColor}1F`, color: badgeColor }}>
                    {item.status === 'ACTIVE' ? t('staff.filterActive') : item.status === 'LOCKED' ? t('staff.filterLocked') : item.status === 'SUSPENDED' ? t('staff.filterSuspended') : item.status}
                  </Box>
                </TableCell>
                <TableCell>
                  {item.passwordChangeRequired === true ? (
                    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, px: 1, py: 0.25, borderRadius: 1, fontSize: '0.75rem', fontWeight: 600, bgcolor: '#ed6c021A', color: '#ed6c02' }}>
                      <span>⚠</span>
                      <span>{t('staff.passwordRequired')}</span>
                    </Box>
                  ) : (
                    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, px: 1, py: 0.25, borderRadius: 1, fontSize: '0.75rem', fontWeight: 600, bgcolor: '#2e7d321A', color: '#2e7d32' }}>
                      <span>✓</span>
                      <span>{t('staff.passwordChanged')}</span>
                    </Box>
                  )}
                </TableCell>
                <TableCell>
                  <Typography variant="body2" color="text.secondary" noWrap>
                    {item.email ?? <Typography variant="body2" color="text.disabled" component="span">{t('staff.noEmail')}</Typography>}
                  </Typography>
                </TableCell>
                <TableCell>
                  <Typography variant="body2" color="text.secondary" noWrap>
                    {item.lastLoginAt ? formatDate(item.lastLoginAt) : <Typography variant="body2" color="text.disabled" component="span">{t('staff.noLogin')}</Typography>}
                  </Typography>
                </TableCell>
                <TableCell>
                  <Typography variant="body2" color="text.secondary" noWrap>
                    {item.createdAt ? formatDate(item.createdAt) : '—'}
                  </Typography>
                </TableCell>
                <TableCell>
                  <IconButton
                    size="small"
                    onClick={(e) => setMenuAnchor({ el: e.currentTarget, item })}
                  >
                    <MoreVertIcon fontSize="small" />
                  </IconButton>
                  <Menu
                    anchorEl={menuAnchor?.el}
                    open={menuAnchor !== null && menuAnchor.item.id === item.id}
                    onClose={() => setMenuAnchor(null)}
                    transformOrigin={{ horizontal: 'right', vertical: 'top' }}
                    anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
                    slotProps={{ paper: { sx: { minWidth: 200, borderRadius: 2, mt: 0.5 } } }}
                  >
                    <MenuItem onClick={() => handleAction(onResetPassword)} dense>
                      <ListItemIcon><ResetPasswordIcon fontSize="small" /></ListItemIcon>
                      <ListItemText>{t('staff.actionResetPassword')}</ListItemText>
                    </MenuItem>
                    <Divider />
                    {item.status === 'ACTIVE' ? (
                      <MenuItem onClick={() => handleAction(onLock)} dense>
                        <ListItemIcon><BlockIcon fontSize="small" /></ListItemIcon>
                        <ListItemText>{t('staff.actionLock')}</ListItemText>
                      </MenuItem>
                    ) : (
                      <MenuItem onClick={() => handleAction(onUnlock)} dense>
                        <ListItemIcon><UnlockIcon fontSize="small" /></ListItemIcon>
                        <ListItemText>{t('staff.actionUnlock')}</ListItemText>
                      </MenuItem>
                    )}
                    <MenuItem onClick={() => handleAction(onRemove)} dense>
                      <ListItemIcon><RemoveIcon fontSize="small" /></ListItemIcon>
                      <ListItemText>{t('staff.actionRemove')}</ListItemText>
                    </MenuItem>
                  </Menu>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
};

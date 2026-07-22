import React, { useState } from 'react';
import {
  Avatar, Box, Chip, Divider, IconButton, ListItemIcon, ListItemText,
  Menu, MenuItem, Paper, Table, TableBody, TableCell,
  TableHead, TableRow, Typography,
} from '@mui/material';
import {
  MoreVert as MoreVertIcon,
  Visibility as ViewIcon,
  Edit as EditIcon,
  Lock as LockIcon,
  LockOpen as UnlockIcon,
  Delete as DeleteIcon,
  DeleteForever as DeleteForeverIcon,
  Password as ResetPasswordIcon,
} from '@mui/icons-material';
import type { UserListItem, UserAction } from '../types/users.types';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { useFormatDate } from '../../../shared/hooks/useFormatDate';
import { getRoleMetadata } from '../../../shared/rbac/utils/getRoleMetadata';
import { StatusBadge } from '../../../shared/design-system/components/RoleBadge';
import { getUserDisplayName, getUserInitials } from '../../../shared/utils/userHelpers';

const R = { inner: 2, chip: '6px' };

interface UsersTableProps {
  users: UserListItem[];
  onAction: (action: UserAction) => void;
  isSystemAdmin?: boolean;
}

const ROLE_COLORS: Record<string, string> = {
  SYSTEM_ADMIN: '#F97316',
  ADMINISTRATOR: '#3B82F6',
  CONTENT_MANAGER: '#8B5CF6',
  TEACHER: '#22C55E',
  STUDENT: '#06B6D4',
  PARENT: '#F59E0B',
};

function getRoleColor(role: string): string {
  return ROLE_COLORS[role] ?? '#64748B';
}

export const UsersTable: React.FC<UsersTableProps> = ({ users, onAction, isSystemAdmin = false }) => {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const [menuAnchor, setMenuAnchor] = useState<{ el: HTMLElement; userId: number } | null>(null);

  return (
    <Box sx={{ mt: 2 }}>
      <Paper sx={{ borderRadius: R.inner, border: 1, borderColor: 'divider', overflow: 'hidden' }}>
        <Box sx={{ px: 3, py: 2.5, borderBottom: 1, borderColor: 'divider', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Box>
            <Typography variant="h6" sx={{ fontWeight: 600, fontSize: '1rem' }}>
              {t('users.usersSection')}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {users.length} {t('users.total').toLowerCase()}
            </Typography>
          </Box>
        </Box>

        {users.length === 0 ? (
          <Box sx={{ p: 4, textAlign: 'center', color: 'text.disabled' }}>
            <Typography>{t('users.noResults')}</Typography>
          </Box>
        ) : (
          <Box sx={{ overflowX: 'auto' }}>
            <Table stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    {t('users.table.user')}
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    {t('users.username')}
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    {t('users.email')}
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    {t('users.role')}
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    {t('users.status')}
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    {t('users.table.created')}
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    {t('users.table.lastLogin')}
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }} align="right">
                    {t('users.table.actions')}
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {users.map((user) => {
                  const displayName = getUserDisplayName(user);
                  const roleLabelKey = getRoleMetadata(user.role).translationKey;
                  const roleColor = getRoleColor(user.role);

                  return (
                    <TableRow
                      key={user.id}
                      hover
                      sx={{ '&:hover': { backgroundColor: 'action.hover' } }}
                    >
                      <TableCell>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                          <Avatar sx={{ width: 36, height: 36, fontSize: '0.875rem', fontWeight: 600, bgcolor: `${roleColor}1F`, color: roleColor }}>
                            {getUserInitials(user) || '?'}
                          </Avatar>
                          <Typography variant="body2" sx={{ fontWeight: 500, whiteSpace: 'nowrap' }}>
                            {displayName}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" sx={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>
                          {user.username}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" color="text.secondary" noWrap>
                          {user.email ?? '—'}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          label={t(roleLabelKey as 'roles.STUDENT')}
                          variant="outlined"
                          sx={{ borderRadius: R.chip, fontWeight: 600, height: 22, fontSize: '0.65rem', borderColor: `${roleColor}40`, color: roleColor, bgcolor: `${roleColor}0C` }}
                        />
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={user.status} sx={{ borderRadius: R.chip, height: 22, fontSize: '0.65rem', fontWeight: 600 }} />
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" color="text.secondary" noWrap>{formatDate(user.createdAt)}</Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" color="text.secondary" noWrap>{formatDate(user.lastLoginAt)}</Typography>
                      </TableCell>
                      <TableCell align="right">
                        <IconButton
                          size="small"
                          onClick={(e) => setMenuAnchor({ el: e.currentTarget, userId: user.id })}
                          sx={{ width: 28, height: 28, borderRadius: R.chip, color: 'text.disabled', '&:hover': { bgcolor: 'action.hover', color: 'text.secondary' } }}
                        >
                          <MoreVertIcon sx={{ fontSize: 18 }} />
                        </IconButton>
                        <Menu
                          anchorEl={menuAnchor?.el}
                          open={menuAnchor !== null && menuAnchor.userId === user.id}
                          onClose={() => setMenuAnchor(null)}
                          transformOrigin={{ horizontal: 'right', vertical: 'top' }}
                          anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
                          slotProps={{ paper: { sx: { minWidth: 200, borderRadius: R.inner, mt: 0.5 } } }}
                        >
                          <MenuItem onClick={() => { const action = { type: 'VIEW' as const, userId: user.id, username: user.username }; console.log('[TRACE] UsersTable before onAction', action); setMenuAnchor(null); onAction(action); console.log('[TRACE] UsersTable after onAction'); }} dense>
                            <ListItemIcon><ViewIcon sx={{ fontSize: 18 }} /></ListItemIcon>
                            <ListItemText>{t('users.actions.view')}</ListItemText>
                          </MenuItem>
                          <MenuItem onClick={() => { setMenuAnchor(null); onAction({ type: 'EDIT', userId: user.id, username: user.username }); }} dense>
                            <ListItemIcon><EditIcon sx={{ fontSize: 18 }} /></ListItemIcon>
                            <ListItemText>{t('users.actions.edit')}</ListItemText>
                          </MenuItem>
                          <Divider />
                          {user.status === 'BLOCKED' ? (
                            <MenuItem onClick={() => { setMenuAnchor(null); onAction({ type: 'UNLOCK', userId: user.id, username: user.username }); }} dense>
                              <ListItemIcon><UnlockIcon sx={{ fontSize: 18 }} /></ListItemIcon>
                              <ListItemText>{t('users.actions.unlock')}</ListItemText>
                            </MenuItem>
                          ) : (
                            <MenuItem onClick={() => { setMenuAnchor(null); onAction({ type: 'LOCK', userId: user.id, username: user.username }); }} dense>
                              <ListItemIcon><LockIcon sx={{ fontSize: 18 }} /></ListItemIcon>
                              <ListItemText>{t('users.actions.lock')}</ListItemText>
                            </MenuItem>
                          )}
                          <MenuItem onClick={() => { setMenuAnchor(null); onAction({ type: 'RESET_PASSWORD', userId: user.id, username: user.username }); }} dense>
                            <ListItemIcon><ResetPasswordIcon sx={{ fontSize: 18 }} /></ListItemIcon>
                            <ListItemText>{t('users.actions.resetPassword')}</ListItemText>
                          </MenuItem>
                          <Divider />
                          {user.status !== 'DELETED' && (
                            <MenuItem onClick={() => { setMenuAnchor(null); onAction({ type: 'DELETE', userId: user.id, username: user.username }); }} dense sx={{ color: 'error.main' }}>
                              <ListItemIcon sx={{ color: 'error.main' }}><DeleteIcon sx={{ fontSize: 18 }} /></ListItemIcon>
                              <ListItemText>{t('users.actions.delete')}</ListItemText>
                            </MenuItem>
                          )}
                          {user.status === 'DELETED' && (
                            <>
                            <MenuItem onClick={() => { setMenuAnchor(null); onAction({ type: 'RESTORE', userId: user.id, username: user.username }); }} dense>
                              <ListItemIcon><UnlockIcon sx={{ fontSize: 18 }} /></ListItemIcon>
                              <ListItemText>{t('users.actions.restore')}</ListItemText>
                            </MenuItem>
                            {isSystemAdmin && (
                            <MenuItem onClick={() => { setMenuAnchor(null); onAction({ type: 'HARD_DELETE', userId: user.id, username: user.username }); }} dense sx={{ color: 'error.main' }} aria-label={t('users.hardDelete.menuItem')}>
                              <ListItemIcon sx={{ color: 'error.main' }}><DeleteForeverIcon sx={{ fontSize: 18 }} /></ListItemIcon>
                              <ListItemText>{t('users.hardDelete.menuItem')}</ListItemText>
                            </MenuItem>
                            )}
                            </>
                          )}
                        </Menu>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Box>
        )}
      </Paper>
    </Box>
  );
};

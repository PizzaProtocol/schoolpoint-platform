import React from 'react';
import {
  Box, IconButton, Skeleton, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow,
} from '@mui/material';
import {
  Visibility as ViewIcon,
  History as HistoryIcon,
  Block as BlockIcon,
  LockOpen as UnlockIcon,
  PersonOff as RemoveIcon,
} from '@mui/icons-material';
import { useTranslation, type TranslationKeys } from '../../../../shared/i18n/useTranslation';
import type { AdministratorSummary, AdministratorStatus } from '../types/administrators.types';

const STATUS_BADGE: Record<AdministratorStatus, string> = {
  ACTIVE: '#2e7d32',
  SUSPENDED: '#ed6c02',
  LOCKED: '#d32f2f',
};

interface TableProps {
  items: AdministratorSummary[] | undefined;
  isLoading: boolean;
  canManage: boolean;
  onView: (id: number) => void;
  onHistory: (id: number) => void;
  onRemove: (id: number, name: string) => void;
  onLock: (id: number, name: string) => void;
  onUnlock: (id: number, name: string) => void;
}

export const AdministratorTable: React.FC<TableProps> = ({
  items, isLoading, canManage, onView, onHistory, onRemove, onLock, onUnlock,
}) => {
  const { t } = useTranslation();

  if (isLoading) {
    return (
      <Box sx={{ p: 2 }}>
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} variant="rounded" height={48} sx={{ mb: 1, borderRadius: 1 }} />
        ))}
      </Box>
    );
  }

  if (!items || items.length === 0) {
    return null;
  }

  const col = (key: TranslationKeys) => (
    <TableCell sx={{ fontWeight: 600, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
      {t(key)}
    </TableCell>
  );

  return (
    <TableContainer>
      <Table>
        <TableHead>
          <TableRow>
            {col('administrators.tableName')}
            {col('administrators.tableEmail')}
            {col('administrators.tableStatus')}
            {col('administrators.tableAssignedAt')}
            {col('administrators.tableLastLogin')}
            {col('administrators.tableAssignedBy')}
            {col('administrators.tableActions')}
          </TableRow>
        </TableHead>
        <TableBody>
          {items.map((admin) => {
            const badgeColor = STATUS_BADGE[admin.status] ?? '#9e9e9e';
            return (
              <TableRow key={admin.id} hover sx={{ '&:last-child td': { borderBottom: 'none' } }}>
                <TableCell>{admin.firstName} {admin.lastName}</TableCell>
                <TableCell>{admin.email}</TableCell>
                <TableCell>
                  <Box
                    sx={{
                      display: 'inline-flex', px: 1, py: 0.25, borderRadius: 1,
                      fontSize: '0.75rem', fontWeight: 600,
                      bgcolor: `${badgeColor}1F`, color: badgeColor,
                      border: `1px solid ${badgeColor}33`,
                    }}
                  >
                    {t(`administrators.filter${admin.status}` as TranslationKeys)}
                  </Box>
                </TableCell>
                <TableCell>{admin.assignedAt}</TableCell>
                <TableCell>{admin.lastLogin ?? '—'}</TableCell>
                <TableCell>{admin.assignedBy}</TableCell>
                <TableCell>
                  <Box sx={{ display: 'flex', gap: 0.25 }}>
                    <IconButton size="small" onClick={() => onView(admin.id)} title={t('administrators.actionView' as TranslationKeys)}><ViewIcon fontSize="small" /></IconButton>
                    <IconButton size="small" onClick={() => onHistory(admin.id)} title={t('administrators.actionHistory' as TranslationKeys)}><HistoryIcon fontSize="small" /></IconButton>
                    {canManage && (
                      <>
                        <IconButton size="small" onClick={() => onRemove(admin.id, `${admin.firstName} ${admin.lastName}`)} title={t('administrators.actionRemove' as TranslationKeys)}><RemoveIcon fontSize="small" /></IconButton>
                        {admin.status === 'ACTIVE' ? (
                          <IconButton size="small" onClick={() => onLock(admin.id, `${admin.firstName} ${admin.lastName}`)} title={t('administrators.actionLock' as TranslationKeys)}><BlockIcon fontSize="small" /></IconButton>
                        ) : (
                          <IconButton size="small" onClick={() => onUnlock(admin.id, `${admin.firstName} ${admin.lastName}`)} title={t('administrators.actionUnlock' as TranslationKeys)}><UnlockIcon fontSize="small" /></IconButton>
                        )}
                      </>
                    )}
                  </Box>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
};

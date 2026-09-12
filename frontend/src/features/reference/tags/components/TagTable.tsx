import React from 'react';
import {
  Box, IconButton, Skeleton, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Tooltip, Typography, Chip,
} from '@mui/material';
import { Delete as DeleteIcon } from '@mui/icons-material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { usePermissions, PermissionCode } from '../../../../shared/rbac';
import type { Tag } from '../types/tag';

interface TagTableProps {
  items: Tag[] | undefined;
  isLoading: boolean;
  onDelete: (item: Tag) => void;
}

export const TagTable: React.FC<TagTableProps> = ({ items, isLoading, onDelete }) => {
  const { t } = useTranslation();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission(PermissionCode.TAG_MANAGE);

  if (isLoading) {
    return (
      <Box sx={{ p: 2 }}>
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} variant="rounded" height={48} sx={{ mb: 1, borderRadius: 1 }} />
        ))}
      </Box>
    );
  }

  return (
    <TableContainer>
      <Table>
        <TableHead>
          <TableRow>
            <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', minWidth: 200 }}>
              {t('tags.colName')}
            </TableCell>
            <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', minWidth: 100 }}>
              {t('tags.colColor')}
            </TableCell>
            {canManage && (
              <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', minWidth: 80 }}>
                {t('tags.colActions')}
              </TableCell>
            )}
          </TableRow>
        </TableHead>
        <TableBody>
          {items?.map((item) => (
            <TableRow key={item.id} hover>
              <TableCell>
                <Typography variant="body2" sx={{ fontWeight: 500 }}>{item.name}</Typography>
              </TableCell>
              <TableCell>
                {item.color ? (
                  <Chip
                    label={item.color}
                    size="small"
                    sx={{
                      backgroundColor: item.color,
                      color: '#fff',
                      height: 24,
                      minWidth: 60,
                    }}
                  />
                ) : (
                  <Typography variant="body2" color="text.secondary">—</Typography>
                )}
              </TableCell>
              {canManage && (
                <TableCell>
                  <Tooltip title={t('tags.deleteButton')}>
                    <IconButton size="small" onClick={() => onDelete(item)}>
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
};

import React from 'react';
import {
  Box,
  IconButton,
  Pagination,
  Skeleton,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  Visibility as ViewIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
} from '@mui/icons-material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { GradeLevelStatusChip } from './GradeLevelStatusChip';
import type { GradeLevelResponse } from '../types/gradeLevel';

interface GradeLevelTableProps {
  items: GradeLevelResponse[] | undefined;
  isLoading: boolean;
  totalPages: number;
  currentPage: number;
  onPageChange: (page: number) => void;
  onView: (item: GradeLevelResponse) => void;
  onEdit: (item: GradeLevelResponse) => void;
  onDelete: (item: GradeLevelResponse) => void;
  onToggleActive: (item: GradeLevelResponse) => void;
}

export const GradeLevelTable: React.FC<GradeLevelTableProps> = ({
  items, isLoading, totalPages, currentPage,
  onPageChange, onView, onEdit, onDelete, onToggleActive,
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

  return (
    <Box>
      <TableContainer>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', minWidth: 120 }}>
                {t('gradeLevels.columns.code')}
              </TableCell>
              <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', minWidth: 200 }}>
                {t('gradeLevels.columns.name')}
              </TableCell>
              <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', minWidth: 180 }}>
                {t('gradeLevels.columns.educationSystem')}
              </TableCell>
              <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', minWidth: 80 }}>
                {t('gradeLevels.columns.sortOrder')}
              </TableCell>
              <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', minWidth: 100 }}>
                {t('gradeLevels.columns.status')}
              </TableCell>
              <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', minWidth: 130 }}>
                {t('gradeLevels.columns.actions')}
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {items && items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} align="center" sx={{ py: 4 }}>
                  <Typography variant="body2" color="text.secondary">
                    {t('gradeLevels.table.noData')}
                  </Typography>
                </TableCell>
              </TableRow>
            ) : (
              items?.map((item) => (
                <TableRow key={item.id} hover>
                  <TableCell>
                    <Typography variant="body2" sx={{ fontWeight: 500, fontFamily: 'monospace' }}>
                      {item.code}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                      {item.name}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" color="text.secondary">
                      {item.educationSystem.name}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" color="text.secondary">
                      {item.sortOrder}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <GradeLevelStatusChip active={item.isActive} />
                  </TableCell>
                  <TableCell>
                    <Box sx={{ display: 'flex', gap: 0.25, alignItems: 'center' }}>
                      <Tooltip title={item.isActive ? t('gradeLevels.buttons.deactivate') : t('gradeLevels.buttons.activate')}>
                        <Switch
                          size="small"
                          checked={item.isActive}
                          onChange={() => onToggleActive(item)}
                        />
                      </Tooltip>
                      <Tooltip title={t('gradeLevels.buttons.view')}>
                        <IconButton size="small" onClick={() => onView(item)}>
                          <ViewIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title={t('gradeLevels.buttons.edit')}>
                        <IconButton size="small" onClick={() => onEdit(item)}>
                          <EditIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title={t('gradeLevels.buttons.delete')}>
                        <IconButton size="small" onClick={() => onDelete(item)}>
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </Box>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {totalPages > 1 && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
          <Pagination
            count={totalPages}
            page={currentPage}
            onChange={(_, page) => onPageChange(page)}
            color="primary"
            shape="rounded"
            size="small"
          />
        </Box>
      )}
    </Box>
  );
};

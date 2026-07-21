import React from 'react';
import {
  Box, IconButton, Pagination, Skeleton, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Tooltip, Typography,
} from '@mui/material';
import { Visibility as ViewIcon, Edit as EditIcon, Delete as DeleteIcon } from '@mui/icons-material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { SubjectTypeStatusChip } from './SubjectTypeStatusChip';
import type { SubjectType } from '../types/subjectType';

interface SubjectTypeTableProps {
  items: SubjectType[] | undefined;
  isLoading: boolean;
  totalPages: number;
  currentPage: number;
  onPageChange: (page: number) => void;
  onView: (item: SubjectType) => void;
  onEdit: (item: SubjectType) => void;
  onDelete: (item: SubjectType) => void;
}

export const SubjectTypeTable: React.FC<SubjectTypeTableProps> = ({
  items, isLoading, totalPages, currentPage,
  onPageChange, onView, onEdit, onDelete,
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
              <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', minWidth: 200 }}>{t('subjectTypes.colName')}</TableCell>
              <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', minWidth: 80 }}>{t('subjectTypes.colSortOrder')}</TableCell>
              <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', minWidth: 100 }}>{t('subjectTypes.colStatus')}</TableCell>
              <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', minWidth: 130 }}>{t('subjectTypes.colActions')}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {items?.map((item) => (
              <TableRow key={item.id} hover>
                <TableCell><Typography variant="body2" sx={{ fontWeight: 500 }}>{item.name}</Typography></TableCell>
                <TableCell><Typography variant="body2" color="text.secondary">{item.sortOrder}</Typography></TableCell>
                <TableCell><SubjectTypeStatusChip active={item.active} /></TableCell>
                <TableCell>
                  <Box sx={{ display: 'flex', gap: 0.25 }}>
                    <Tooltip title={t('subjectTypes.viewButton')}><IconButton size="small" onClick={() => onView(item)}><ViewIcon fontSize="small" /></IconButton></Tooltip>
                    <Tooltip title={t('subjectTypes.editButton')}><IconButton size="small" onClick={() => onEdit(item)}><EditIcon fontSize="small" /></IconButton></Tooltip>
                    <Tooltip title={t('subjectTypes.deleteButton')}><IconButton size="small" onClick={() => onDelete(item)}><DeleteIcon fontSize="small" /></IconButton></Tooltip>
                  </Box>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      {totalPages > 1 && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
          <Pagination count={totalPages} page={currentPage} onChange={(_, page) => onPageChange(page)} color="primary" shape="rounded" size="small" />
        </Box>
      )}
    </Box>
  );
};

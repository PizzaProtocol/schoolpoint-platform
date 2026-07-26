import React from 'react';
import {
  Box,
  IconButton,
  Pagination,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';
import { Delete as DeleteIcon, Edit as EditIcon } from '@mui/icons-material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { EmptyState, LoadingState } from '../../../../shared/design-system';
import type { GradeSubjectResponse } from '../types/curriculum';

interface ColumnConfig {
  key: string;
  label: string;
  minWidth?: number;
  align?: 'left' | 'center' | 'right';
  render: (entry: GradeSubjectResponse) => React.ReactNode;
}

const headerCellSx = {
  fontWeight: 700,
  fontSize: '0.75rem',
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
} as const;

interface CurriculumTableProps {
  items: GradeSubjectResponse[];
  isLoading: boolean;
  totalPages: number;
  currentPage: number;
  onPageChange: (page: number) => void;
  onEdit: (entry: GradeSubjectResponse) => void;
  onDelete: (id: number) => void;
}

export const CurriculumTable: React.FC<CurriculumTableProps> = ({
  items,
  isLoading,
  totalPages,
  currentPage,
  onPageChange,
  onEdit,
  onDelete,
}) => {
  const { t } = useTranslation();

  const columns: ColumnConfig[] = [
    {
      key: 'grade',
      label: t('curriculum.colGrade'),
      minWidth: 160,
      render: (entry) => (
        <Typography variant="body2" sx={{ fontWeight: 500 }}>
          {entry.gradeName}
        </Typography>
      ),
    },
    {
      key: 'subject',
      label: t('curriculum.colSubject'),
      minWidth: 200,
      render: (entry) => (
        <Typography variant="body2" color="text.secondary">
          {entry.subjectName}
        </Typography>
      ),
    },
    {
      key: 'sortOrder',
      label: t('curriculum.colSortOrder'),
      minWidth: 80,
      render: (entry) => (
        <Typography variant="body2" color="text.secondary">
          {entry.sortOrder}
        </Typography>
      ),
    },
    {
      key: 'actions',
      label: t('curriculum.colActions'),
      minWidth: 100,
      align: 'right',
      render: (entry) => (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 0.5 }}>
          <Tooltip title={t('common.edit')}>
            <IconButton size="small" onClick={() => onEdit(entry)}>
              <EditIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title={t('common.delete')}>
            <IconButton size="small" onClick={() => onDelete(entry.id)}>
              <DeleteIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      ),
    },
  ];

  if (isLoading) {
    return <LoadingState label={t('common.loading')} />;
  }

  if (items.length === 0) {
    return <EmptyState title={t('curriculum.emptyTitle')} description={t('curriculum.emptyDescription')} />;
  }

  return (
    <Box>
      <TableContainer>
        <Table>
          <TableHead>
            <TableRow>
              {columns.map((col) => (
                <TableCell
                  key={col.key}
                  sx={{ ...headerCellSx, minWidth: col.minWidth }}
                  align={col.align ?? 'left'}
                >
                  {col.label}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {items.map((entry) => (
              <TableRow key={entry.id} hover>
                {columns.map((col) => (
                  <TableCell key={col.key} align={col.align ?? 'left'}>
                    {col.render(entry)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {totalPages > 1 && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
          <Pagination
            count={totalPages}
            page={currentPage + 1}
            onChange={(_, page) => onPageChange(page - 1)}
            color="primary"
            shape="rounded"
            size="small"
          />
        </Box>
      )}
    </Box>
  );
};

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
import { SubjectStatusChip } from './SubjectStatusChip';
import type { Subject } from '../types/subject';

interface SubjectTableProps {
  items: Subject[] | undefined;
  isLoading: boolean;
  totalPages: number;
  currentPage: number;
  onPageChange: (page: number) => void;
  onView: (subject: Subject) => void;
  onEdit: (subject: Subject) => void;
  onDelete: (subject: Subject) => void;
  onToggleActive: (subject: Subject) => void;
}

export const SubjectTable: React.FC<SubjectTableProps> = ({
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
              <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', minWidth: 200 }}>
                {t('subjects.colName')}
              </TableCell>
              <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', minWidth: 130 }}>
                {t('subjects.colCategory')}
              </TableCell>
              <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', minWidth: 150 }}>
                {t('subjects.colLearningArea')}
              </TableCell>
              <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', minWidth: 80 }}>
                {t('subjects.colSortOrder')}
              </TableCell>
              <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', minWidth: 100 }}>
                {t('subjects.colStatus')}
              </TableCell>
              <TableCell sx={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', minWidth: 130 }}>
                {t('subjects.colActions')}
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {items?.map((subject) => (
              <TableRow key={subject.id} hover>
                <TableCell>
                  <Typography variant="body2" sx={{ fontWeight: 500 }}>
                    {subject.name}
                  </Typography>
                </TableCell>
                <TableCell>
                  <Typography variant="body2" color="text.secondary">
                    {subject.typeName}
                  </Typography>
                </TableCell>
                <TableCell>
                  <Typography variant="body2" color="text.secondary">
                    {subject.learningAreaName ?? '—'}
                  </Typography>
                </TableCell>
                <TableCell>
                  <Typography variant="body2" color="text.secondary">
                    {subject.sortOrder}
                  </Typography>
                </TableCell>
                <TableCell>
                  <SubjectStatusChip active={subject.active} />
                </TableCell>
                <TableCell>
                  <Box sx={{ display: 'flex', gap: 0.25, alignItems: 'center' }}>
                    <Tooltip title={subject.active ? t('subjects.deactivateButton') : t('subjects.activateButton')}>
                      <Switch
                        size="small"
                        checked={subject.active}
                        onChange={() => onToggleActive(subject)}
                      />
                    </Tooltip>
                    <Tooltip title={t('subjects.viewButton')}>
                      <IconButton size="small" onClick={() => onView(subject)}>
                        <ViewIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title={t('subjects.editButton')}>
                      <IconButton size="small" onClick={() => onEdit(subject)}>
                        <EditIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title={t('subjects.deleteButton')}>
                      <IconButton size="small" onClick={() => onDelete(subject)}>
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </Box>
                </TableCell>
              </TableRow>
            ))}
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

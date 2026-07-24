import React from 'react';
import {
  Box, IconButton, Skeleton, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Tooltip, Typography,
} from '@mui/material';
import { Visibility as ViewIcon } from '@mui/icons-material';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { EducationSystemStatusChip } from './EducationSystemStatusChip';
import type { EducationSystem } from '../types/educationSystem';

const SKELETON_ROWS = 5;

const headerCellSx = {
  fontWeight: 700,
  fontSize: '0.75rem',
  textTransform: 'uppercase' as const,
};

interface EducationSystemTableProps {
  items: EducationSystem[] | undefined;
  isLoading: boolean;
  onView: (item: EducationSystem) => void;
}

export const EducationSystemTable: React.FC<EducationSystemTableProps> = ({
  items, isLoading, onView,
}) => {
  const { t } = useTranslation();

  if (isLoading) {
    return (
      <Box sx={{ p: 2 }}>
        {Array.from({ length: SKELETON_ROWS }).map((_, i) => (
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
              <TableCell sx={{ ...headerCellSx, minWidth: 120 }}>
                {t('educationSystems.colCode')}
              </TableCell>
              <TableCell sx={{ ...headerCellSx, minWidth: 200 }}>
                {t('educationSystems.colName')}
              </TableCell>
              <TableCell sx={{ ...headerCellSx, minWidth: 250 }}>
                {t('educationSystems.colDescription')}
              </TableCell>
              <TableCell sx={{ ...headerCellSx, minWidth: 100 }}>
                {t('educationSystems.colStatus')}
              </TableCell>
              <TableCell sx={{ ...headerCellSx, minWidth: 80 }}>
                {t('educationSystems.colActions')}
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {items?.map((item) => (
              <TableRow key={item.id} hover>
                <TableCell>
                  <Typography variant="body2" sx={{ fontWeight: 500 }}>
                    {item.code}
                  </Typography>
                </TableCell>
                <TableCell>
                  <Typography variant="body2">
                    {item.name}
                  </Typography>
                </TableCell>
                <TableCell>
                  <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                  >
                    {item.description ?? '—'}
                  </Typography>
                </TableCell>
                <TableCell>
                  <EducationSystemStatusChip active={item.active} />
                </TableCell>
                <TableCell>
                  <Tooltip title={t('educationSystems.viewButton')}>
                    <IconButton size="small" onClick={() => onView(item)}>
                      <ViewIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </TableCell>
              </TableRow>
            ))}
            {items?.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} align="center" sx={{ py: 4 }}>
                  <Typography variant="body2" color="text.secondary">
                    {t('educationSystems.empty')}
                  </Typography>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
};

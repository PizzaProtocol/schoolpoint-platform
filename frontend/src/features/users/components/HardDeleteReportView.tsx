import React from 'react';
import {
  Box, Chip, Table, TableBody, TableCell, TableHead, TableRow, Typography,
} from '@mui/material';
import {
  CheckCircle as CheckCircleIcon,
  RemoveCircleOutline as RemoveCircleIcon,
} from '@mui/icons-material';
import type { HardDeleteReport } from '../types/users.types';
import { useTranslation } from '../../../shared/i18n/useTranslation';

interface HardDeleteReportViewProps {
  report: HardDeleteReport;
}

const handlerNameKeyMap: Record<string, string> = {
  Settings: 'users.hardDelete.handlerSettings',
  Preference: 'users.hardDelete.handlerPreference',
  PermissionAssignment: 'users.hardDelete.handlerPermissionAssignment',
  StatusHistory: 'users.hardDelete.handlerStatusHistory',
  StudentProfile: 'users.hardDelete.handlerStudentProfile',
  TeacherProfile: 'users.hardDelete.handlerTeacherProfile',
};

const formatDuration = (duration: string): string => {
  if (!duration) return '—';
  const match = /^PT(\d+(?:\.\d+)?)S$/.exec(duration);
  if (match) {
    const seconds = parseFloat(match[1]);
    if (seconds < 1) {
      return `${Math.round(seconds * 1000)} ms`;
    }
    return `${seconds.toFixed(2)} s`;
  }
  return duration;
};

export const HardDeleteReportView: React.FC<HardDeleteReportViewProps> = ({ report }) => {
  const { t } = useTranslation();

  return (
    <Box>
      <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5, textTransform: 'uppercase', letterSpacing: '0.05em', fontSize: '0.75rem', color: 'text.secondary' }}>
        {t('users.hardDelete.willBeDeletedLabel')}
      </Typography>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell sx={{ fontWeight: 600, fontSize: '0.75rem', color: 'text.secondary', borderBottom: '1px solid', borderColor: 'divider', pl: 0 }}>
              {t('users.hardDelete.entity')}
            </TableCell>
            <TableCell sx={{ fontWeight: 600, fontSize: '0.75rem', color: 'text.secondary', borderBottom: '1px solid', borderColor: 'divider' }} align="right">
              {t('users.hardDelete.rows')}
            </TableCell>
            <TableCell sx={{ fontWeight: 600, fontSize: '0.75rem', color: 'text.secondary', borderBottom: '1px solid', borderColor: 'divider' }} align="right">
              {t('users.hardDelete.time')}
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {report.handlers.map((h) => {
            const nameKey = handlerNameKeyMap[h.handler];
            const label = nameKey ? t(nameKey as 'users.hardDelete.handlerSettings') : h.handler;
            return (
              <TableRow key={h.handler}>
                <TableCell sx={{ borderBottom: '1px solid', borderColor: 'divider', pl: 0 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    {h.deletedRows > 0 ? (
                      <CheckCircleIcon sx={{ fontSize: 16, color: 'success.main' }} />
                    ) : (
                      <RemoveCircleIcon sx={{ fontSize: 16, color: 'text.disabled' }} />
                    )}
                    <Typography variant="body2" sx={{ fontWeight: 500, fontSize: '0.8125rem' }}>
                      {label}
                    </Typography>
                  </Box>
                </TableCell>
                <TableCell align="right" sx={{ borderBottom: '1px solid', borderColor: 'divider' }}>
                  <Chip
                    size="small"
                    label={h.deletedRows}
                    variant="outlined"
                    sx={{
                      borderRadius: 1,
                      fontWeight: 600,
                      height: 22,
                      fontSize: '0.7rem',
                      minWidth: 32,
                      color: h.deletedRows > 0 ? 'success.main' : 'text.disabled',
                      borderColor: h.deletedRows > 0 ? 'success.main' : 'divider',
                    }}
                  />
                </TableCell>
                <TableCell align="right" sx={{ borderBottom: '1px solid', borderColor: 'divider' }}>
                  <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.7rem', fontFamily: 'monospace' }}>
                    {formatDuration(h.executionTime)}
                  </Typography>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <Box sx={{ mt: 2, pt: 1.5, borderTop: '1px solid', borderColor: 'divider', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="body2" sx={{ fontWeight: 600, fontSize: '0.8125rem', color: 'text.secondary' }}>
          {t('users.hardDelete.totalRows')}
        </Typography>
        <Chip
          label={t('users.hardDelete.records', { count: report.totalRows })}
          color={report.totalRows > 0 ? 'warning' : 'default'}
          size="small"
          sx={{ borderRadius: 1, fontWeight: 700, fontSize: '0.75rem' }}
        />
      </Box>
    </Box>
  );
};

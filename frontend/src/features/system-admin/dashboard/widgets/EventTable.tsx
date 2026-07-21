import React from 'react';
import {
  Box,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  Chip,
  Skeleton,
} from '@mui/material';
import { motion } from 'framer-motion';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import type { TranslationKeys } from '../../../../shared/i18n/useTranslation';
import type { CriticalEvent, Severity } from '../types/dashboard.types';
import { useLanguage } from '../../../../app/providers/LanguageProvider';

const SEVERITY_KEY: Record<Severity, TranslationKeys> = {
  CRITICAL: 'systemAdminDashboard.severityCritical' as TranslationKeys,
  HIGH: 'systemAdminDashboard.severityHigh' as TranslationKeys,
  MEDIUM: 'systemAdminDashboard.severityMedium' as TranslationKeys,
  LOW: 'systemAdminDashboard.severityLow' as TranslationKeys,
};

const SEVERITY_COLOR: Record<Severity, 'error' | 'warning' | 'info' | 'default'> = {
  CRITICAL: 'error',
  HIGH: 'warning',
  MEDIUM: 'info',
  LOW: 'default',
};

interface EventTableProps {
  events: CriticalEvent[];
}

export const EventTable: React.FC<EventTableProps> = ({ events }) => {
  const { t } = useTranslation();
  const { language } = useLanguage();

  const formatTimestamp = (ts: string): string => {
    const d = new Date(ts);
    return d.toLocaleDateString(language.toLowerCase(), {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <TableContainer>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>{t('systemAdminDashboard.eventTimestamp' as TranslationKeys)}</TableCell>
            <TableCell>{t('systemAdminDashboard.eventSeverity' as TranslationKeys)}</TableCell>
            <TableCell>{t('systemAdminDashboard.eventComponent' as TranslationKeys)}</TableCell>
            <TableCell>{t('systemAdminDashboard.eventDescription' as TranslationKeys)}</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {events.map((event, index) => (
            <TableRow
              key={event.id}
              component={motion.tr}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.2, delay: index * 0.03 }}
              sx={{
                '&:last-child td': { borderBottom: 0 },
                '&:hover': { bgcolor: 'action.hover' },
              }}
            >
              <TableCell sx={{ whiteSpace: 'nowrap', fontSize: '13px' }}>
                {formatTimestamp(event.timestamp)}
              </TableCell>
              <TableCell>
                <Chip
                  label={t(SEVERITY_KEY[event.severity])}
                  color={SEVERITY_COLOR[event.severity] === 'default' ? undefined : SEVERITY_COLOR[event.severity]}
                  size="small"
                  variant="outlined"
                  sx={{
                    fontWeight: 600,
                    fontSize: 10,
                    height: 20,
                    minWidth: 60,
                  }}
                />
              </TableCell>
              <TableCell>
                <Typography variant="body2" sx={{ fontWeight: 500 }}>
                  {event.component}
                </Typography>
              </TableCell>
              <TableCell>
                <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 320 }}>
                  {event.description}
                </Typography>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
};

export const TableSkeleton: React.FC = () => (
  <Box sx={{ p: 1 }}>
    {Array.from({ length: 5 }).map((_, i) => (
      <Box
        key={i}
        sx={{
          display: 'flex',
          gap: 2,
          py: 1.5,
          borderBottom: i < 4 ? '1px solid' : 'none',
          borderColor: 'divider',
        }}
      >
        <Skeleton variant="text" width={100} height={16} />
        <Skeleton variant="rounded" width={70} height={20} sx={{ borderRadius: '12px' }} />
        <Skeleton variant="text" width={80} height={16} />
        <Skeleton variant="text" width={200} height={16} sx={{ flex: 1 }} />
      </Box>
    ))}
  </Box>
);

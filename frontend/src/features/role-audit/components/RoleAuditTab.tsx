import React, { useState, useCallback } from 'react';
import { Alert, Box, Button, Pagination, Paper, Stack, Typography } from '@mui/material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { useRoleAudit } from '../hooks/useRoleAudit';
import { RoleAuditFilters } from './RoleAuditFilters';
import { RoleAuditTimeline } from './RoleAuditTimeline';
import { RoleAuditEmptyState } from './RoleAuditEmptyState';
import { RoleAuditSkeleton } from './RoleAuditSkeleton';
import type { RoleAuditSearchRequest } from '../types/roleAudit.types';

interface RoleAuditTabProps {
  roleCode: string;
}

export const RoleAuditTab: React.FC<RoleAuditTabProps> = ({ roleCode }) => {
  const { t } = useTranslation();
  const [filters, setFilters] = useState<RoleAuditSearchRequest>({
    page: 1,
    size: 10,
    sortBy: 'occurredAt',
    sortOrder: 'desc',
  });
  const [showFilters, setShowFilters] = useState(false);

  const { data, isLoading, isError, refetch } = useRoleAudit(roleCode, filters);

  const rows = data?.content ?? [];
  const totalPages = data?.totalPages ?? 0;
  const totalElements = data?.totalElements ?? 0;
  const currentPage = (data?.number ?? 0) + 1;

  const handlePageChange = useCallback((_: unknown, page: number) => {
    setFilters((prev) => ({ ...prev, page }));
  }, []);

  const handleApplyFilters = useCallback((newFilters: RoleAuditSearchRequest) => {
    setFilters(newFilters);
    setShowFilters(false);
  }, []);

  const handleResetFilters = useCallback(() => {
    setFilters({ page: 1, size: 10, sortBy: 'occurredAt', sortOrder: 'desc' });
    setShowFilters(false);
  }, []);

  return (
    <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
      {/* Filter bar */}
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', p: 2, borderBottom: 1, borderColor: 'divider' }}>
        <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.8rem' }}>
          {totalElements > 0
            ? t('roleAudit.pageOf')
                .replace('{current}', String(currentPage))
                .replace('{total}', String(totalPages))
                .replace('{totalElements}', String(totalElements))
            : ''}
        </Typography>
        <Button
          size="small"
          variant={showFilters ? 'contained' : 'outlined'}
          onClick={() => setShowFilters(!showFilters)}
          sx={{ fontSize: '0.75rem' }}
        >
          {t('roleAudit.filters')}
        </Button>
      </Box>

      {/* Filters panel */}
      {showFilters && (
        <RoleAuditFilters
          filters={filters}
          onApply={handleApplyFilters}
          onReset={handleResetFilters}
        />
      )}

      {/* Error state */}
      {isError && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => refetch()}>
              {t('roleAudit.retry')}
            </Button>
          }
          sx={{ m: 2, borderRadius: 2 }}
        >
          {t('roleAudit.loadFailed')}
        </Alert>
      )}

      {/* Content */}
      <Box sx={{ p: 2, minHeight: 120 }}>
        {isLoading ? (
          <RoleAuditSkeleton />
        ) : rows.length === 0 && !isError ? (
          <RoleAuditEmptyState />
        ) : (
          <RoleAuditTimeline events={rows} contextMode="role" />
        )}
      </Box>

      {/* Pagination */}
      {totalPages > 1 && !isLoading && (
        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ px: 2, pb: 2 }}>
          <Typography variant="caption" color="text.secondary">
            {t('roleAudit.pageOf')
              .replace('{current}', String(currentPage))
              .replace('{total}', String(totalPages))
              .replace('{totalElements}', String(totalElements))}
          </Typography>
          <Pagination
            count={totalPages}
            page={currentPage}
            onChange={handlePageChange}
            color="primary"
            shape="rounded"
            size="small"
          />
        </Stack>
      )}
    </Paper>
  );
};

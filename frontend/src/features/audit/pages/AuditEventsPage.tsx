import React, { useState, useCallback } from 'react';
import {
  Alert, Box, Button, Chip, Grid, Stack, Typography,
} from '@mui/material';
import { FilterList as FilterIcon } from '@mui/icons-material';
import { useQuery } from '@tanstack/react-query';
import { auditApi } from '../api/audit.api';
import { auditAnalyticsApi } from '../api/auditAnalytics.api';
import { AuditActivityChart } from '../components/AuditActivityChart';
import type { AuditEventDto } from '../api/models/AuditEventDto';
import type { AuditSearchRequest } from '../api/models/AuditSearchRequest';
import { DEFAULT_AUDIT_PAGE_SIZE } from '../config/defaults';
import { getResultColor } from '../config/colors';
import { AuditTable } from '../components/table/AuditTable';
import { AuditTableFilters } from '../components/table/AuditTableFilters';
import { AuditEventDrawer } from '../components/AuditEventDrawer';
import { PageHeader } from '../../../shared/design-system';
import { useTranslation } from '../../../shared/i18n/useTranslation';

const AUDIT_RESULTS = ['SUCCESS', 'FAILURE', 'WARNING'] as const;
type AuditResult = (typeof AUDIT_RESULTS)[number];

const RESULT_LABEL_KEYS: Record<AuditResult, string> = {
  SUCCESS: 'audit.successResult',
  FAILURE: 'audit.failureResult',
  WARNING: 'audit.warningResult',
};

export const AuditEventsPage: React.FC = () => {
  const { t } = useTranslation();
  const [filters, setFilters] = useState<AuditSearchRequest>({
    page: 1,
    size: DEFAULT_AUDIT_PAGE_SIZE,
    sortBy: 'occurredAt',
    sortOrder: 'desc',
  });
  const [selectedEvent, setSelectedEvent] = useState<AuditEventDto | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [draft, setDraft] = useState<AuditSearchRequest>({});

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['audit', filters],
    queryFn: () => auditApi.search(filters),
    placeholderData: (prev) => prev,
  });

  const rows = data?.content ?? [];
  const totalElements = data?.totalElements ?? 0;
  const currentPage = (data?.number ?? 0) + 1;

  const { data: stats } = useQuery({
    queryKey: ['auditStats', filters.dateFrom, filters.dateTo],
    queryFn: () => auditAnalyticsApi.getStatistics(filters.dateFrom, filters.dateTo),
    placeholderData: (prev) => prev,
  });

  const handleApply = useCallback(
    () => setFilters({ ...draft, page: 1, sortBy: filters.sortBy, sortOrder: filters.sortOrder }),
    [draft, filters.sortBy, filters.sortOrder],
  );
  const setResultFilter = (result: AuditResult | null) =>
    setFilters((f) => ({ ...f, result, page: 1 }));

  return (
    <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      <PageHeader
        eyebrow={t('audit.eyebrow')}
        title={t('audit.title')}
        subtitle={t('audit.subtitle')}
        actions={
          <Stack direction="row" spacing={1}>
            <Button
              size="small"
              variant="outlined"
              href={`/api/v1/admin/audit/export/csv?${new URLSearchParams(
                Object.fromEntries(
                  Object.entries(filters).filter(([, v]) => v != null).map(([k, v]) => [k, String(v)])
                )
              ).toString()}`}
            >
              {t('audit.exportCsv')}
            </Button>
            <Button
              size="small"
              variant="outlined"
              href={`/api/v1/admin/audit/export/json?${new URLSearchParams(
                Object.fromEntries(
                  Object.entries(filters).filter(([, v]) => v != null).map(([k, v]) => [k, String(v)])
                )
              ).toString()}`}
            >
              {t('audit.exportJson')}
            </Button>
          </Stack>
        }
      />

      <Grid container spacing={1.5}>
        {[
          { label: t('audit.statTotal'), value: stats?.total ?? totalElements, color: 'text.primary' },
          { label: t('audit.statSuccessful'), value: stats?.success ?? '-', color: 'success.main' },
          { label: t('audit.statFailed'), value: (stats?.failure ?? 0) + (stats?.warning ?? 0), color: 'error.main' },
          { label: t('audit.statAuthentication'), value: stats?.authentication ?? '-', color: 'info.main' },
        ].map((stat) => (
          <Grid item xs={6} sm={3} md={2} key={stat.label}>
            <Box
              sx={{
                p: 1.5,
                borderRadius: 2,
                border: '1px solid',
                borderColor: 'divider',
                backgroundColor: 'background.paper',
              }}
            >
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{
                  fontWeight: 600,
                  fontSize: '0.6rem',
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  display: 'block',
                  mb: 0.25,
                }}
              >
                {stat.label}
              </Typography>
              <Typography
                variant="h6"
                sx={{ fontWeight: 700, color: stat.color, lineHeight: 1.2 }}
              >
                {stat.value}
              </Typography>
            </Box>
          </Grid>
        ))}
      </Grid>

      <AuditActivityChart dateFrom={filters.dateFrom} dateTo={filters.dateTo} />

      <Stack direction="row" spacing={0.5} alignItems="center" sx={{ flexWrap: 'wrap' }}>
        <Chip
          label={t('audit.all')}
          size="small"
          variant={!filters.result ? 'filled' : 'outlined'}
          color="primary"
          onClick={() => setResultFilter(null)}
          sx={{ fontWeight: 600, cursor: 'pointer' }}
        />
        {AUDIT_RESULTS.map((r) => (
          <Chip
            key={r}
            label={t(RESULT_LABEL_KEYS[r] as 'audit.successResult')}
            size="small"
            color={getResultColor(r)}
            variant={filters.result === r ? 'filled' : 'outlined'}
            onClick={() => setResultFilter(r)}
            sx={{ fontWeight: 600, cursor: 'pointer' }}
          />
        ))}
        <Button
          size="small"
          variant={showFilters ? 'contained' : 'outlined'}
          startIcon={<FilterIcon />}
          onClick={() => setShowFilters(!showFilters)}
          sx={{ ml: 'auto', fontSize: '0.75rem' }}
        >
          {t('audit.filters')}
        </Button>
      </Stack>

      {showFilters && (
        <AuditTableFilters
          filters={draft}
          onChange={setDraft}
          onReset={() => setDraft({})}
          onApply={handleApply}
        />
      )}

      {isError && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => refetch()}>
              {t('audit.retry')}
            </Button>
          }
          sx={{ borderRadius: 2 }}
        >
          {t('audit.loadFailed')}
        </Alert>
      )}

      <AuditTable
        events={rows as unknown as AuditEventDto[]}
        totalElements={totalElements}
        page={currentPage}
        pageSize={filters.size ?? DEFAULT_AUDIT_PAGE_SIZE}
        filters={filters}
        isLoading={isLoading}
        isError={isError}
        onPageChange={(page) => setFilters((f) => ({ ...f, page }))}
        onPageSizeChange={(size) => setFilters((f) => ({ ...f, size: size, page: 1 }))}
        onRefresh={() => refetch()}
        onEventClick={(event) => setSelectedEvent(event)}
        onFiltersChange={(f) => setFilters({ ...f, page: 1 })}
        showToolbar={false}
        showQuickFilters={true}
      />

      <AuditEventDrawer
        event={selectedEvent as AuditEventDto | null}
        onClose={() => setSelectedEvent(null)}
      />
    </Box>
  );
};

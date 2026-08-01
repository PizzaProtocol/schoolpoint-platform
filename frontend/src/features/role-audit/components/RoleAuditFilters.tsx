import React, { useState, useCallback } from 'react';
import {
  Box, Button, FormControl, Grid, InputLabel, MenuItem, Select, TextField,
} from '@mui/material';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { ROLE_AUDIT_EVENT_TYPES } from '../config/roleAuditLabels';
import type { RoleAuditEventType, RoleAuditSearchRequest } from '../types/roleAudit.types';
import type { AuditEventType } from '../../../shared/audit/generated/AuditEventType';
import { resolveEventLabel } from '../../audit/resolver/auditEventResolver';

interface RoleAuditFiltersProps {
  filters: RoleAuditSearchRequest;
  onApply: (filters: RoleAuditSearchRequest) => void;
  onReset: () => void;
}

export const RoleAuditFilters: React.FC<RoleAuditFiltersProps> = ({ filters, onApply, onReset }) => {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<RoleAuditSearchRequest>({ ...filters });

  const handleApply = useCallback(() => {
    onApply({ ...draft, page: 1 });
  }, [draft, onApply]);

  const handleReset = useCallback(() => {
    setDraft({});
    onReset();
  }, [onReset]);

  return (
    <Box sx={{ p: 2, borderRadius: 2, border: '1px solid', borderColor: 'divider', backgroundColor: 'background.paper' }}>
      <Grid container spacing={1.5} alignItems="flex-end">
        <Grid item xs={12} sm={6} md={3}>
          <TextField
            fullWidth
            size="small"
            label={t('roleAudit.searchPlaceholder')}
            value={draft.search ?? ''}
            onChange={(e) => setDraft({ ...draft, search: e.target.value || undefined })}
          />
        </Grid>
        <Grid item xs={6} sm={4} md={2}>
          <FormControl fullWidth size="small">
            <InputLabel>{t('roleAudit.filterEventType')}</InputLabel>
            <Select
              value={draft.eventType ?? ''}
              label={t('roleAudit.filterEventType')}
              onChange={(e) => setDraft({ ...draft, eventType: (e.target.value || null) as RoleAuditEventType | null })}
            >
              <MenuItem value="">{t('roleAudit.all')}</MenuItem>
              {ROLE_AUDIT_EVENT_TYPES.map((et) => (
                <MenuItem key={et} value={et}>{resolveEventLabel(t as (key: string) => string, et as unknown as AuditEventType)}</MenuItem>
              ))}
            </Select>
          </FormControl>
        </Grid>
        <Grid item xs={6} sm={4} md={2}>
          <FormControl fullWidth size="small">
            <InputLabel>{t('roleAudit.filterResult')}</InputLabel>
            <Select
              value={draft.result ?? ''}
              label={t('roleAudit.filterResult')}
              onChange={(e) => setDraft({ ...draft, result: (e.target.value || null) as 'SUCCESS' | 'FAILURE' | null })}
            >
              <MenuItem value="">{t('roleAudit.all')}</MenuItem>
              <MenuItem value="SUCCESS">{t('roleAudit.success')}</MenuItem>
              <MenuItem value="FAILURE">{t('roleAudit.failure')}</MenuItem>
            </Select>
          </FormControl>
        </Grid>
        <Grid item xs={6} sm={3} md={2}>
          <TextField
            fullWidth
            size="small"
            label={t('roleAudit.filterDateFrom')}
            type="date"
            value={draft.dateFrom ?? ''}
            onChange={(e) => setDraft({ ...draft, dateFrom: e.target.value || undefined })}
            slotProps={{ inputLabel: { shrink: true } }}
          />
        </Grid>
        <Grid item xs={6} sm={3} md={2}>
          <TextField
            fullWidth
            size="small"
            label={t('roleAudit.filterDateTo')}
            type="date"
            value={draft.dateTo ?? ''}
            onChange={(e) => setDraft({ ...draft, dateTo: e.target.value || undefined })}
            slotProps={{ inputLabel: { shrink: true } }}
          />
        </Grid>
        <Grid item xs={6} sm={3} md={1}>
          <Button fullWidth variant="contained" size="small" onClick={handleApply}>
            {t('roleAudit.apply')}
          </Button>
        </Grid>
        <Grid item xs={6} sm={3} md={1}>
          <Button fullWidth variant="text" size="small" onClick={handleReset}>
            {t('roleAudit.reset')}
          </Button>
        </Grid>
      </Grid>
    </Box>
  );
};

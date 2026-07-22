import React from 'react';
import {
  Box, FormControl, InputLabel, Select, MenuItem, TextField, Button, Stack,
} from '@mui/material';
import { AuditEventType } from '../../../../shared/audit/generated/AuditEventType';
import { AuditEventCategory } from '../../../../shared/audit/generated/AuditEventCategory';
import { RiskLevel } from '../../../../shared/audit/generated/RiskLevel';
import { ResourceType } from '../../../../shared/audit/generated/ResourceType';
import type { AuditSearchRequest } from '../../api/models/AuditSearchRequest';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { AUDIT_CATEGORY_CONFIG } from '../../../audit/config/categories';
import { RISK_LEVEL_CONFIG } from '../../../audit/config/riskLevels';
import { RESOURCE_CONFIG } from '../../../audit/config/resources';
import { AUDIT_EVENT_LABELS } from '../../../audit/i18n/generated/auditEventLabels';

interface AuditTableFiltersProps {
  filters: AuditSearchRequest;
  onChange: (filters: AuditSearchRequest) => void;
  onReset: () => void;
  onApply?: () => void;
}

export const AuditTableFilters: React.FC<AuditTableFiltersProps> = ({ filters, onChange, onReset, onApply }) => {
  const { t } = useTranslation();

  const update = (patch: Partial<AuditSearchRequest>) => {
    onChange({ ...filters, ...patch });
  };

  return (
    <Box sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
      <Stack spacing={2}>
        <Stack direction="row" spacing={2} flexWrap="wrap">
          <FormControl size="small" sx={{ minWidth: 160 }}>
            <InputLabel>{t('audit.filterCategory')}</InputLabel>
            <Select
              value={filters.category ?? ''}
              label={t('audit.filterCategory')}
              onChange={(e) => update({ category: (e.target.value || null) as AuditEventCategory | null })}
            >
              <MenuItem value="">{t('audit.all')}</MenuItem>
              {Object.values(AuditEventCategory).map((cat) => {
                const labelKey = AUDIT_CATEGORY_CONFIG[cat]?.labelKey;
                return (
                  <MenuItem key={cat} value={cat}>{labelKey ? t(labelKey as 'audit.categoryAuthentication') : cat}</MenuItem>
                );
              })}
            </Select>
          </FormControl>

          <FormControl size="small" sx={{ minWidth: 160 }}>
            <InputLabel>{t('audit.filterEventType')}</InputLabel>
            <Select
              value={filters.eventType ?? ''}
              label={t('audit.filterEventType')}
              onChange={(e) => update({ eventType: (e.target.value || null) as AuditEventType | null })}
            >
              <MenuItem value="">{t('audit.all')}</MenuItem>
              {Object.values(AuditEventType).map((type) => {
                const labelKey = AUDIT_EVENT_LABELS[type];
                return (
                  <MenuItem key={type} value={type}>{labelKey ? t(labelKey as 'audit.eventLoginSuccess') : type}</MenuItem>
                );
              })}
            </Select>
          </FormControl>

          <FormControl size="small" sx={{ minWidth: 130 }}>
            <InputLabel>{t('audit.riskLow' as 'audit.riskLow')}</InputLabel>
            <Select
              value={filters.riskLevel ?? ''}
              label={t('audit.riskLow' as 'audit.riskLow')}
              onChange={(e) => update({ riskLevel: (e.target.value || null) as RiskLevel | null })}
            >
              <MenuItem value="">{t('audit.all')}</MenuItem>
              {Object.values(RiskLevel).map((rl) => (
                <MenuItem key={rl} value={rl}>{t(RISK_LEVEL_CONFIG[rl].labelKey as 'audit.riskLow')}</MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl size="small" sx={{ minWidth: 140 }}>
            <InputLabel>{t('audit.filterResult')}</InputLabel>
            <Select
              value={filters.result ?? ''}
              label={t('audit.filterResult')}
              onChange={(e) => update({ result: (e.target.value || null) as 'SUCCESS' | 'FAILURE' | 'WARNING' | null })}
            >
              <MenuItem value="">{t('audit.all')}</MenuItem>
              <MenuItem value="SUCCESS">{t('audit.successResult')}</MenuItem>
              <MenuItem value="FAILURE">{t('audit.failureResult')}</MenuItem>
              <MenuItem value="WARNING">{t('audit.warningResult')}</MenuItem>
            </Select>
          </FormControl>

          <FormControl size="small" sx={{ minWidth: 140 }}>
            <InputLabel>{t('audit.filterTargetType')}</InputLabel>
            <Select
              value={filters.resourceType ?? ''}
              label={t('audit.filterTargetType')}
              onChange={(e) => update({ resourceType: (e.target.value || null) as ResourceType | null })}
            >
              <MenuItem value="">{t('audit.all')}</MenuItem>
              {Object.values(ResourceType).map((rt) => {
                const labelKey = RESOURCE_CONFIG[rt]?.labelKey;
                return (
                  <MenuItem key={rt} value={rt}>{labelKey ? t(labelKey as 'audit.targetTypeUser') : rt}</MenuItem>
                );
              })}
            </Select>
          </FormControl>
        </Stack>

        <Stack direction="row" spacing={2}>
          <TextField
            size="small"
            label={t('audit.filterSearch')}
            value={filters.search ?? ''}
            onChange={(e) => update({ search: e.target.value || undefined })}
            sx={{ minWidth: 200 }}
          />
          <TextField
            size="small"
            type="date"
            label={t('audit.filterDateFrom')}
            value={filters.dateFrom ?? ''}
            onChange={(e) => update({ dateFrom: e.target.value || undefined })}
            InputLabelProps={{ shrink: true }}
          />
          <TextField
            size="small"
            type="date"
            label={t('audit.filterDateTo')}
            value={filters.dateTo ?? ''}
            onChange={(e) => update({ dateTo: e.target.value || undefined })}
            InputLabelProps={{ shrink: true }}
          />
          <Button variant="outlined" size="small" onClick={onReset}>
            {t('audit.reset')}
          </Button>
          {onApply && (
            <Button variant="contained" size="small" onClick={onApply}>
              {t('audit.apply')}
            </Button>
          )}
        </Stack>
      </Stack>
    </Box>
  );
};

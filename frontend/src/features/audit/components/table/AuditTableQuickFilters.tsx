import React from 'react';
import { Stack, Chip } from '@mui/material';
import { AuditEventCategory } from '../../../../shared/audit/generated/AuditEventCategory';
import { RiskLevel } from '../../../../shared/audit/generated/RiskLevel';
import type { AuditSearchRequest } from '../../api/models/AuditSearchRequest';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import { AUDIT_CATEGORY_CONFIG } from '../../config/categories';

interface QuickFilter {
  labelKey: string;
  icon?: string;
  filter: Partial<AuditSearchRequest>;
}

const QUICK_FILTERS: QuickFilter[] = [
  {
    labelKey: 'audit.savedFilterSecurity',
    filter: { category: AuditEventCategory.SECURITY },
  },
  {
    labelKey: 'audit.categoryAuthentication',
    filter: { category: AuditEventCategory.AUTHENTICATION },
  },
  {
    labelKey: 'audit.categoryUserManagement',
    filter: { category: AuditEventCategory.USER_MANAGEMENT },
  },
  {
    labelKey: 'audit.categorySystem',
    filter: { category: AuditEventCategory.SYSTEM },
  },
  {
    labelKey: 'audit.failureResult',
    filter: { result: 'FAILURE' },
  },
  {
    labelKey: 'audit.savedFilterCritical',
    filter: { riskLevel: RiskLevel.CRITICAL },
  },
];

interface AuditTableQuickFiltersProps {
  currentFilters: AuditSearchRequest;
  onFilterChange: (filters: AuditSearchRequest) => void;
}

export const AuditTableQuickFilters: React.FC<AuditTableQuickFiltersProps> = ({
  currentFilters,
  onFilterChange,
}) => {
  const { t } = useTranslation();
  const isActive = (qf: QuickFilter): boolean => {
    return Object.entries(qf.filter).every(
      ([key, value]) => (currentFilters as Record<string, unknown>)[key] === value,
    );
  };

  return (
    <Stack direction="row" spacing={1} sx={{ px: 2, py: 1, flexWrap: 'wrap', gap: 0.5 }}>
      {QUICK_FILTERS.map((qf) => {
        const active = isActive(qf);
        const category = qf.filter.category
          ? AUDIT_CATEGORY_CONFIG[qf.filter.category as AuditEventCategory]
          : undefined;
        return (
          <Chip
            key={qf.labelKey}
            label={t(qf.labelKey as 'audit.savedFilterSecurity')}
            size="small"
            variant={active ? 'filled' : 'outlined'}
            color={active ? 'primary' : 'default'}
            sx={category ? { borderColor: `${category.color}66`, color: active ? undefined : category.color } : undefined}
            onClick={() => onFilterChange({ ...currentFilters, ...qf.filter })}
            onDelete={active ? () => onFilterChange({}) : undefined}
          />
        );
      })}
    </Stack>
  );
};

import React from 'react';
import { useTranslation } from '../../../../../shared/i18n/useTranslation';
import type { AuditEventCategory } from '../../../../../shared/audit/generated/AuditEventCategory';
import { AUDIT_CATEGORY_CONFIG } from '../../../config/categories';
import { EntityChip } from '../../../../../shared/components/EntityChip';

interface CategoryCellProps {
  category: AuditEventCategory;
}

export const CategoryCell: React.FC<CategoryCellProps> = ({ category }) => {
  const { t } = useTranslation();
  const config = AUDIT_CATEGORY_CONFIG[category];
  if (!config) return <EntityChip label={category} />;
  return (
    <EntityChip
      icon={config.icon}
      chipColor={config.color}
      label={t(config.labelKey as 'audit.categoryAuthentication')}
    />
  );
};

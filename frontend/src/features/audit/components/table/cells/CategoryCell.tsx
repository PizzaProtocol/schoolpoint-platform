import React from 'react';
import { useTranslation } from '../../../../../shared/i18n/useTranslation';
import type { AuditEventCategory } from '../../../../../shared/audit/generated/AuditEventCategory';
import { resolveCategoryDisplay } from '../../../resolver/auditCategoryResolver';
import { EntityChip } from '../../../../../shared/components/EntityChip';

interface CategoryCellProps {
  category: AuditEventCategory;
}

export const CategoryCell: React.FC<CategoryCellProps> = ({ category }) => {
  const { t } = useTranslation();
  const display = resolveCategoryDisplay(t, category);

  return (
    <EntityChip
      icon={display.icon}
      chipColor={display.color}
      label={display.label}
    />
  );
};

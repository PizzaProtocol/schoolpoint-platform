import type { AuditEventCategory } from '../../../shared/audit/generated/AuditEventCategory';
import type { MaterialSymbolName } from '../../../shared/design-system/components/MaterialSymbol';
import { AUDIT_CATEGORY_CONFIG } from '../config/categories';

export interface CategoryDisplayInfo {
  label: string;
  color: string;
  icon: MaterialSymbolName;
}

const ALL = 'audit.all';

export function resolveCategoryLabel(
  t: (key: string) => string,
  category: AuditEventCategory | null | undefined,
): string {
  if (!category) return t(ALL);
  const config = AUDIT_CATEGORY_CONFIG[category];
  if (!config) return category;
  return t(config.labelKey);
}

export function resolveCategoryColor(category: AuditEventCategory | null | undefined): string {
  if (!category) return '#6B7280';
  return AUDIT_CATEGORY_CONFIG[category]?.color ?? '#6B7280';
}

export function resolveCategoryIcon(category: AuditEventCategory | null | undefined): MaterialSymbolName {
  if (!category) return 'category';
  return AUDIT_CATEGORY_CONFIG[category]?.icon ?? 'category';
}

export function resolveCategoryDisplay(
  t: (key: string) => string,
  category: AuditEventCategory | null | undefined,
): CategoryDisplayInfo {
  return {
    label: resolveCategoryLabel(t, category),
    color: resolveCategoryColor(category),
    icon: resolveCategoryIcon(category),
  };
}

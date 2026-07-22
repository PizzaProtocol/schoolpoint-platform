import type { AuditEventCategory } from '../../../shared/audit/generated/AuditEventCategory';
import type { MaterialSymbolName } from '../../../shared/design-system/components/MaterialSymbol';

export interface CategoryConfig {
  icon: MaterialSymbolName;
  color: string;
  labelKey: string;
  order: number;
}

export const AUDIT_CATEGORY_CONFIG: Record<AuditEventCategory, CategoryConfig> = {
  AUTHENTICATION: { icon: 'login', color: '#3B82F6', labelKey: 'audit.categoryAuthentication', order: 1 },
  USER_MANAGEMENT: { icon: 'person', color: '#8B5CF6', labelKey: 'audit.categoryUserManagement', order: 2 },
  SECURITY: { icon: 'shield', color: '#EF4444', labelKey: 'audit.categorySecurity', order: 3 },
  CONTENT: { icon: 'menu_book', color: '#10B981', labelKey: 'audit.categoryContent', order: 4 },
  ASSESSMENT: { icon: 'quiz', color: '#F59E0B', labelKey: 'audit.categoryAssessment', order: 5 },
  GAMIFICATION: { icon: 'stars', color: '#EC4899', labelKey: 'audit.categoryGamification', order: 6 },
  ORGANIZATION: { icon: 'business', color: '#6366F1', labelKey: 'audit.categoryOrganization', order: 7 },
  SYSTEM: { icon: 'settings', color: '#6B7280', labelKey: 'audit.categorySystem', order: 8 },
  REFERENCE_DATA: { icon: 'database', color: '#14B8A6', labelKey: 'audit.categoryReferenceData', order: 9 },
};

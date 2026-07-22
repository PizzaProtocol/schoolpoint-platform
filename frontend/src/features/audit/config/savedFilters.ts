import type { MaterialSymbolName } from '../../../shared/design-system/components/MaterialSymbol';
import { AuditEventCategory } from '../../../shared/audit/generated/AuditEventCategory';
import { RiskLevel } from '../../../shared/audit/generated/RiskLevel';
import type { AuditSearchRequest } from '../api/models/AuditSearchRequest';

export interface SavedFilter {
  id: string;
  labelKey: string;
  icon: MaterialSymbolName;
  filter: Partial<AuditSearchRequest>;
}

export const SAVED_FILTERS: SavedFilter[] = [
  {
    id: 'security',
    labelKey: 'audit.savedFilterSecurity',
    icon: 'shield',
    filter: { category: AuditEventCategory.SECURITY },
  },
  {
    id: 'authentication',
    labelKey: 'audit.categoryAuthentication',
    icon: 'login',
    filter: { category: AuditEventCategory.AUTHENTICATION },
  },
  {
    id: 'user-management',
    labelKey: 'audit.categoryUserManagement',
    icon: 'person',
    filter: { category: AuditEventCategory.USER_MANAGEMENT },
  },
  {
    id: 'system',
    labelKey: 'audit.categorySystem',
    icon: 'settings',
    filter: { category: AuditEventCategory.SYSTEM },
  },
  {
    id: 'errors',
    labelKey: 'audit.failureResult',
    icon: 'error',
    filter: { result: 'FAILURE' },
  },
  {
    id: 'critical',
    labelKey: 'audit.savedFilterCritical',
    icon: 'critical',
    filter: { riskLevel: RiskLevel.CRITICAL },
  },
];

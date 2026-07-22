import type { AuditEventCategory } from '../../../shared/audit/generated/AuditEventCategory';
import type { RiskLevel } from '../../../shared/audit/generated/RiskLevel';
import { AUDIT_CATEGORY_CONFIG } from './categories';
import { RISK_LEVEL_CONFIG } from './riskLevels';

export function getCategoryColor(category: AuditEventCategory): string {
  return AUDIT_CATEGORY_CONFIG[category]?.color ?? '#6B7280';
}

export function getRiskColor(riskLevel: RiskLevel): string {
  return RISK_LEVEL_CONFIG[riskLevel]?.color ?? '#6B7280';
}

export const RESULT_COLORS: Record<string, 'success' | 'error' | 'warning'> = {
  SUCCESS: 'success',
  FAILURE: 'error',
  WARNING: 'warning',
};

export function getResultColor(result: string): 'success' | 'error' | 'warning' {
  return RESULT_COLORS[result] ?? 'warning';
}

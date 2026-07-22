import type { RiskLevel } from '../../../shared/audit/generated/RiskLevel';

export interface RiskLevelConfig {
  color: string;
  labelKey: string;
  order: number;
}

export const RISK_LEVEL_CONFIG: Record<RiskLevel, RiskLevelConfig> = {
  LOW: { color: '#9CA3AF', labelKey: 'audit.riskLow', order: 1 },
  MEDIUM: { color: '#3B82F6', labelKey: 'audit.riskMedium', order: 2 },
  HIGH: { color: '#F97316', labelKey: 'audit.riskHigh', order: 3 },
  CRITICAL: { color: '#EF4444', labelKey: 'audit.riskCritical', order: 4 },
};

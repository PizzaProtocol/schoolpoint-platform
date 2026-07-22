import React from 'react';
import { useTranslation } from '../../../../../shared/i18n/useTranslation';
import type { RiskLevel } from '../../../../../shared/audit/generated/RiskLevel';
import { RISK_LEVEL_CONFIG } from '../../../config/riskLevels';
import { EntityChip } from '../../../../../shared/components/EntityChip';

interface SeverityCellProps {
  riskLevel: RiskLevel;
}

export const SeverityCell: React.FC<SeverityCellProps> = ({ riskLevel }) => {
  const { t } = useTranslation();
  const config = RISK_LEVEL_CONFIG[riskLevel];
  if (!config) return <EntityChip label={riskLevel} chipColor="#6B7280" />;
  return <EntityChip label={t(config.labelKey as 'audit.riskLow')} chipColor={config.color} variant="outlined" />;
};

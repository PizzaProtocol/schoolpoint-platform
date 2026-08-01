import type { MaterialSymbolName } from '../../../shared/design-system/components/MaterialSymbol';
import type { AuditResult } from '../api/models/AuditEventDto';

export interface ResultDisplayInfo {
  label: string;
  icon: MaterialSymbolName;
  color: string;
}

export function resolveResultLabel(
  t: (key: string) => string,
  result: AuditResult | null | undefined,
): string {
  if (!result) return '\u2014';
  const key = `audit.${result.toLowerCase()}Result` as const;
  const label = t(key);
  return label !== key ? label : result;
}

export function resolveResultIcon(result: AuditResult | null | undefined): MaterialSymbolName {
  if (!result) return 'help';
  if (result === 'SUCCESS') return 'check_circle';
  if (result === 'FAILURE') return 'error';
  return 'warning';
}

export function resolveResultColor(result: AuditResult | null | undefined): string {
  if (!result) return '#6B7280';
  if (result === 'SUCCESS') return '#22C55E';
  if (result === 'FAILURE') return '#EF4444';
  return '#F59E0B';
}

export function resolveResultDisplay(
  t: (key: string) => string,
  result: AuditResult | null | undefined,
): ResultDisplayInfo {
  return {
    label: resolveResultLabel(t, result),
    icon: resolveResultIcon(result),
    color: resolveResultColor(result),
  };
}

import type { ResourceType } from '../../../shared/audit/generated/ResourceType';
import type { MaterialSymbolName } from '../../../shared/design-system/components/MaterialSymbol';
import { RESOURCE_CONFIG } from '../config/resources';

export interface ResourceDisplayInfo {
  label: string;
  icon: MaterialSymbolName;
}

const DASH = '\u2014';

export function resolveResourceLabel(
  t: (key: string) => string,
  resourceType: ResourceType | null | undefined,
): string {
  if (!resourceType) return DASH;
  const config = RESOURCE_CONFIG[resourceType];
  if (!config) return resourceType;
  return t(config.labelKey);
}

export function resolveResourceIcon(
  resourceType: ResourceType | null | undefined,
): MaterialSymbolName {
  if (!resourceType) return 'help';
  const config = RESOURCE_CONFIG[resourceType];
  if (!config) return 'help';
  return config.icon;
}

export function resolveResourceDisplay(
  t: (key: string) => string,
  resourceType: ResourceType | null | undefined,
): ResourceDisplayInfo {
  return {
    label: resolveResourceLabel(t, resourceType),
    icon: resolveResourceIcon(resourceType),
  };
}

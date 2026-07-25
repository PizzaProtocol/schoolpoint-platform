import { ROLE_METADATA } from '../constants/roleMetadata';
import type { Role } from '../../types/rbac';
import type { RoleMetadata } from '../types';

type RoleMetadataValue = (typeof ROLE_METADATA)[Role];

const DEFAULT_ROLE_METADATA: RoleMetadata = {
  translationKey: 'roles.UNKNOWN',
  descriptionKey: 'roles.UNKNOWN_desc',
  color: 'default',
  icon: 'help_outline',
  order: 0,
};

export function getRoleMetadata(role: Role): RoleMetadataValue {
  const meta = ROLE_METADATA[role];
  if (!meta) {
    if (import.meta.env.DEV) {
      console.warn(`[RBAC] Unknown role code: "${role}". Using default metadata. Add entry to ROLE_METADATA.`);
    }
    return DEFAULT_ROLE_METADATA as RoleMetadataValue;
  }
  return meta;
}

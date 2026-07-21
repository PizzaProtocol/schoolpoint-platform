import { ROLE_METADATA } from '../constants/roleMetadata';
import type { Role } from '../../types/rbac';

type RoleMetadataValue = (typeof ROLE_METADATA)[Role];

export function getRoleMetadata(role: Role): RoleMetadataValue {
  const meta = ROLE_METADATA[role];
  if (!meta) {
    if (import.meta.env.DEV) {
      console.error(`[RBAC] Unknown role code: "${role}". No metadata registered.`);
    }
    throw new Error(`Unknown role code: "${role}". Add entry to ROLE_METADATA.`);
  }
  return meta;
}

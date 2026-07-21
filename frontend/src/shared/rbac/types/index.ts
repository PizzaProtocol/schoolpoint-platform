import type { Role } from '../../types/rbac';

export type RoleColor =
  | 'primary'
  | 'secondary'
  | 'error'
  | 'warning'
  | 'success'
  | 'info'
  | 'default';

export interface RoleMetadata {
  translationKey: string;
  descriptionKey: string;
  color: RoleColor;
  icon: string;
  order: number;
}

export type RoleMetadataMap = Record<Role, RoleMetadata>;

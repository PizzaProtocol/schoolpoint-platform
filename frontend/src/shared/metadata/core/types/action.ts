import type { PermissionCode } from '../../../rbac';

export type ActionType = 'create' | 'edit' | 'view' | 'delete' | 'custom';
export type ActionLocation = 'toolbar' | 'row' | 'bulk' | 'detail';

export interface ActionMetadata {
  name: string;
  type: ActionType;
  label: string;
  icon?: string;
  location: ActionLocation[];
  permission?: PermissionCode;
  confirm?: boolean;
  confirmMessage?: string;
  disabled?: boolean;
  color?: 'primary' | 'secondary' | 'success' | 'error' | 'info' | 'warning';
  variant?: 'text' | 'outlined' | 'contained';
  order?: number;
  handler?: string;
  plugins?: Record<string, unknown>;
}

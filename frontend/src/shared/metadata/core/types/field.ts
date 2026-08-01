import type { PermissionCode } from '../../../rbac';
import type { CrudDialogMode } from '../../../crud/types';

export type FieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'decimal'
  | 'currency'
  | 'boolean'
  | 'date'
  | 'datetime'
  | 'time'
  | 'email'
  | 'phone'
  | 'url'
  | 'password'
  | 'select'
  | 'multiselect'
  | 'autocomplete'
  | 'reference'
  | 'tree'
  | 'json'
  | 'markdown'
  | 'richtext'
  | 'image'
  | 'file'
  | 'avatar'
  | 'color'
  | 'icon'
  | 'status';

export interface ValidationRules {
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  regex?: string;
  email?: boolean;
  phone?: boolean;
  url?: boolean;
  custom?: string;
  message?: string;
}

export interface FieldPermissions {
  visibleIf?: string;
  editableIf?: string;
  readonlyIf?: string;
  requiredIf?: string;
  disabledIf?: string;
  view?: PermissionCode;
  edit?: PermissionCode;
}

export interface FieldCondition {
  field: string;
  operator: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'nin' | 'empty' | 'notEmpty';
  value: unknown;
}

export interface SelectOption {
  value: string | number | boolean;
  label: string;
  color?: string;
  icon?: string;
}

export interface FieldMetadata {
  id: string;
  name: string;
  type: FieldType;
  label: string;
  description?: string;
  placeholder?: string;
  defaultValue?: unknown;
  nullable?: boolean;
  required?: boolean;
  unique?: boolean;
  searchable?: boolean;
  sortable?: boolean;
  filterable?: boolean;
  editable?: boolean;
  visible?: boolean;
  readonly?: boolean;
  hidden?: boolean | ((mode: CrudDialogMode) => boolean);
  width?: string | number;
  group?: string;
  tab?: string;
  section?: string;
  order?: number;

  validation?: ValidationRules;
  permissions?: FieldPermissions;
  conditions?: FieldCondition[];

  renderer?: string;
  editor?: string;
  filterRenderer?: string;

  options?: SelectOption[];

  relation?: string;
  referenceEntity?: string;
  referenceField?: string;

  maxLength?: number;
  minLength?: number;
  multiline?: boolean;
  rows?: number;
  min?: number;
  max?: number;
  decimal?: number;
  prefix?: string;
  suffix?: string;
  accept?: string;

  plugins?: Record<string, unknown>;
}

import type { z } from 'zod';
import type { PermissionCode } from '../../rbac';

export type CrudDialogMode = 'create' | 'edit' | 'view';

export interface CrudColumn<TEntity> {
  id: string;
  headerKey: string;
  accessor: (item: TEntity) => React.ReactNode;
  width?: string | number;
  sortable?: boolean;
  visible?: boolean;
}

export type CrudFormFieldType =
  | 'text'
  | 'number'
  | 'textarea'
  | 'switch'
  | 'select'
  | 'autocomplete'
  | 'date';

export interface CrudFormField {
  name: string;
  type: CrudFormFieldType;
  labelKey: string;
  required?: boolean;
  schema?: z.ZodTypeAny;
  defaultValue?: unknown;
  disabled?: boolean | ((mode: CrudDialogMode) => boolean);
  hidden?: boolean | ((mode: CrudDialogMode) => boolean);
  showIn?: CrudDialogMode[];
  options?: { value: string | number | boolean; label: string }[];
  multiline?: boolean;
  rows?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  placeholderKey?: string;
  section?: string;
}

export interface CrudPermissions {
  view?: PermissionCode;
  create?: PermissionCode;
  update?: PermissionCode;
  delete?: PermissionCode;
}

export interface CrudMessages {
  createSuccess: string;
  updateSuccess: string;
  deleteSuccess: string;
  errorGeneric: string;
  deleteInUse: string;
  deleteTitle: string;
  deleteConfirm: string;
  deleteButton: string;
  errorLoad: string;
  emptyTitle: string;
  emptyDescription: string;
  searchPlaceholder: string;
  filterActive: string;
  statusActive: string;
  statusInactive: string;
  filterAll: string;
  createButton: string;
  saveButton: string;
  createTitle: string;
  editTitle: string;
  viewTitle: string;
  title: string;
  description: string;
}

export interface CrudDefaultFilters {
  search?: string;
  active?: boolean | null;
  page: number;
  size: number;
}

export interface CrudListResponse<TEntity> {
  content: TEntity[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
}

export interface EntityConfig<
  TEntity extends { id: number },
  TFilters extends Record<string, unknown> = CrudDefaultFilters,
> {
  domain: string;
  endpoint: string;
  queryKey: string[];
  columns: CrudColumn<TEntity>[];
  formFields: CrudFormField[];
  permissions?: CrudPermissions;
  pageSize?: number;
  name: (item: TEntity) => string;
  messages: (t: (key: string) => string) => CrudMessages;
  buildFilters?: (
    search: string | undefined,
    active: boolean | undefined | null,
    page: number,
    size: number,
  ) => TFilters;
  plugins?: string[];
}

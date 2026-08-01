import type { FieldMetadata } from './field';
import type { RelationMetadata } from './relation';
import type { LayoutMetadata } from './layout';
import type { ActionMetadata } from './action';
import type { PermissionCode } from '../../../rbac';

export interface ApiConfig {
  endpoint: string;
  queryKey: string[];
  methods?: {
    list?: string;
    getById?: string;
    create?: string;
    update?: string;
    patch?: string;
    delete?: string;
  };
}

export interface SearchConfig {
  enabled: boolean;
  fields?: string[];
  placeholder?: string;
  minLength?: number;
  debounceMs?: number;
  mode?: 'client' | 'server';
}

export interface SortingConfig {
  enabled: boolean;
  defaultField?: string;
  defaultDirection?: 'asc' | 'desc';
  serverSide?: boolean;
}

export interface PaginationConfig {
  enabled?: boolean;
  defaultPageSize?: number;
  pageSizeOptions?: number[];
  serverSide?: boolean;
}

export interface ExportConfig {
  enabled: boolean;
  formats?: ('csv' | 'xlsx' | 'pdf')[];
  maxRows?: number;
}

export interface ImportConfig {
  enabled: boolean;
  formats?: ('csv' | 'xlsx')[];
  maxFileSize?: number;
  template?: boolean;
}

export interface AuditConfig {
  enabled: boolean;
  fields?: string[];
  events?: ('create' | 'update' | 'delete' | 'view')[];
}

export interface ApprovalConfig {
  enabled: boolean;
  workflow?: string;
  requiredFor?: ('create' | 'update' | 'delete')[];
}

export interface EntityPermissions {
  view?: PermissionCode;
  create?: PermissionCode;
  update?: PermissionCode;
  delete?: PermissionCode;
}

export interface EntityMetadata {
  name: string;
  displayName: string;
  pluralName: string;
  icon?: string;
  description?: string;
  tags?: string[];

  api: ApiConfig;

  fields: FieldMetadata[];
  relations?: RelationMetadata[];
  layout?: LayoutMetadata;
  actions?: ActionMetadata[];

  permissions?: EntityPermissions;
  search?: SearchConfig;
  sorting?: SortingConfig;
  pagination?: PaginationConfig;

  export?: ExportConfig;
  import?: ImportConfig;
  audit?: AuditConfig;
  approval?: ApprovalConfig;

  plugins?: string[];
  pluginConfigs?: Record<string, Record<string, unknown>>;

  documentation?: {
    description?: string;
    examples?: Record<string, unknown>[];
    notes?: string;
  };
}

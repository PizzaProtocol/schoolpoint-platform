export interface RequestOptions {
  signal?: AbortSignal;
  headers?: Record<string, string>;
  params?: Record<string, string | number | boolean | undefined | null>;
  timeout?: number;
  skipAuth?: boolean;
  skipContext?: boolean;
  responseType?: 'json' | 'blob' | 'text' | 'arraybuffer';
  data?: unknown;
}

export interface PageRequest {
  page: number;
  size: number;
  sort?: string[];
}

export interface Sort {
  field: string;
  direction: 'asc' | 'desc';
}

export interface Filter {
  field: string;
  operator: FilterOperator;
  value: unknown;
}

export type FilterOperator =
  | 'eq'
  | 'neq'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'contains'
  | 'startsWith'
  | 'endsWith'
  | 'in'
  | 'notIn'
  | 'between'
  | 'isNull'
  | 'isNotNull';

export interface SearchRequest extends PageRequest {
  query?: string;
  filters?: Filter[];
}

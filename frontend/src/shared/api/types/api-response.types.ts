export interface ApiResponse<T> {
  data: T;
  message?: string;
  timestamp?: string;
}

export interface PageResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  page: number;
  size: number;
}

export interface PagedResult<T> {
  items: T[];
  total: number;
  pages: number;
  page: number;
  size: number;
}

export interface ApiErrorResponse {
  status: number;
  code: string;
  message: string;
  detail?: string;
  timestamp: string;
  path?: string;
  existingDraftId?: number;

  requiredPermission?: string;
  requestMethod?: string;
  requestPath?: string;
  requestId?: string;
}

export interface ValidationErrorResponse extends ApiErrorResponse {
  fieldErrors?: FieldError[];
}

export interface FieldError {
  field: string;
  message: string;
  code: string;
  rejectedValue?: unknown;
}

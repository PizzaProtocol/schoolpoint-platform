export * from './axios-client';
export * from './auth-api';
export { accountApi } from './accountApi';

export { apiClient } from './client/ApiClient';
export { setActiveEducationSystemId } from './client/ApiClient';
export { API_ENDPOINTS } from './endpoints';
export { queryKeys, queryKeyFactory } from './query';
export { tokenManager, refreshManager } from './auth';

export { ApiError, UnauthorizedError, ForbiddenError, NotFoundError, ConflictError, ValidationError, RateLimitError, ServerError } from './errors';
export type { ApiResponse, PageResponse, PagedResult, ApiErrorResponse, ValidationErrorResponse, FieldError, RequestOptions, PageRequest, Sort, Filter, SearchRequest } from './types';

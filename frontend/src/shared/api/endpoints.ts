/**
 * Centralized API endpoint registry.
 *
 * All API services MUST use this registry instead of hardcoded strings.
 * Single source of truth for all backend route definitions.
 */
export const API_ENDPOINTS = {
  /** Identity & authentication */
  identity: {
    login: '/api/v1/identity/login',
    me: '/api/v1/identity/me',
  },

  /** Password management */
  password: {
    change: '/api/v1/auth/password/change',
    changeRequired: '/api/v1/auth/change-password-required',
    resetRequest: '/api/v1/auth/password/reset/request',
    resetConfirm: '/api/v1/auth/password/reset/confirm',
  },

  /** Email verification */
  email: {
    verify: '/api/v1/auth/verify-email',
    resendVerification: '/api/v1/auth/resend-verification',
  },

  /** Multi-tenant context */
  context: {
    get: '/api/v1/context',
    tenants: '/api/v1/tenants',
    schools: (tenantId: number) => `/api/v1/tenants/${tenantId}/schools`,
  },

  /** Reference data endpoints — excluded from tenant context headers */
  reference: {
    subjects: '/api/v1/subjects',
    subjectTypes: '/api/v1/subject-types',
    learningAreas: '/api/v1/learning-areas',
  },
} as const;

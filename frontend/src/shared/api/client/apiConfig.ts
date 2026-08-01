export const API_CONFIG = {
  baseURL: import.meta.env.VITE_API_BASE_URL || '',
  timeout: 30000,
  retryCount: 1,
  retryDelay: 1000,
} as const;

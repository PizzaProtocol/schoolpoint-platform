import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { authStorageService } from '../services/auth';
import { API_ENDPOINTS } from './endpoints';
import { useContextStore } from '../context/context.store';
import { tryUnwrap } from './response-unwrapper';
import { shouldLogoutOn401, handleSessionLogout } from './session-error-handler';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

let currentEducationSystemId: number | null = null;

export const setActiveEducationSystemId = (id: number | null): void => {
  currentEducationSystemId = id;
};

export const axiosClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

const CONTEXT_FREE_ENDPOINTS: readonly string[] = [
  API_ENDPOINTS.identity.login,
  API_ENDPOINTS.identity.me,
  API_ENDPOINTS.context.get,
];

axiosClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = authStorageService.getAccessToken();

    console.log('[AXIOS_DEBUG]', {
      url: config.url,
      hasToken: !!token,
      tokenLength: token?.length,
    });

    if (config.url === API_ENDPOINTS.identity.login) {
      return config;
    }

    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
      console.log('[AXIOS_HEADER_DEBUG]', {
        url: config.url,
        authorizationExists: !!config.headers.Authorization,
      });
    }

    if (config.headers && !CONTEXT_FREE_ENDPOINTS.includes(config.url ?? '')) {
      const state = useContextStore.getState();
      if (state.execution.school?.id) {
        config.headers['X-School-Id'] = String(state.execution.school.id);
      }
      if (currentEducationSystemId != null) {
        config.headers['X-Education-System'] = String(currentEducationSystemId);
      }
    }

    return config;
  },
  (error: AxiosError) => {
    return Promise.reject(error);
  }
);

axiosClient.interceptors.response.use(
  (response) => {
    response.data = tryUnwrap(response.data);
    return response;
  },
  (error: AxiosError) => {
    const status = error.response?.status;
    const url = error.config?.url ?? '';

    if (status === 401 && shouldLogoutOn401(url)) {
      handleSessionLogout();
    }

    return Promise.reject(error);
  }
);

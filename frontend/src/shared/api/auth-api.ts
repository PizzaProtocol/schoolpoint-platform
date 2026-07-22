/**
 * =============================================================================
 * Authentication API
 * =============================================================================
 *
 * The canonical source of the active user is `identityApi.getMe`
 * (GET /api/v1/identity/me), exposed through AuthContext. This module only
 * covers the auth-flow endpoints: login, password change, password reset,
 * email verification.
 *
 * Note: the legacy `GET /api/v1/auth/me` endpoint was removed; all current-user
 * data flows through /api/v1/identity/me.
 */
import { axiosClient } from './axios-client';
import type { LoginRequest, LoginResponse, ChangePasswordRequest, ChangePasswordResponse, ConfirmPasswordResetRequest, ConfirmPasswordResetResponse } from '../types';
import type { LoginResponseDto } from './auth-dto.types';
import { mapLoginResponse } from '../auth/AuthMapper';
import { API_ENDPOINTS } from './endpoints';

export const authApi = {
  login: async (data: LoginRequest): Promise<LoginResponse> => {
    console.log('[LOGIN] payload:', JSON.stringify(data));
    try {
      const response = await axiosClient.post<LoginResponseDto>(API_ENDPOINTS.identity.login, data);
      console.log('[LOGIN] response status:', response.status, 'has accessToken:', !!response.data?.accessToken);
      return mapLoginResponse(response.data);
    } catch (error) {
      console.error('[LOGIN] error:', (error as { response?: { status?: number; data?: unknown } })?.response?.status, (error as { response?: { status?: number; data?: unknown } })?.response?.data);
      throw error;
    }
  },

  changePassword: async (data: ChangePasswordRequest): Promise<ChangePasswordResponse> => {
    const response = await axiosClient.post<ChangePasswordResponse>(
      API_ENDPOINTS.password.change,
      data,
    );
    return response.data;
  },

  changePasswordRequired: async (data: ChangePasswordRequest): Promise<LoginResponse> => {
    const response = await axiosClient.post<LoginResponseDto>(
      API_ENDPOINTS.password.changeRequired,
      data,
    );
    return mapLoginResponse(response.data);
  },

  requestPasswordReset: async (email: string): Promise<void> => {
    await axiosClient.post(API_ENDPOINTS.password.resetRequest, { email });
  },

  confirmPasswordReset: async (data: ConfirmPasswordResetRequest): Promise<ConfirmPasswordResetResponse> => {
    const response = await axiosClient.post<ConfirmPasswordResetResponse>(
      API_ENDPOINTS.password.resetConfirm,
      data,
    );
    return response.data;
  },

  resendVerification: async (): Promise<void> => {
    await axiosClient.post(API_ENDPOINTS.email.resendVerification);
  },
};

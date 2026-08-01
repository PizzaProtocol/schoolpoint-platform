import { apiClient } from './client/ApiClient';
import type { LoginRequest, LoginResponse, ChangePasswordRequest, ChangePasswordResponse, ConfirmPasswordResetRequest, ConfirmPasswordResetResponse } from '../types';
import type { LoginResponseDto } from './auth-dto.types';
import { mapLoginResponse } from '../auth/AuthMapper';
import { API_ENDPOINTS } from './endpoints';

export const authApi = {
  login: async (data: LoginRequest): Promise<LoginResponse> => {
    const dto = await apiClient.post<LoginResponseDto>(API_ENDPOINTS.identity.login, data);
    return mapLoginResponse(dto);
  },

  changePassword: async (data: ChangePasswordRequest): Promise<ChangePasswordResponse> => {
    return apiClient.post<ChangePasswordResponse>(API_ENDPOINTS.password.change, data);
  },

  changePasswordRequired: async (data: ChangePasswordRequest): Promise<LoginResponse> => {
    const dto = await apiClient.post<LoginResponseDto>(API_ENDPOINTS.password.changeRequired, data);
    return mapLoginResponse(dto);
  },

  requestPasswordReset: async (email: string): Promise<void> => {
    await apiClient.post<void>(API_ENDPOINTS.password.resetRequest, { email });
  },

  confirmPasswordReset: async (data: ConfirmPasswordResetRequest): Promise<ConfirmPasswordResetResponse> => {
    return apiClient.post<ConfirmPasswordResetResponse>(API_ENDPOINTS.password.resetConfirm, data);
  },

  resendVerification: async (): Promise<void> => {
    await apiClient.post<void>(API_ENDPOINTS.email.resendVerification);
  },
};

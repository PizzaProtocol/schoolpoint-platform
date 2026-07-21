import { axiosClient } from './axios-client';
import type {
  EmailChangeStatus,
  EmailChangeResponse,
  EmailChangeRequest,
} from './email.types';
import type { UserSettings, UserSettingsPatch } from '../types/settings';

export type { EmailChangeStatus, EmailChangeResponse, EmailChangeRequest };
export type { UserSettings, UserSettingsPatch };

export const SETTINGS_ENDPOINT = '/api/v1/users/me/settings';

export const accountApi = {
  getEmailChangeStatus: async (): Promise<EmailChangeResponse | null> => {
    try {
      const response = await axiosClient.get<EmailChangeResponse>('/api/v1/account/email/change-request');
      return response.data;
    } catch (error) {
      const axiosError = error as { response?: { status?: number } };
      if (axiosError.response?.status === 404) {
        return null;
      }
      throw error;
    }
  },

  createEmailChange: async (data: EmailChangeRequest): Promise<EmailChangeResponse> => {
    const response = await axiosClient.post<EmailChangeResponse>('/api/v1/account/email/change-request', data);
    return response.data;
  },

  resendEmailChange: async (): Promise<void> => {
    await axiosClient.post('/api/v1/account/email/change-request/resend');
  },

  cancelEmailChange: async (): Promise<void> => {
    await axiosClient.delete('/api/v1/account/email/change-request');
  },

  confirmEmailChange: async (token: string): Promise<void> => {
    await axiosClient.post('/api/v1/account/email/confirm-change', { token });
  },

  getSettings: async (): Promise<UserSettings | null> => {
    try {
      const response = await axiosClient.get<UserSettings>(SETTINGS_ENDPOINT);
      return response.data;
    } catch (error) {
      const axiosError = error as { response?: { status?: number } };
      if (axiosError.response?.status === 404) {
        return null;
      }
      throw error;
    }
  },

  updateSettings: async (patch: UserSettingsPatch): Promise<UserSettings> => {
    const response = await axiosClient.put<UserSettings>(SETTINGS_ENDPOINT, patch);
    return response.data;
  },
};

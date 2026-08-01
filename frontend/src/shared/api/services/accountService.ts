import { apiClient } from '../client/ApiClient';
import { NotFoundError } from '../errors';
import type {
  EmailChangeStatus,
  EmailChangeResponse,
  EmailChangeRequest,
} from '../email.types';
import type { UserSettings, UserSettingsPatch } from '../../types/settings';

const EMAIL_ENDPOINT = '/api/v1/account/email';
const SETTINGS_ENDPOINT = '/api/v1/users/me/settings';

export const accountService = {
  getEmailChangeStatus: async (): Promise<EmailChangeResponse | null> => {
    try {
      return await apiClient.get<EmailChangeResponse>(
        `${EMAIL_ENDPOINT}/change-request`,
      );
    } catch (error) {
      if (NotFoundError.isInstance(error)) return null;
      throw error;
    }
  },

  createEmailChange: async (data: EmailChangeRequest): Promise<EmailChangeResponse> => {
    return apiClient.post<EmailChangeResponse>(
      `${EMAIL_ENDPOINT}/change-request`,
      data,
    );
  },

  resendEmailChange: async (): Promise<void> => {
    await apiClient.post<void>(`${EMAIL_ENDPOINT}/change-request/resend`);
  },

  cancelEmailChange: async (): Promise<void> => {
    await apiClient.delete<void>(`${EMAIL_ENDPOINT}/change-request`);
  },

  confirmEmailChange: async (token: string): Promise<void> => {
    await apiClient.post<void>(`${EMAIL_ENDPOINT}/confirm-change`, { token });
  },

  getSettings: async (): Promise<UserSettings | null> => {
    try {
      return await apiClient.get<UserSettings>(SETTINGS_ENDPOINT);
    } catch (error) {
      if (NotFoundError.isInstance(error)) return null;
      throw error;
    }
  },

  updateSettings: async (patch: UserSettingsPatch): Promise<UserSettings> => {
    return apiClient.put<UserSettings>(SETTINGS_ENDPOINT, patch);
  },
};

export type {
  EmailChangeStatus,
  EmailChangeResponse,
  EmailChangeRequest,
};
export type { UserSettings, UserSettingsPatch };

import { navigationApi, type NavigationResponse, type NavigationVersionResponse } from '../api/navigationApi';

export const navigationService = {
  fetchNavigation: async (signal?: AbortSignal): Promise<NavigationResponse> => {
    return navigationApi.getTree(signal);
  },

  fetchVersion: async (signal?: AbortSignal): Promise<NavigationVersionResponse> => {
    return navigationApi.getVersion(signal);
  },

  checkVersionUpdate: async (currentVersion: number, signal?: AbortSignal): Promise<boolean> => {
    try {
      const response = await navigationApi.getVersion(signal);
      return response.version !== currentVersion;
    } catch {
      return false;
    }
  },
};

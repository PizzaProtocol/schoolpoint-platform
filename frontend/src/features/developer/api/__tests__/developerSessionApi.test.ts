import { describe, it, expect, vi, beforeEach } from 'vitest';
import { apiClient } from '../../../../shared/api/client/ApiClient';
import { UnauthorizedError, ForbiddenError } from '../../../../shared/api/errors';
import { DeveloperSessionUnavailableError } from '../developerApi';
import { developerSessionApi } from '../developerSessionApi';

vi.mock('../../../../shared/api/client/ApiClient', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

const mockedGet = vi.mocked(apiClient.get);
const mockedPost = vi.mocked(apiClient.post);

describe('developerSessionApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('getSession', () => {
    it('returns session status on success', async () => {
      const mockData = {
        enabled: true,
        activatedAt: '2025-01-01T00:00:00Z',
        expiresAt: '2025-01-01T01:00:00Z',
        remainingSeconds: 3600,
      };
      mockedGet.mockResolvedValue(mockData);

      const result = await developerSessionApi.getSession();

      expect(result).toEqual(mockData);
      expect(mockedGet).toHaveBeenCalledWith('/api/dev/session');
    });

    it('returns session status with enabled=false', async () => {
      const mockData = { enabled: false, remainingSeconds: 0 };
      mockedGet.mockResolvedValue(mockData);

      const result = await developerSessionApi.getSession();

      expect(result.enabled).toBe(false);
      expect(result.remainingSeconds).toBe(0);
    });

    it('throws DeveloperSessionUnavailableError on 403', async () => {
      mockedGet.mockRejectedValue(new ForbiddenError());

      await expect(developerSessionApi.getSession()).rejects.toThrow(
        DeveloperSessionUnavailableError,
      );
    });

    it('throws DeveloperSessionUnavailableError on 401', async () => {
      mockedGet.mockRejectedValue(new UnauthorizedError());

      await expect(developerSessionApi.getSession()).rejects.toThrow(
        DeveloperSessionUnavailableError,
      );
    });

    it('rethrows non-401/403 errors unchanged', async () => {
      const networkError = new Error('Network Error');
      mockedGet.mockRejectedValue(networkError);

      await expect(developerSessionApi.getSession()).rejects.toThrow('Network Error');
    });

    it('rethrows errors without response property', async () => {
      const unknownError = new Error('Something went wrong');
      mockedGet.mockRejectedValue(unknownError);

      await expect(developerSessionApi.getSession()).rejects.toThrow('Something went wrong');
    });

    it('rethrows DeveloperSessionUnavailableError from interceptor directly', async () => {
      const devError = new DeveloperSessionUnavailableError('Forbidden', 403);
      mockedGet.mockRejectedValue(devError);

      await expect(developerSessionApi.getSession()).rejects.toThrow(
        DeveloperSessionUnavailableError,
      );
    });
  });

  describe('enableSession', () => {
    it('calls POST /api/dev/session/enable', async () => {
      mockedPost.mockResolvedValue(undefined);

      await developerSessionApi.enableSession();

      expect(mockedPost).toHaveBeenCalledWith('/api/dev/session/enable');
    });

    it('throws DeveloperSessionUnavailableError on 403', async () => {
      mockedPost.mockRejectedValue(new ForbiddenError());

      await expect(developerSessionApi.enableSession()).rejects.toThrow(
        DeveloperSessionUnavailableError,
      );
    });
  });

  describe('disableSession', () => {
    it('calls POST /api/dev/session/disable', async () => {
      mockedPost.mockResolvedValue(undefined);

      await developerSessionApi.disableSession();

      expect(mockedPost).toHaveBeenCalledWith('/api/dev/session/disable');
    });

    it('throws DeveloperSessionUnavailableError on 401', async () => {
      mockedPost.mockRejectedValue(new UnauthorizedError());

      await expect(developerSessionApi.disableSession()).rejects.toThrow(
        DeveloperSessionUnavailableError,
      );
    });
  });
});

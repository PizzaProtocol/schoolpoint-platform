import { describe, it, expect, vi, beforeEach } from 'vitest';
import { developerAxiosClient, DeveloperSessionUnavailableError } from '../developerApi';
import { developerSessionApi } from '../developerSessionApi';

vi.mock('../developerApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../developerApi')>();
  return {
    ...actual,
    developerAxiosClient: {
      get: vi.fn(),
      post: vi.fn(),
    },
  };
});

const mockedClient = vi.mocked(developerAxiosClient);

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
      mockedClient.get.mockResolvedValue({ data: mockData });

      const result = await developerSessionApi.getSession();

      expect(result).toEqual(mockData);
      expect(mockedClient.get).toHaveBeenCalledWith('/api/dev/session');
    });

    it('returns session status with enabled=false', async () => {
      const mockData = { enabled: false, remainingSeconds: 0 };
      mockedClient.get.mockResolvedValue({ data: mockData });

      const result = await developerSessionApi.getSession();

      expect(result.enabled).toBe(false);
      expect(result.remainingSeconds).toBe(0);
    });

    it('throws DeveloperSessionUnavailableError on 403', async () => {
      mockedClient.get.mockRejectedValue({ response: { status: 403 } });

      await expect(developerSessionApi.getSession()).rejects.toThrow(
        DeveloperSessionUnavailableError,
      );
    });

    it('throws DeveloperSessionUnavailableError on 401', async () => {
      mockedClient.get.mockRejectedValue({ response: { status: 401 } });

      await expect(developerSessionApi.getSession()).rejects.toThrow(
        DeveloperSessionUnavailableError,
      );
    });

    it('rethrows non-401/403 errors unchanged', async () => {
      const networkError = new Error('Network Error');
      mockedClient.get.mockRejectedValue(networkError);

      await expect(developerSessionApi.getSession()).rejects.toThrow('Network Error');
    });

    it('rethrows errors without response property', async () => {
      const unknownError = new Error('Something went wrong');
      mockedClient.get.mockRejectedValue(unknownError);

      await expect(developerSessionApi.getSession()).rejects.toThrow('Something went wrong');
    });

    it('rethrows DeveloperSessionUnavailableError from interceptor directly', async () => {
      const devError = new DeveloperSessionUnavailableError('Forbidden', 403);
      mockedClient.get.mockRejectedValue(devError);

      await expect(developerSessionApi.getSession()).rejects.toThrow(
        DeveloperSessionUnavailableError,
      );
    });
  });

  describe('enableSession', () => {
    it('calls POST /api/dev/session/enable', async () => {
      mockedClient.post.mockResolvedValue({ data: undefined });

      await developerSessionApi.enableSession();

      expect(mockedClient.post).toHaveBeenCalledWith('/api/dev/session/enable');
    });

    it('throws DeveloperSessionUnavailableError on 403', async () => {
      mockedClient.post.mockRejectedValue({ response: { status: 403 } });

      await expect(developerSessionApi.enableSession()).rejects.toThrow(
        DeveloperSessionUnavailableError,
      );
    });
  });

  describe('disableSession', () => {
    it('calls POST /api/dev/session/disable', async () => {
      mockedClient.post.mockResolvedValue({ data: undefined });

      await developerSessionApi.disableSession();

      expect(mockedClient.post).toHaveBeenCalledWith('/api/dev/session/disable');
    });

    it('throws DeveloperSessionUnavailableError on 401', async () => {
      mockedClient.post.mockRejectedValue({ response: { status: 401 } });

      await expect(developerSessionApi.disableSession()).rejects.toThrow(
        DeveloperSessionUnavailableError,
      );
    });
  });
});

/**
 * Unit tests for YouTube error messages and constants (YT-4).
 */

import {
  YT_ERROR_MESSAGES,
  getYtErrorMessage,
  YT_MIME,
  YT_DEFAULT_DIMENSIONS,
  mapVerifyStatusToErrorCode,
  type YtErrorCode,
} from './errorMessages';

describe('YT_ERROR_MESSAGES', () => {
  it('has a message for every error code', () => {
    const errorCodes: YtErrorCode[] = [
      'INVALID_URL',
      'VIDEO_NOT_FOUND',
      'DELETED',
      'EMBED_DISABLED',
      'PRIVATE_VIDEO',
      'PRIVATE',
      'AGE_RESTRICTED',
      'NETWORK_ERROR',
      'RATE_LIMITED',
      'UNKNOWN_ERROR',
    ];

    for (const code of errorCodes) {
      expect(YT_ERROR_MESSAGES[code]).toBeDefined();
      expect(typeof YT_ERROR_MESSAGES[code]).toBe('string');
      expect(YT_ERROR_MESSAGES[code].length).toBeGreaterThan(0);
    }
  });

  it('getYtErrorMessage returns correct message for known codes', () => {
    expect(getYtErrorMessage('INVALID_URL')).toBe(YT_ERROR_MESSAGES.INVALID_URL);
    expect(getYtErrorMessage('EMBED_DISABLED')).toBe(YT_ERROR_MESSAGES.EMBED_DISABLED);
    expect(getYtErrorMessage('RATE_LIMITED')).toBe(YT_ERROR_MESSAGES.RATE_LIMITED);
  });

  it('getYtErrorMessage falls back to UNKNOWN_ERROR for invalid codes', () => {
    // @ts-expect-error - testing invalid code
    expect(getYtErrorMessage('INVALID_CODE')).toBe(YT_ERROR_MESSAGES.UNKNOWN_ERROR);
  });
});

describe('YT_MIME', () => {
  it('has the correct MIME type', () => {
    expect(YT_MIME).toBe('application/x-youtube-block');
  });
});

describe('YT_DEFAULT_DIMENSIONS', () => {
  it('has correct dimensions for 16:9', () => {
    expect(YT_DEFAULT_DIMENSIONS['16:9']).toEqual({ width: 640, height: 360 });
  });

  it('has correct dimensions for 9:16', () => {
    expect(YT_DEFAULT_DIMENSIONS['9:16']).toEqual({ width: 360, height: 640 });
  });
});

describe('mapVerifyStatusToErrorCode', () => {
  it('maps OK to UNKNOWN_ERROR (should not happen in error path)', () => {
    expect(mapVerifyStatusToErrorCode('OK')).toBe('UNKNOWN_ERROR');
  });

  it('maps EMBED_DISABLED correctly', () => {
    expect(mapVerifyStatusToErrorCode('EMBED_DISABLED')).toBe('EMBED_DISABLED');
  });

  it('maps PRIVATE to PRIVATE_VIDEO', () => {
    expect(mapVerifyStatusToErrorCode('PRIVATE')).toBe('PRIVATE_VIDEO');
  });

  it('maps DELETED correctly', () => {
    expect(mapVerifyStatusToErrorCode('DELETED')).toBe('DELETED');
  });

  it('maps INVALID_ID to VIDEO_NOT_FOUND', () => {
    expect(mapVerifyStatusToErrorCode('INVALID_ID')).toBe('VIDEO_NOT_FOUND');
  });

  it('maps RATE_LIMITED errorCode for unknown status', () => {
    expect(mapVerifyStatusToErrorCode('UNKNOWN_STATUS', 'RATE_LIMITED')).toBe('RATE_LIMITED');
  });

  it('falls back to UNKNOWN_ERROR for unknown status', () => {
    expect(mapVerifyStatusToErrorCode('UNKNOWN_STATUS')).toBe('UNKNOWN_ERROR');
  });
});

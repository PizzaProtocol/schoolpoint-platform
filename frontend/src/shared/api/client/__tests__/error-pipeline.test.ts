import { describe, it, expect } from 'vitest';
import { parseErrorData, createTypedError } from '../ApiClient';
import { ConflictError } from '../../errors/ConflictError';

describe('parseErrorData', () => {
  it('extracts existingDraftId when present in response body', () => {
    const data = {
      message: 'Рабочий черновик уже существует',
      code: 'PROGRAM_DRAFT_ALREADY_EXISTS',
      existingDraftId: 3799,
    };

    const result = parseErrorData(data, 409);

    expect(result.existingDraftId).toBe(3799);
    expect(result.message).toBe('Рабочий черновик уже существует');
    expect(result.code).toBe('PROGRAM_DRAFT_ALREADY_EXISTS');
  });

  it('returns undefined existingDraftId when not present', () => {
    const data = {
      message: 'Conflict',
      code: 'SOME_CONFLICT',
    };

    const result = parseErrorData(data, 409);

    expect(result.existingDraftId).toBeUndefined();
  });

  it('returns undefined existingDraftId when value is not a number', () => {
    const data = {
      message: 'Conflict',
      code: 'CONFLICT',
      existingDraftId: 'not-a-number',
    };

    const result = parseErrorData(data, 409);

    expect(result.existingDraftId).toBeUndefined();
  });
});

describe('createTypedError', () => {
  it('creates ConflictError with existingDraftId from 409 response', () => {
    const axiosError = {
      isAxiosError: true,
      response: {
        status: 409,
        data: {
          message: 'Рабочий черновик уже существует',
          code: 'PROGRAM_DRAFT_ALREADY_EXISTS',
          existingDraftId: 3799,
        },
      },
    };

    const error = createTypedError(axiosError);

    expect(error).toBeInstanceOf(ConflictError);
    expect(error.message).toBe('Рабочий черновик уже существует');
    expect(error.code).toBe('PROGRAM_DRAFT_ALREADY_EXISTS');
    expect((error as ConflictError).existingDraftId).toBe(3799);
  });

  it('creates ConflictError without existingDraftId for plain 409', () => {
    const axiosError = {
      isAxiosError: true,
      response: {
        status: 409,
        data: {
          message: 'Conflict',
          code: 'SOME_CONFLICT',
        },
      },
    };

    const error = createTypedError(axiosError);

    expect(error).toBeInstanceOf(ConflictError);
    expect(error.message).toBe('Conflict');
    expect((error as ConflictError).existingDraftId).toBeUndefined();
  });

  it('returns existing ApiError instances unchanged', () => {
    const original = new ConflictError('test', 'TEST', 42);
    const result = createTypedError(original);

    expect(result).toBe(original);
    expect((result as ConflictError).existingDraftId).toBe(42);
  });

  it('handles 409 with null existingDraftId in response', () => {
    const axiosError = {
      isAxiosError: true,
      response: {
        status: 409,
        data: {
          message: 'Conflict',
          code: 'CONFLICT',
          existingDraftId: null,
        },
      },
    };

    const error = createTypedError(axiosError);

    expect(error).toBeInstanceOf(ConflictError);
    expect((error as ConflictError).existingDraftId).toBeUndefined();
  });
});

describe('ConflictError', () => {
  it('isInstance returns true for ConflictError instances', () => {
    const error = new ConflictError('test', 'TEST', 123);
    expect(ConflictError.isInstance(error)).toBe(true);
  });

  it('isInstance returns false for non-ConflictError values', () => {
    expect(ConflictError.isInstance(new Error('test'))).toBe(false);
    expect(ConflictError.isInstance(null)).toBe(false);
    expect(ConflictError.isInstance(undefined)).toBe(false);
    expect(ConflictError.isInstance('string')).toBe(false);
  });
});

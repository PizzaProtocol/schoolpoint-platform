import { renderHook } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useFormatDate } from './useFormatDate';

const mockUseLanguage = vi.fn();

vi.mock('../../app/providers/LanguageProvider', () => ({
  useLanguage: () => mockUseLanguage(),
}));

describe('useFormatDate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('formats a date in English when language is en', () => {
    mockUseLanguage.mockReturnValue({ language: 'EN' });
    const { result } = renderHook(() => useFormatDate());
    const formatted = result.current('2026-06-13T10:00:00Z');
    expect(formatted).toBe('Jun 13, 2026');
  });

  it('formats a date in Russian when language is ru', () => {
    mockUseLanguage.mockReturnValue({ language: 'RU' });
    const { result } = renderHook(() => useFormatDate());
    const formatted = result.current('2026-06-13T10:00:00Z');
    expect(formatted).toBe('13 июн. 2026 г.');
  });

  it('returns em dash for null input', () => {
    mockUseLanguage.mockReturnValue({ language: 'EN' });
    const { result } = renderHook(() => useFormatDate());
    expect(result.current(null)).toBe('—');
  });

  it('returns em dash for undefined input', () => {
    mockUseLanguage.mockReturnValue({ language: 'EN' });
    const { result } = renderHook(() => useFormatDate());
    expect(result.current(undefined)).toBe('—');
  });

  it('formats a Date object input', () => {
    mockUseLanguage.mockReturnValue({ language: 'EN' });
    const { result } = renderHook(() => useFormatDate());
    const formatted = result.current(new Date('2026-06-13T10:00:00Z'));
    expect(formatted).toBe('Jun 13, 2026');
  });

  it('returns em dash for invalid date string', () => {
    mockUseLanguage.mockReturnValue({ language: 'EN' });
    const { result } = renderHook(() => useFormatDate());
    expect(result.current('not-a-date')).toBe('—');
  });

  it('returns a new function on language change', () => {
    mockUseLanguage.mockReturnValue({ language: 'EN' });
    const { result, rerender } = renderHook(() => useFormatDate());
    const fn1 = result.current;

    mockUseLanguage.mockReturnValue({ language: 'RU' });
    rerender();
    const fn2 = result.current;

    expect(fn1).not.toBe(fn2);
  });
});

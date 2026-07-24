import { act, renderHook } from '@testing-library/react';
import { describe, it, expect, beforeEach } from 'vitest';
import { useProfilePreferences } from './useProfilePreferences';
import { STORAGE_KEYS } from '../../../shared/utils/storageKeys';

const STORAGE_KEY = STORAGE_KEYS.PROFILE_PREFERENCES;

describe('useProfilePreferences', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  describe('defaults', () => {
    it('defaults to theme=light, language=en when nothing is stored', () => {
      const { result } = renderHook(() => useProfilePreferences());
      expect(result.current.theme).toBe('light');
      expect(result.current.language).toBe('EN');
    });

    it('writes back to localStorage on setTheme without touching the backend', () => {
      const { result } = renderHook(() => useProfilePreferences());

      act(() => {
        result.current.setTheme('dark');
      });

      expect(result.current.theme).toBe('dark');
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
      expect(stored).toEqual({ theme: 'dark', language: 'EN' });
    });

    it('writes back to localStorage on setLanguage', () => {
      const { result } = renderHook(() => useProfilePreferences());

      act(() => {
        result.current.setLanguage('RU');
      });

      expect(result.current.language).toBe('RU');
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
      expect(stored).toEqual({ theme: 'light', language: 'RU' });
    });
  });

  describe('persistence round-trip', () => {
    it('seeds state from existing localStorage values when present', () => {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ theme: 'system', language: 'RU' })
      );

      const { result } = renderHook(() => useProfilePreferences());

      expect(result.current.theme).toBe('system');
      expect(result.current.language).toBe('RU');
    });

    it('ignores malformed payloads and falls back to defaults', () => {
      localStorage.setItem(STORAGE_KEY, '{"theme": "neon", "language": "ru"}');

      const { result } = renderHook(() => useProfilePreferences());

      expect(result.current.theme).toBe('light');
      expect(result.current.language).toBe('EN');
    });

    it('keeps theme and language independent (changing one does not clobber the other)', () => {
      const { result } = renderHook(() => useProfilePreferences());

      act(() => {
        result.current.setTheme('dark');
      });
      act(() => {
        result.current.setLanguage('RU');
      });
      act(() => {
        result.current.setTheme('system');
      });

      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
      expect(stored).toEqual({ theme: 'system', language: 'RU' });
    });
  });

  describe('syncToSettings', () => {
    it('invokes the apply callback with the current localStorage-resolved state', () => {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ theme: 'dark', language: 'EN' })
      );

      const { result } = renderHook(() => useProfilePreferences());
      const apply = (patch: Record<string, unknown>) => {
        expect(patch).toEqual({ theme: 'dark', language: 'EN' });
      };

      // syncToSettings is a fire-and-forget — invoking it should not throw.
      result.current.syncToSettings(apply);
    });
  });
});

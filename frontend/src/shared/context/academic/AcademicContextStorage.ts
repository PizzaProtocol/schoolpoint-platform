import { STORAGE_KEYS } from '../../utils/storageKeys';
import type { AcademicContext } from './academic-context.types';
import { cleanupRegistry } from '../../core/cleanupRegistry';
import { useAcademicContextStore } from './AcademicContextStore';

const KEY = STORAGE_KEYS.ACADEMIC_CONTEXT;

export const AcademicContextStorage = {
  load: (): AcademicContext | null => {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      return JSON.parse(raw) as AcademicContext;
    } catch {
      return null;
    }
  },

  save: (state: AcademicContext): void => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      // storage full or unavailable — silent
    }
  },

  clear: (): void => {
    try {
      localStorage.removeItem(KEY);
    } catch {
      // silent
    }
  },
};

cleanupRegistry.register(() => {
  AcademicContextStorage.clear();
  useAcademicContextStore.getState().clear();
});

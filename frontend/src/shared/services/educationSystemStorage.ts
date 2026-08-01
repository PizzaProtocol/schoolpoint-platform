import type { ActiveEducationSystem } from '../../features/education-system/types/educationSystem';
import { STORAGE_KEYS } from '../utils/storageKeys';
import { cleanupRegistry } from '../core/cleanupRegistry';

function isActiveEducationSystem(value: unknown): value is ActiveEducationSystem {
  if (value === null || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  return (
    Number.isFinite(obj.id) &&
    typeof obj.code === 'string' &&
    typeof obj.name === 'string'
  );
}

function getStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage;
}

export const educationSystemStorage = {
  load(): ActiveEducationSystem | null {
    const storage = getStorage();
    if (!storage) return null;
    try {
      const raw = storage.getItem(STORAGE_KEYS.EDUCATION_SYSTEM);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      return isActiveEducationSystem(parsed) ? parsed : null;
    } catch {
      return null;
    }
  },

  save(system: ActiveEducationSystem | null): void {
    const storage = getStorage();
    if (!storage) return;
    if (system) {
      storage.setItem(STORAGE_KEYS.EDUCATION_SYSTEM, JSON.stringify(system));
    } else {
      storage.removeItem(STORAGE_KEYS.EDUCATION_SYSTEM);
    }
  },

  clear(): void {
    const storage = getStorage();
    if (!storage) return;
    storage.removeItem(STORAGE_KEYS.EDUCATION_SYSTEM);
  },

  getCode(): string | null {
    const system = this.load();
    return system?.code ?? null;
  },
};

cleanupRegistry.register(() => {
  educationSystemStorage.clear();
});

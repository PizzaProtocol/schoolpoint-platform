import { STORAGE_KEYS } from '../../utils/storageKeys';

const STORAGE_KEY = STORAGE_KEYS.NAV_FAVORITES;

function load(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((s): s is string => typeof s === 'string');
  } catch {
    return [];
  }
}

function save(codes: string[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(codes));
  } catch {
    console.warn('[NavigationFavoritesService] Failed to save to localStorage');
  }
}

import { cleanupRegistry } from '../../core/cleanupRegistry';

export const NavigationFavoritesService = {
  add(featureCode: string): void {
    const list = load();
    if (!list.includes(featureCode)) {
      list.push(featureCode);
      save(list);
    }
  },

  remove(featureCode: string): void {
    const list = load().filter((c) => c !== featureCode);
    save(list);
  },

  isFavorite(featureCode: string): boolean {
    return load().includes(featureCode);
  },

  list(): string[] {
    return load();
  },

  clear(): void {
    save([]);
  },
};

cleanupRegistry.register(() => {
  NavigationFavoritesService.clear();
});

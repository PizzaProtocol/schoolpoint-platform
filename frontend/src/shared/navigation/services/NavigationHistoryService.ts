import { STORAGE_KEYS } from '../../utils/storageKeys';

const STORAGE_KEY = STORAGE_KEYS.NAV_HISTORY;
const MAX_ENTRIES = 20;

interface HistoryEntry {
  featureCode: string;
  timestamp: number;
}

function load(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (e): e is HistoryEntry =>
        typeof e === 'object' && e !== null && typeof e.featureCode === 'string' && typeof e.timestamp === 'number',
    );
  } catch {
    return [];
  }
}

function save(entries: HistoryEntry[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    console.warn('[NavigationHistoryService] Failed to save to localStorage');
  }
}

import { cleanupRegistry } from '../../core/cleanupRegistry';

export const NavigationHistoryService = {
  visit(featureCode: string): void {
    let entries = load().filter((e) => e.featureCode !== featureCode);
    entries.unshift({ featureCode, timestamp: Date.now() });
    if (entries.length > MAX_ENTRIES) {
      entries = entries.slice(0, MAX_ENTRIES);
    }
    save(entries);
  },

  list(): HistoryEntry[] {
    return load();
  },

  clear(): void {
    save([]);
  },
};

cleanupRegistry.register(() => {
  NavigationHistoryService.clear();
});

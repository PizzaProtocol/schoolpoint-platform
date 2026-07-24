import { STORAGE_KEYS } from '../../../shared/utils/storageKeys';

const MODULE_KEY = STORAGE_KEYS.SIDEBAR_MODULES;
const GROUP_KEY = STORAGE_KEYS.SIDEBAR_GROUPS;

function loadMap(key: string): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return {};
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function saveMap(key: string, map: Record<string, boolean>): void {
  try {
    localStorage.setItem(key, JSON.stringify(map));
  } catch {
    console.warn('[SidebarStateService] Failed to save state');
  }
}

import { cleanupRegistry } from '../../../shared/core/cleanupRegistry';

export const SidebarStateService = {
  isModuleExpanded(code: string): boolean {
    return loadMap(MODULE_KEY)[code] ?? true;
  },

  toggleModule(code: string): boolean {
    const map = loadMap(MODULE_KEY);
    const next = !(map[code] ?? true);
    map[code] = next;
    saveMap(MODULE_KEY, map);
    return next;
  },

  setModuleExpanded(code: string, expanded: boolean): void {
    const map = loadMap(MODULE_KEY);
    map[code] = expanded;
    saveMap(MODULE_KEY, map);
  },

  isGroupExpanded(code: string): boolean {
    return loadMap(GROUP_KEY)[code] ?? true;
  },

  toggleGroup(code: string): boolean {
    const map = loadMap(GROUP_KEY);
    const next = !(map[code] ?? true);
    map[code] = next;
    saveMap(GROUP_KEY, map);
    return next;
  },

  setGroupExpanded(code: string, expanded: boolean): void {
    const map = loadMap(GROUP_KEY);
    map[code] = expanded;
    saveMap(GROUP_KEY, map);
  },

  clear(): void {
    try {
      localStorage.removeItem(MODULE_KEY);
      localStorage.removeItem(GROUP_KEY);
    } catch {
      // ignore
    }
  },
};

cleanupRegistry.register(() => {
  SidebarStateService.clear();
});

import type { NavTargetEntry } from './types';

export const adminTargets = {
  ADMIN_STATISTICS: { suffix: '/statistics', workspaces: ['admin'] as const },
} as const satisfies Record<string, NavTargetEntry>;

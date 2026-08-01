import type { NavTargetEntry } from './types';

export const systemTargets = {
  SYS_DASHBOARD: { suffix: '', workspaces: ['system'] as const },
  SYSTEM_HEALTH: { suffix: '/system-health', workspaces: ['system'] as const, absolute: '/system/system-health' },
  PERMISSIONS: { suffix: '/permissions', workspaces: ['system'] as const, absolute: '/system/permissions' },
  ROLE_ASSIGNMENT: { suffix: '/role-assignment', workspaces: ['system'] as const, absolute: '/system/role-assignment' },
} as const satisfies Record<string, NavTargetEntry>;

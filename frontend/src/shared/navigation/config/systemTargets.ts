import type { NavTargetEntry } from './types';

export const systemTargets = {
  SYS_DASHBOARD: { suffix: '', workspaces: ['system'] as const },
  SYSTEM_HEALTH: { suffix: '/system-health', workspaces: ['system'] as const, absolute: '/system/system-health' },
  PERMISSIONS: { suffix: '/permissions', workspaces: ['system'] as const, absolute: '/system/permissions' },
  ROLE_ASSIGNMENT: { suffix: '/role-assignment', workspaces: ['system'] as const, absolute: '/system/role-assignment' },
  ADMIN_MEDIA_ASSETS: { suffix: '/media/assets', workspaces: ['system'] as const, absolute: '/system/media/assets' },
  ADMIN_MEDIA_STORAGE: { suffix: '/media/storage', workspaces: ['system'] as const, absolute: '/system/media/storage' },
  MEDIA_MANAGEMENT: { suffix: '/media', workspaces: ['system'] as const, absolute: '/system/media' },
  ADMIN_MEDIA_DOCUMENTS: { suffix: '/media/exercise-documents', workspaces: ['system'] as const, absolute: '/system/media/exercise-documents' },
} as const satisfies Record<string, NavTargetEntry>;

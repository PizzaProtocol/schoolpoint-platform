export const WORKSPACE_PREFIX_MAP = {
  system: '/system',
  admin: '/admin',
  content: '/content',
  teacher: '/teacher',
  student: '/student',
  parent: '/parent',
} as const;

export type WorkspaceKey = keyof typeof WORKSPACE_PREFIX_MAP;

export interface NavTargetEntry {
  suffix: string;
  workspaces?: readonly WorkspaceKey[];
  absolute?: string;
}

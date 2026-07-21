import { WorkspaceId, type WorkspaceId as WorkspaceIdType } from './WorkspaceId';

export type WorkspaceTheme = 'dark' | 'adaptive';

export interface WorkspaceDefinition {
  readonly id: WorkspaceIdType;
  readonly titleKey: string;
  readonly pathPrefix: string;
  readonly defaultRoute: string;
  readonly theme: WorkspaceTheme;
}

export const WORKSPACE_DEFINITIONS: readonly WorkspaceDefinition[] = [
  { id: WorkspaceId.SYSTEM_ADMIN, titleKey: 'workspace.systemAdmin', pathPrefix: '/system', defaultRoute: '/system', theme: 'dark' },
  { id: WorkspaceId.PLATFORM_ADMIN, titleKey: 'workspace.platformAdmin', pathPrefix: '/admin', defaultRoute: '/admin', theme: 'adaptive' },
  { id: WorkspaceId.CONTENT_STUDIO, titleKey: 'workspace.contentStudio', pathPrefix: '/content', defaultRoute: '/content', theme: 'adaptive' },
  { id: WorkspaceId.TEACHER, titleKey: 'workspace.teacher', pathPrefix: '/teacher', defaultRoute: '/teacher', theme: 'adaptive' },
  { id: WorkspaceId.STUDENT, titleKey: 'workspace.student', pathPrefix: '/student', defaultRoute: '/student', theme: 'adaptive' },
  { id: WorkspaceId.PARENT, titleKey: 'workspace.parent', pathPrefix: '/parent', defaultRoute: '/parent', theme: 'adaptive' },
] as const;

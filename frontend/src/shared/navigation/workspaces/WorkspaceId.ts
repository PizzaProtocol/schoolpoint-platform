export const WorkspaceId = {
  SYSTEM_ADMIN: 'system',
  PLATFORM_ADMIN: 'admin',
  CONTENT_STUDIO: 'content',
  TEACHER: 'teacher',
  STUDENT: 'student',
  PARENT: 'parent',
} as const;

export type WorkspaceId = (typeof WorkspaceId)[keyof typeof WorkspaceId];

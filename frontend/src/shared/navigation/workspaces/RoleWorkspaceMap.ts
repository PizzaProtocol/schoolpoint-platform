import { Role } from '../../types/rbac';
import { WorkspaceId } from './WorkspaceId';

export const ROLE_WORKSPACE: Record<Role, string> = {
  [Role.SYSTEM_ADMIN]: WorkspaceId.SYSTEM_ADMIN,
  [Role.ADMINISTRATOR]: WorkspaceId.PLATFORM_ADMIN,
  [Role.CONTENT_MANAGER]: WorkspaceId.CONTENT_STUDIO,
  [Role.TEACHER]: WorkspaceId.TEACHER,
  [Role.STUDENT]: WorkspaceId.STUDENT,
  [Role.PARENT]: WorkspaceId.PARENT,
};

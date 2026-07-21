import { Role } from '../../types/rbac';
import type { RoleMetadata } from '../types';

export const ROLE_METADATA = {
  [Role.SYSTEM_ADMIN]: {
    translationKey: 'roles.SYSTEM_ADMIN',
    descriptionKey: 'roles.SYSTEM_ADMIN_desc',
    color: 'error',
    icon: 'shield',
    order: 100,
  },
  [Role.ADMINISTRATOR]: {
    translationKey: 'roles.ADMINISTRATOR',
    descriptionKey: 'roles.ADMINISTRATOR_desc',
    color: 'warning',
    icon: 'admin_panel_settings',
    order: 80,
  },
  [Role.CONTENT_MANAGER]: {
    translationKey: 'roles.CONTENT_MANAGER',
    descriptionKey: 'roles.CONTENT_MANAGER_desc',
    color: 'info',
    icon: 'assignment',
    order: 60,
  },
  [Role.TEACHER]: {
    translationKey: 'roles.TEACHER',
    descriptionKey: 'roles.TEACHER_desc',
    color: 'primary',
    icon: 'school',
    order: 40,
  },
  [Role.STUDENT]: {
    translationKey: 'roles.STUDENT',
    descriptionKey: 'roles.STUDENT_desc',
    color: 'success',
    icon: 'person',
    order: 20,
  },
  [Role.PARENT]: {
    translationKey: 'roles.PARENT',
    descriptionKey: 'roles.PARENT_desc',
    color: 'secondary',
    icon: 'group',
    order: 10,
  },
} as const satisfies Record<Role, RoleMetadata>;

import { Role } from '../types/rbac';

export const hasRole = (roles: Role[], role: Role): boolean =>
  roles.includes(role);

export const hasAnyRole = (roles: Role[], allowed: Role[]): boolean =>
  allowed.some((r) => roles.includes(r));

export const hasAllRoles = (roles: Role[], required: Role[]): boolean =>
  required.every((r) => roles.includes(r));

export const getMenuRoles = (roles: Role[]): Role[] => {
  if (roles.includes(Role.SYSTEM_ADMIN)) {
    return [Role.SYSTEM_ADMIN, Role.ADMINISTRATOR, Role.CONTENT_MANAGER];
  }
  if (roles.includes(Role.ADMINISTRATOR)) {
    return [Role.ADMINISTRATOR, Role.CONTENT_MANAGER];
  }
  return roles;
};

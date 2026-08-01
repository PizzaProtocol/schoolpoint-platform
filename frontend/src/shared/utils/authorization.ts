/**
 * Role-based authorization utilities.
 *
 * @deprecated Import from `shared/rbac` instead — all role + permission
 * utilities are now unified there.
 */
export {
  hasRole,
  hasAnyRole,
  hasAllRoles,
  getMenuRoles,
} from '../rbac/utils/authorization';

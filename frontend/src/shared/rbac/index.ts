export { PermissionCode, type PermissionCodeValue, type KnownPermissionCode, type PermissionCode as PermissionCodeType } from './constants/permission-codes';
export { PermissionCatalog } from './constants/permissionCatalog';
export type { PermissionCatalogEntry } from './constants/permissionCatalog';
export { usePermissions } from './hooks/usePermissions';
export { PermissionGuard, type PermissionGuardMode } from './components/PermissionGuard';
export { GuardedRoute } from './components/GuardedRoute';
export {
  hasPermission,
  hasAnyPermission,
  hasAllPermissions,
  isAuthorized,
  hasRole,
  hasAnyRole,
  hasAllRoles,
  getMenuRoles,
  type AuthorizationMode,
} from './utils/authorization';
export { getRoleMetadata } from './utils/getRoleMetadata';
export { ROLE_METADATA } from './constants/roleMetadata';
export { getCategoryStyle } from './constants/permissionMetadata';
export type { CategoryStyle, KnownPermissionCategory } from './constants/permissionMetadata';
export type { RoleMetadata, RoleColor, RoleMetadataMap } from './types';
export { getLocalizedPermissionDisplayName, getLocalizedPermissionDescription } from './utils/localizePermission';
export type { PermissionTranslation, PermissionTranslations } from './types/permissionTranslation';

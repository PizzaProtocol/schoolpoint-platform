import { hasPermission, PermissionCode } from '../../../shared/rbac';

export interface OptionalAuthLike {
  isSystemAdmin?: boolean;
  user?: { permissions?: readonly string[] | null } | null;
}

/** True when the optional auth snapshot carries EXERCISE_EDIT (or SYSTEM_ADMIN). */
export function hasExerciseEditPermission(auth: OptionalAuthLike | null | undefined): boolean {
  if (!auth) return false;
  if (auth.isSystemAdmin === true) return true;
  const permissions = auth.user?.permissions ?? [];
  return hasPermission(permissions as readonly string[], PermissionCode.EXERCISE_EDIT);
}

export interface TextLayerFetchGate {
  /** Component mounted in read-only mode. */
  readOnly?: boolean;
  /** Auth snapshot (null outside provider / unknown session). */
  auth: OptionalAuthLike | null | undefined;
  /** InteractivePdfCard local preview role (only CONTENT_MANAGER is an author). */
  previewRole?: string;
}

/**
 * `/api/detect-text` is protected by EXERCISE_EDIT. Text-layer OCR/search
 * requests must never fire in read-only or preview/student contexts, otherwise
 * the browser receives avoidable 403 responses flooding the console.
 */
export function canFetchTextLayer({ readOnly = false, auth, previewRole }: TextLayerFetchGate): boolean {
  if (readOnly) return false;
  if (!hasExerciseEditPermission(auth)) return false;
  if (previewRole !== undefined && previewRole !== 'CONTENT_MANAGER') return false;
  return true;
}

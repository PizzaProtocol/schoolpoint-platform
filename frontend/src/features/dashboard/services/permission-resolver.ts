/*
 * =============================================================================
 * Permission Resolver
 * =============================================================================
 *
 * Maps a business Capability → PermissionCode[].
 *
 * Uses PermissionCode for infrastructure codes and string literals for
 * feature-specific permissions. The config (QuickActionDefinition) knows
 * nothing about RBAC.
 *
 * =============================================================================
 * TODO: SCHOOL_CREATE / SCHOOL_MANAGE
 *   The backend RBAC model does not currently include SCHOOL_CREATE or
 *   SCHOOL_MANAGE permissions. Only SCHOOLS_VIEW exists. As a result:
 *     - ADD_SCHOOL     resolves to SCHOOLS_VIEW (read permission for create)
 *     - IMPORT_SCHOOLS resolves to SCHOOLS_VIEW (same compromise)
 *   This is a KNOWN ARCHITECTURAL GAP. Once the backend defines
 *   SCHOOL_CREATE / SCHOOL_MANAGE, update this resolver.
 * =============================================================================
 */

import { PermissionCode } from '../../../auth/permissions/permission-codes';
import { Capability } from '../config/quick-actions.types';

const CAPABILITY_MAP: Record<Capability, readonly string[]> = {
  [Capability.ADD_SCHOOL]: ['SCHOOLS_VIEW'],
  [Capability.ADD_SUBJECT]: ['SUBJECT_MANAGE'],
  [Capability.ADD_PROGRAM]: ['PROGRAM_CREATE'],
  [Capability.ADD_TEACHER]: ['USER_CREATE'],
  [Capability.IMPORT_SCHOOLS]: ['SCHOOLS_VIEW'],
  [Capability.EXPORT_REPORT]: ['REPORT_EXPORT'],
  [Capability.ADD_GRADE_LEVEL]: ['GRADE_LEVELS_VIEW'],
  [Capability.CREATE_QUIZ]: [PermissionCode.QUIZ_CREATE],
  [Capability.IMPORT_QUESTIONS]: ['QUESTION_CREATE'],
  [Capability.ADD_QUESTION]: ['QUESTION_CREATE'],
  [Capability.CREATE_USER]: ['USER_CREATE'],
  [Capability.ADD_ADMINISTRATOR]: ['STAFF_CREATE'],
};

export function resolveCapability(capability: Capability): readonly string[] {
  const permissions = CAPABILITY_MAP[capability];
  if (!permissions) {
    if (typeof document !== 'undefined' && import.meta.env.DEV) {
      console.warn(`[PermissionResolver] Unknown capability: "${capability}". Returning empty permissions.`);
    }
    return [];
  }
  return permissions;
}

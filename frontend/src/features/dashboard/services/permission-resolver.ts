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
 */

import { PermissionCode } from '../../../shared/rbac';
import { Capability } from '../config/quick-actions.types';

const CAPABILITY_MAP: Record<Capability, readonly PermissionCode[]> = {
  [Capability.ADD_SCHOOL]: [PermissionCode.SCHOOL_VIEW],
  [Capability.ADD_SUBJECT]: [PermissionCode.SUBJECT_MANAGE],
  [Capability.ADD_PROGRAM]: [PermissionCode.PROGRAM_CREATE],
  [Capability.ADD_TEACHER]: [PermissionCode.USER_CREATE],
  [Capability.IMPORT_SCHOOLS]: [PermissionCode.SCHOOL_VIEW],
  [Capability.EXPORT_REPORT]: [PermissionCode.REPORT_GENERATE],
  [Capability.ADD_GRADE_LEVEL]: [PermissionCode.GRADE_LEVEL_VIEW],
  [Capability.CREATE_QUIZ]: [PermissionCode.QUIZ_CREATE],
  [Capability.IMPORT_QUESTIONS]: [PermissionCode.QUESTION_CREATE],
  [Capability.ADD_QUESTION]: [PermissionCode.QUESTION_CREATE],
  [Capability.CREATE_USER]: [PermissionCode.USER_CREATE],
  [Capability.ADD_ADMINISTRATOR]: [PermissionCode.SYSTEM_ADMIN_CREATE],
};

export function resolveCapability(capability: Capability): readonly PermissionCode[] {
  const permissions = CAPABILITY_MAP[capability];
  if (!permissions) {
    if (typeof document !== 'undefined' && import.meta.env.DEV) {
      console.warn(`[PermissionResolver] Unknown capability: "${capability}". Returning empty permissions.`);
    }
    return [];
  }
  return permissions;
}

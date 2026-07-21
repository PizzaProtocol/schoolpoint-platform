export enum QuickActionGroup {
  PLATFORM_ADMIN = 'PLATFORM_ADMIN',
  CONTENT_ADMIN = 'CONTENT_ADMIN',
  SYSTEM_ADMIN = 'SYSTEM_ADMIN',
}

export enum PermissionMatchMode {
  ALL = 'ALL',
  ANY = 'ANY',
}

export enum QuickActionIcon {
  SCHOOL = 'SCHOOL',
  SUBJECT = 'SUBJECT',
  PROGRAM = 'PROGRAM',
  USER = 'USER',
  IMPORT = 'IMPORT',
  EXPORT = 'EXPORT',
  ADD = 'ADD',
  GRADE_LEVEL = 'GRADE_LEVEL',
  QUIZ = 'QUIZ',
  QUESTION = 'QUESTION',
  VERIFIED_USER = 'VERIFIED_USER',
}

/*
 * =============================================================================
 * Capability — business action the user wants to perform.
 *
 * This is NOT a permission. A Capability describes a business intent.
 * The mapping to PermissionCode is handled by PermissionResolver,
 * isolating the config layer from RBAC implementation details.
 *
 * Convention:
 *   - Name describes the business action (ADD_SUBJECT, CREATE_QUIZ, etc.)
 *   - One Capability may map to multiple PermissionCodes
 *   - Changing RBAC never requires changing this enum
 * =============================================================================
 */
export enum Capability {
  ADD_SCHOOL = 'ADD_SCHOOL',
  ADD_SUBJECT = 'ADD_SUBJECT',
  ADD_PROGRAM = 'ADD_PROGRAM',
  ADD_TEACHER = 'ADD_TEACHER',
  IMPORT_SCHOOLS = 'IMPORT_SCHOOLS',
  EXPORT_REPORT = 'EXPORT_REPORT',
  ADD_GRADE_LEVEL = 'ADD_GRADE_LEVEL',
  CREATE_QUIZ = 'CREATE_QUIZ',
  IMPORT_QUESTIONS = 'IMPORT_QUESTIONS',
  ADD_QUESTION = 'ADD_QUESTION',
  CREATE_USER = 'CREATE_USER',
  ADD_ADMINISTRATOR = 'ADD_ADMINISTRATOR',
}

export type QuickActionId =
  | 'add-school'
  | 'add-subject'
  | 'add-program'
  | 'add-teacher'
  | 'import-schools'
  | 'export-report'
  | 'add-subject-content'
  | 'add-grade-level'
  | 'create-quiz'
  | 'import-questions'
  | 'add-question'
  | 'create-user'
  | 'add-administrator';

export interface QuickActionDefinition {
  readonly id: QuickActionId;
  readonly labelKey: string;
  readonly iconKey: QuickActionIcon;
  readonly path: string;
  readonly color: string;
  readonly capability: Capability;
  readonly permissionMode?: PermissionMatchMode;
  readonly group?: QuickActionGroup;
}

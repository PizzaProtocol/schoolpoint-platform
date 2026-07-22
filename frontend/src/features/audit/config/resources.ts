import type { ResourceType } from '../../../shared/audit/generated/ResourceType';
import type { MaterialSymbolName } from '../../../shared/design-system/components/MaterialSymbol';

export interface ResourceConfig {
  icon: MaterialSymbolName;
  labelKey: string;
}

export const RESOURCE_CONFIG: Record<ResourceType, ResourceConfig> = {
  USER: { icon: 'person', labelKey: 'audit.targetTypeUser' },
  ROLE: { icon: 'shield', labelKey: 'audit.targetTypeRole' },
  PERMISSION: { icon: 'lock', labelKey: 'audit.targetTypePermission' },
  SUBJECT: { icon: 'menu_book', labelKey: 'audit.targetTypeSubject' },
  SUBJECT_TYPE: { icon: 'tag', labelKey: 'audit.targetTypeCategory' },
  TOPIC: { icon: 'topic', labelKey: 'audit.targetTypeTopic' },
  SECTION: { icon: 'section', labelKey: 'audit.targetTypeSection' },
  LESSON: { icon: 'lesson', labelKey: 'audit.targetTypeLesson' },
  QUESTION: { icon: 'quiz', labelKey: 'audit.targetTypeQuestion' },
  QUIZ: { icon: 'quiz', labelKey: 'audit.targetTypeQuiz' },
  PROGRAM: { icon: 'program', labelKey: 'audit.targetTypeProgram' },
  CURRICULUM: { icon: 'curriculum', labelKey: 'audit.targetTypeCurriculum' },
  GRADE: { icon: 'grade', labelKey: 'audit.targetTypeGrade' },
  GRADE_SUBJECT: { icon: 'menu_book', labelKey: 'audit.targetTypeGradeSubject' },
  ACHIEVEMENT: { icon: 'stars', labelKey: 'audit.targetTypeAchievement' },
  SCHOOL: { icon: 'school', labelKey: 'audit.targetTypeSchool' },
  ORGANIZATION: { icon: 'business', labelKey: 'audit.targetTypeOrganization' },
  CLASS_LETTER: { icon: 'letter', labelKey: 'audit.targetTypeClassLetter' },
  CLASS_TEMPLATE: { icon: 'template', labelKey: 'audit.targetTypeClassTemplate' },
  SYSTEM_CONFIGURATION: { icon: 'settings', labelKey: 'audit.targetTypeSystemConfiguration' },
  FEATURE_FLAG: { icon: 'flag', labelKey: 'audit.targetTypeFeatureFlag' },
  PLATFORM_FEATURE: { icon: 'feature', labelKey: 'audit.targetTypePlatformFeature' },
  NAVIGATION: { icon: 'navigation', labelKey: 'audit.targetTypeNavigation' },
  EMAIL_TEMPLATE: { icon: 'email', labelKey: 'audit.targetTypeEmailTemplate' },
  DELEGATION_RULE: { icon: 'rule', labelKey: 'audit.targetTypeDelegationRule' },
  PERMISSION_GRANT: { icon: 'lock', labelKey: 'audit.targetTypePermissionGrant' },
  TOPIC_PROPOSAL: { icon: 'proposal', labelKey: 'audit.targetTypeTopicProposal' },
  USER_SETTINGS: { icon: 'settings', labelKey: 'audit.targetTypeUserSettings' },
  IMPORT: { icon: 'upload', labelKey: 'audit.targetTypeImport' },
  EXPORT: { icon: 'download', labelKey: 'audit.targetTypeExport' },
  BACKUP: { icon: 'backup', labelKey: 'audit.targetTypeBackup' },
  INVITATION: { icon: 'invitation', labelKey: 'audit.targetTypeInvitation' },
  SYSTEM: { icon: 'settings', labelKey: 'audit.targetTypeSystem' },
  UNKNOWN: { icon: 'unknown', labelKey: 'audit.targetTypeUnknown' },
  EDUCATION_SYSTEM: { icon: 'education', labelKey: 'audit.targetTypeEducationSystem' },
};

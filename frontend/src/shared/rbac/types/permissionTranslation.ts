export interface PermissionTranslation {
  displayName: string;
  description: string;
}

export type PermissionTranslations = Record<string, PermissionTranslation | undefined>;

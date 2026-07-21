export interface PermissionResponse {
  id: number;
  code: string;
  displayName: string;
  shortDescription: string;
  longDescription: string;
  category: string;
  domain: string;
  assignable: boolean;
  active: boolean;
  deprecated: boolean;
  replacementPermissionCode: string | null;
}

export interface PermissionCatalogResponse {
  version: string;
  permissions: PermissionResponse[];
}

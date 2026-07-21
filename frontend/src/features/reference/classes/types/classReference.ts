export interface ClassLetter {
  id: number;
  code: string;
  name: string;
  sortOrder: number;
  active: boolean;
}

export interface ClassTemplate {
  id: number;
  gradeLevelId: number;
  gradeLevelName: string;
  classLetterId: number;
  classLetterName: string;
  displayName: string;
  active: boolean;
}

export interface CreateClassLetterRequest {
  code: string;
  name: string;
  sortOrder: number;
}

export interface UpdateClassLetterRequest {
  name: string;
  sortOrder: number;
}

export interface CreateClassTemplateRequest {
  gradeLevelId: number;
  classLetterId: number;
}

export interface GenerateTemplatesRequest {
  gradeLevelIds: number[];
  classLetterIds: number[];
}

export const STATUS_FILTERS = {
  ALL: 'all',
  ACTIVE: 'active',
  INACTIVE: 'inactive',
} as const;

export type StatusFilter = (typeof STATUS_FILTERS)[keyof typeof STATUS_FILTERS];

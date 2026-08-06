import type { PageResponse } from '../../../../shared/api/types';

export interface GradeLevelEducationSystemRef {
  id: number;
  code: string;
  name: string;
}

export interface GradeLevelResponse {
  id: number;
  code: string;
  name: string;
  description: string | null;
  level: number | null;
  educationSystem: GradeLevelEducationSystemRef;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface GradeLevelDetailResponse {
  gradeLevel: GradeLevelResponse;
  programCount: number;
  subjectCount: number;
  canDelete: boolean;
  createdBy: number;
  updatedBy: number;
}

export type GradeLevelListResponse = PageResponse<GradeLevelResponse>;

export interface GradeLevelFilters {
  educationSystemId?: number;
  name?: string;
  isActive?: boolean | null;
  page: number;
  size: number;
}

export interface GradeLevelCreateRequest {
  name: string;
  description?: string | null;
  educationSystemId: number;
  sortOrder?: number | null;
}

export interface GradeLevelUpdateRequest {
  name: string;
  description?: string | null;
  sortOrder: number;
  isActive: boolean;
}

export type GradeLevel = Pick<
  GradeLevelResponse,
  'id' | 'code' | 'name' | 'sortOrder' | 'isActive' | 'level'
>;

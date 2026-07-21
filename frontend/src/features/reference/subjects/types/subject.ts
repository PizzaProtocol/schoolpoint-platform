export interface Subject {
  id: number;
  name: string;
  typeId: number;
  typeCode: string;
  typeName: string;
  learningAreaId?: number;
  learningAreaName?: string;
  sortOrder: number;
  active: boolean;
}

export interface SubjectType {
  id: number;
  name: string;
  code: string;
}

export interface LearningAreaOption {
  id: number;
  name: string;
}

export interface SubjectListResponse {
  content: Subject[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
}

export interface SubjectFilters {
  search?: string;
  active?: boolean | null;
  typeId?: number;
  learningAreaId?: number;
  page: number;
  size: number;
}

export interface CreateSubjectRequest {
  name: string;
  typeId: number;
  learningAreaId?: number;
  sortOrder: number;
}

export interface UpdateSubjectRequest {
  name: string;
  typeId: number;
  learningAreaId?: number;
  sortOrder: number;
  active: boolean;
}

export interface SubjectType {
  id: number;
  code: string;
  name: string;
  sortOrder: number;
  active: boolean;
}

export interface SubjectTypeListResponse {
  content: SubjectType[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
}

export interface SubjectTypeFilters {
  search?: string;
  active?: boolean | null;
  page: number;
  size: number;
}

export interface CreateSubjectTypeRequest {
  name: string;
  sortOrder: number;
}

export interface UpdateSubjectTypeRequest {
  name: string;
  sortOrder: number;
  active: boolean;
}

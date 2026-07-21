export interface SubjectType {
  id: number;
  code: string;
  name: string;
  sortOrder: number;
  active: boolean;
}

export interface Subject {
  id: number;
  name: string;
  typeId: number;
  typeCode: string;
  typeName: string;
  sortOrder: number;
  active: boolean;
}

export interface SubjectListResponse {
  content: Subject[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
  empty: boolean;
}

export interface CreateSubjectRequest {
  name: string;
  typeId: number;
}

export interface UpdateSubjectRequest {
  name: string;
}

export interface PatchSubjectRequest {
  name?: string;
  typeId?: number;
  sortOrder?: number;
  isActive?: boolean;
}

export interface CreateSubjectTypeRequest {
  code: string;
  name: string;
  sortOrder: number;
}

export interface UpdateSubjectTypeRequest {
  code: string;
  name: string;
  sortOrder: number;
}



export interface Program {
  id: number;
  name: string;
  code?: string;
  description?: string;
  sortOrder: number;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProgramListResponse {
  content: Program[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
}

export interface ProgramFilters {
  curriculumId?: number | null;
  search?: string;
  active?: boolean | null;
  page: number;
  size: number;
}

export interface CreateProgramRequest {
  name: string;
  code?: string;
  description?: string;
  sortOrder: number;
  active?: boolean;
}

export interface UpdateProgramRequest {
  name: string;
  code?: string;
  description?: string;
  sortOrder: number;
  active: boolean;
}

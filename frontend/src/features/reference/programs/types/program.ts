export interface Program {
  id: number;
  educationSystemId: number | null;
  educationSystemName: string | null;
  title: string;
  description: string | null;
  goals: string | null;
  currentVersion: number;
  publishedVersion: number | null;
  snapshotId: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface PageResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
}

export interface ProgramFilters {
  search?: string;
  page: number;
  size: number;
  educationSystemId?: number;
}

export interface CreateProgramRequest {
  educationSystemId: number;
  title: string;
  description?: string;
  goals?: string;
}

export interface UpdateProgramRequest {
  educationSystemId?: number | null;
  title: string;
  description?: string;
  goals?: string;
}

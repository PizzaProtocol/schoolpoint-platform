export interface LearningArea {
  id: number;
  code: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  sortOrder: number;
  active: boolean;
}

export interface LearningAreaListResponse {
  content: LearningArea[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
}

export interface LearningAreaFilters {
  search?: string;
  active?: boolean | null;
  page: number;
  size: number;
}

export interface CreateLearningAreaRequest {
  name: string;
  description?: string;
  icon?: string;
  color?: string;
  sortOrder: number;
}

export interface UpdateLearningAreaRequest {
  name: string;
  description?: string;
  icon?: string;
  color?: string;
  sortOrder: number;
  active: boolean;
}

export interface PatchLearningAreaRequest {
  name?: string;
  description?: string;
  icon?: string;
  color?: string;
  sortOrder?: number;
  active?: boolean;
}

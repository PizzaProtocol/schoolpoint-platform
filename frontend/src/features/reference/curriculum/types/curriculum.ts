export interface CurriculumEntry {
  id: number;
  gradeLevelId: number;
  gradeLevelCode: string;
  gradeLevelName: string;
  subjectId: number;
  subjectName: string;
  active: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateCurriculumRequest {
  gradeLevelId: number;
  subjectId: number;
  sortOrder: number;
}

export interface UpdateCurriculumRequest {
  sortOrder: number;
}

export interface CurriculumFilters {
  search?: string;
  gradeLevelId?: number | null;
  subjectId?: number | null;
  active?: boolean | null;
  page: number;
  size: number;
}

/* ─── Curriculum Grade Subject model ──────────────────────────────── */

/** Raw DTO from GET /api/v1/curriculum-grades/{id}/subjects */
export interface CurriculumGradeSubjectResponse {
  id: number;
  subjectId: number;
  subjectName: string;
  sortOrder: number;
  active: boolean;
}

/** Frontend model */
export interface CurriculumGradeSubject {
  id: number;
  subjectId: number;
  subjectName: string;
  sortOrder: number;
  active: boolean;
}

export function toCurriculumGradeSubject(dto: CurriculumGradeSubjectResponse): CurriculumGradeSubject {
  return {
    id: dto.id,
    subjectId: dto.subjectId,
    subjectName: dto.subjectName,
    sortOrder: dto.sortOrder,
    active: dto.active,
  };
}

export interface AddSubjectRequest {
  subjectId: number;
  sortOrder: number;
}

export interface UpdateSubjectRequest {
  sortOrder?: number;
  active?: boolean;
}

/** API contract for PUT /curriculum-grades/{id}/subjects/reorder */
export interface ReorderItem {
  id: number;
  sortOrder: number;
}



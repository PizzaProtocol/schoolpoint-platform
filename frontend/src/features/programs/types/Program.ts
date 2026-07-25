export type ProgramStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export interface Program {
  id: number;
  name: string;
  code: string;
  description?: string | null;
  educationSystemId: number;
  educationSystemName?: string;
  status: ProgramStatus;
  gradeSubjectsCount?: number;
  topicsCount?: number;
  lessonsCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateProgramRequest {
  name: string;
  code: string;
  description?: string;
  educationSystemId: number;
}

export interface UpdateProgramRequest {
  name?: string;
  code?: string;
  description?: string;
  status?: ProgramStatus;
}

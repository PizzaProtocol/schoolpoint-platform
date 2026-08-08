export type ContextProgramStatus = 'DRAFT' | 'PUBLISHED';

export interface ContextProgram {
  id: number;
  name: string;
  educationSystemId?: number;
  isArchived?: boolean;
  status: ContextProgramStatus;
}

export interface ContextSubject {
  id: number;
  name: string;
}

export interface ContextGrade {
  id: number;
  name: string;
}

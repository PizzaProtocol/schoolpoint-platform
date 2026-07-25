export interface SchoolContext {
  readonly id: number;
  readonly name: string;
}

export interface EducationSystemContext {
  readonly id: number;
  readonly code: string;
  readonly name: string;
}

export interface UserContextResponse {
  readonly school: SchoolContext | null;
}

export interface ExecutionContext {
  readonly school: SchoolContext | null;
  readonly educationSystem: EducationSystemContext | null;
}

export type SchoolViewMode = 'CURRENT' | 'ALL';

export interface ViewScope {
  readonly schoolMode: SchoolViewMode;
}

export interface ContextState {
  readonly execution: ExecutionContext;
  readonly view: ViewScope;
  readonly loading: boolean;
  readonly initialized: boolean;
}

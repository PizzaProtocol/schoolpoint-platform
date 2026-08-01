export interface EducationSystemStats {
  learningAreas: number;
  subjects: number;
  programs: number;
  schoolsCount: number;
  classesWithOverride: number;
}

export interface EducationSystem {
  id: number;
  code: string;
  name: string;
  description: string;
  active: boolean;
  stats?: EducationSystemStats;
  readiness?: 'CONFIGURED' | 'PARTIALLY_CONFIGURED' | 'NOT_CONFIGURED';
}

export type EducationSystemReadiness = 'ready' | 'needs_config' | 'not_configured';

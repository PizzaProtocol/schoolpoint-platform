export interface EducationSystemStats {
  learningAreas: number;
  subjects: number;
  curricula: number;
  gradeScales: number;
  schoolsCount: number;
  classesWithOverride: number;
}

export interface EducationSystemEnvironmentStatus {
  learningAreas: boolean;
  subjects: boolean;
  curriculum: boolean;
  gradeScale: boolean;
  academicCalendar: boolean;
  assessmentPolicy: boolean;
  attendanceRules: boolean;
  achievementRules: boolean;
}

export interface EducationSystem {
  id: number;
  code: string;
  name: string;
  description: string;
  active: boolean;
  stats?: EducationSystemStats;
  environmentStatus?: EducationSystemEnvironmentStatus;
}

export type EducationSystemReadiness = 'ready' | 'needs_config' | 'not_configured';

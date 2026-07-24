import type { EducationSystem, EducationSystemReadiness } from '../types/educationSystem';

export function computeReadiness(system: EducationSystem): EducationSystemReadiness {
  const env = system.environmentStatus;
  if (!env) return 'not_configured';
  const hasCore = env.learningAreas && env.subjects;
  const hasGrade = env.gradeScale;
  if (hasCore && hasGrade) return 'ready';
  if (hasCore || env.learningAreas || env.subjects) return 'needs_config';
  return 'not_configured';
}

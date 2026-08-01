import type { EducationSystem, EducationSystemReadiness } from '../types/educationSystem';

export function computeReadiness(system: EducationSystem): EducationSystemReadiness {
  switch (system.readiness) {
    case 'CONFIGURED':
      return 'ready';
    case 'PARTIALLY_CONFIGURED':
      return 'needs_config';
    default:
      return 'not_configured';
  }
}

import { useMemo } from 'react';
import type { GradeLevel } from '../../../../../reference/grade-levels/types/gradeLevel';
import type { ProgramGradeStructure } from '../../../types/Program';

export function useAvailableGradeLevels(
  gradeLevels: GradeLevel[],
  grades: ProgramGradeStructure[],
) {
  return useMemo(() => {
    const existing = new Set(grades.map((g) => g.gradeLevelId));
    return gradeLevels.filter((g) => !existing.has(g.id));
  }, [gradeLevels, grades]);
}

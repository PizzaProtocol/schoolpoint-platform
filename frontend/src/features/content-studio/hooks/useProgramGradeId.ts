import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../shared/api/endpoints';
import type { ProgramGradeStructure } from '../../platform-administration/programs/types/Program';

interface ProgramStructureGrades {
  grades: ProgramGradeStructure[];
}

function fetchProgramStructure(programId: number): Promise<ProgramStructureGrades> {
  return apiClient.get<ProgramStructureGrades>(
    API_ENDPOINTS.content.programStructure(programId),
  );
}

export function useProgramGradeId(
  programId: number | undefined,
  gradeLevelId: number | undefined,
) {
  return useQuery({
    queryKey: ['content', 'programGradeId', programId, gradeLevelId],
    queryFn: async () => {
      if (!programId || !gradeLevelId) return null;
      const structure = await fetchProgramStructure(programId);
      const grade = structure.grades.find((g) => g.gradeLevelId === gradeLevelId);
      return grade?.programGradeId ?? null;
    },
    enabled: programId != null && gradeLevelId != null,
    staleTime: 60_000,
  });
}

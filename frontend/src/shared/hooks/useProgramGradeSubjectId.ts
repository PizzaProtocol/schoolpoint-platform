import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../api/client/ApiClient';
import { API_ENDPOINTS } from '../api/endpoints';

interface ProgramGradeSubjectNode {
  id: number;
  subjectId: number;
}

interface ProgramGradeNode {
  programGradeId: number;
  gradeLevelId: number;
  subjects: ProgramGradeSubjectNode[];
}

interface ProgramStructureResponse {
  grades: ProgramGradeNode[];
}

function fetchProgramStructure(programId: number): Promise<ProgramStructureResponse> {
  return apiClient.get<ProgramStructureResponse>(
    API_ENDPOINTS.content.programStructure(programId),
  );
}

export function useProgramGradeSubjectId(
  programId: number | undefined,
  gradeLevelId: number | undefined,
  subjectId: number | undefined,
) {
  return useQuery({
    queryKey: ['content', 'programGradeSubjectId', programId, gradeLevelId, subjectId],
    queryFn: async () => {
      if (!programId || !gradeLevelId || !subjectId) return null;
      const structure = await fetchProgramStructure(programId);
      const grade = structure.grades.find((g) => g.gradeLevelId === gradeLevelId);
      const subject = grade?.subjects.find((s) => s.subjectId === subjectId);
      return subject?.id ?? null;
    },
    enabled: programId != null && gradeLevelId != null && subjectId != null,
    staleTime: 60_000,
  });
}
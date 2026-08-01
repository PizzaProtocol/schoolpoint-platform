import { apiClient } from '../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../shared/api/endpoints';
import type { ContextProgram, ContextSubject, ContextGrade }
  from '../../../shared/api/types/content-context.types';

export const contextProgramsApi = {
  listPrograms: (): Promise<ContextProgram[]> => {
    return apiClient.get<ContextProgram[]>(API_ENDPOINTS.contentContext.programs);
  },

  listSubjects: (programId: number): Promise<ContextSubject[]> => {
    return apiClient.get<ContextSubject[]>(API_ENDPOINTS.contentContext.subjects(programId));
  },

  listGrades: (programId: number, subjectId: number): Promise<ContextGrade[]> => {
    return apiClient.get<ContextGrade[]>(
      API_ENDPOINTS.contentContext.grades(programId, subjectId),
    );
  },

  listGradesByProgram: (programId: number): Promise<ContextGrade[]> => {
    return apiClient.get<ContextGrade[]>(
      API_ENDPOINTS.contentContext.gradesByProgram(programId),
    );
  },

  listSubjectsByGrade: (programId: number, gradeId: number): Promise<ContextSubject[]> => {
    return apiClient.get<ContextSubject[]>(
      API_ENDPOINTS.contentContext.subjectsByGrade(programId, gradeId),
    );
  },
};

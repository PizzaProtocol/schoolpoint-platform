import { apiClient } from '../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../shared/api/endpoints';
import type {
  Program, CreateProgramRequest, UpdateProgramRequest,
  ProgramGrade, ProgramGradeSubject, UpdateGradesRequest, AddSubjectRequest,
} from '../types/Program';

export const programsApi = {
  list: (search?: string, educationSystemId?: number): Promise<Program[]> => {
    if (educationSystemId) {
      return apiClient.get<Program[] | { content: Program[] }>(
        API_ENDPOINTS.content.programsByEducationSystem(educationSystemId),
      ).then((data) => Array.isArray(data) ? data : data.content);
    }
    const params = search ? { search } : undefined;
    return apiClient.get<Program[] | { content: Program[] }>(
      API_ENDPOINTS.content.programs, { params },
    ).then((data) => Array.isArray(data) ? data : data.content);
  },

  getById: (id: number): Promise<Program> => {
    return apiClient.get<Program>(API_ENDPOINTS.content.program(id));
  },

  create: (data: CreateProgramRequest): Promise<Program> => {
    return apiClient.post<Program>(API_ENDPOINTS.content.programs, data);
  },

  update: (id: number, data: UpdateProgramRequest): Promise<Program> => {
    return apiClient.put<Program>(API_ENDPOINTS.content.program(id), data);
  },

  delete: (id: number): Promise<void> => {
    return apiClient.delete(API_ENDPOINTS.content.program(id)).then(() => undefined);
  },

  publish: (id: number): Promise<Program> => {
    return apiClient.post<Program>(API_ENDPOINTS.content.programPublish(id));
  },

  archive: (id: number): Promise<Program> => {
    return apiClient.post<Program>(API_ENDPOINTS.content.programArchive(id));
  },

  restore: (id: number): Promise<Program> => {
    return apiClient.post<Program>(API_ENDPOINTS.content.programRestore(id));
  },

  getGrades: (programId: number): Promise<ProgramGrade[]> => {
    return apiClient.get<ProgramGrade[]>(API_ENDPOINTS.content.programGrades(programId));
  },

  updateGrades: (programId: number, data: UpdateGradesRequest): Promise<ProgramGrade[]> => {
    return apiClient.put<ProgramGrade[]>(API_ENDPOINTS.content.programGrades(programId), data);
  },

  getSubjects: (programId: number): Promise<ProgramGradeSubject[]> => {
    return apiClient.get<ProgramGradeSubject[]>(API_ENDPOINTS.content.programSubjects(programId));
  },

  addSubject: (programId: number, data: AddSubjectRequest): Promise<ProgramGradeSubject[]> => {
    return apiClient.post<ProgramGradeSubject[]>(API_ENDPOINTS.content.programSubjects(programId), data);
  },

  deleteSubject: (programId: number, subjectId: number): Promise<void> => {
    return apiClient.delete(
      API_ENDPOINTS.content.programSubject(programId, subjectId),
    ).then(() => undefined);
  },
};
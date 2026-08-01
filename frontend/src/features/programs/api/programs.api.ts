import { apiClient } from '../../../shared/api/client/ApiClient';
import type {
  Program, CreateProgramRequest, UpdateProgramRequest,
  ProgramGrade, ProgramGradeSubject, UpdateGradesRequest, AddSubjectRequest,
} from '../types/Program';

const ENDPOINT = '/api/v1/programs';

export const programsApi = {
  list: (search?: string, educationSystemId?: number): Promise<Program[]> => {
    if (educationSystemId) {
      return apiClient.get<Program[] | { content: Program[] }>(
        `${ENDPOINT}/by-education-system/${educationSystemId}`,
      ).then((data) => Array.isArray(data) ? data : data.content);
    }
    const params = search ? { search } : undefined;
    return apiClient.get<Program[] | { content: Program[] }>(ENDPOINT, { params }).then((data) =>
      Array.isArray(data) ? data : data.content,
    );
  },

  getById: (id: number): Promise<Program> => {
    return apiClient.get<Program>(`${ENDPOINT}/${id}`);
  },

  create: (data: CreateProgramRequest): Promise<Program> => {
    return apiClient.post<Program>(ENDPOINT, data);
  },

  update: (id: number, data: UpdateProgramRequest): Promise<Program> => {
    return apiClient.put<Program>(`${ENDPOINT}/${id}`, data);
  },

  delete: (id: number): Promise<void> => {
    return apiClient.delete(`${ENDPOINT}/${id}`).then(() => undefined);
  },

  publish: (id: number): Promise<Program> => {
    return apiClient.post<Program>(`${ENDPOINT}/${id}/publish`);
  },

  archive: (id: number): Promise<Program> => {
    return apiClient.post<Program>(`${ENDPOINT}/${id}/archive`);
  },

  restore: (id: number): Promise<Program> => {
    return apiClient.post<Program>(`${ENDPOINT}/${id}/restore`);
  },

  getGrades: (programId: number): Promise<ProgramGrade[]> => {
    return apiClient.get<ProgramGrade[]>(`${ENDPOINT}/${programId}/grades`);
  },

  updateGrades: (programId: number, data: UpdateGradesRequest): Promise<ProgramGrade[]> => {
    return apiClient.put<ProgramGrade[]>(`${ENDPOINT}/${programId}/grades`, data);
  },

  getSubjects: (programId: number): Promise<ProgramGradeSubject[]> => {
    return apiClient.get<ProgramGradeSubject[]>(`${ENDPOINT}/${programId}/subjects`);
  },

  addSubject: (programId: number, data: AddSubjectRequest): Promise<ProgramGradeSubject[]> => {
    return apiClient.post<ProgramGradeSubject[]>(`${ENDPOINT}/${programId}/subjects`, data);
  },

  deleteSubject: (programId: number, subjectId: number): Promise<void> => {
    return apiClient.delete(`${ENDPOINT}/${programId}/subjects/${subjectId}`).then(() => undefined);
  },
};

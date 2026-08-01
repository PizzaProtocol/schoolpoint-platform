import { apiClient } from '../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../shared/api/endpoints';
import type {
  Curriculum, CreateCurriculumRequest, UpdateCurriculumRequest,
} from '../types/Curriculum';

export const curriculumsApi = {
  listBySubject: (subjectId: number): Promise<Curriculum[]> => {
    return apiClient.get<Curriculum[]>(API_ENDPOINTS.content.programGradeSubjectCurriculums(subjectId));
  },

  listByProgram: (programId: number): Promise<Curriculum[]> => {
    return apiClient.get<Curriculum[]>(API_ENDPOINTS.content.curriculumsByProgram(programId));
  },

  getById: (id: number): Promise<Curriculum> => {
    return apiClient.get<Curriculum>(API_ENDPOINTS.content.curriculum(id));
  },

  create: (data: CreateCurriculumRequest): Promise<Curriculum> => {
    return apiClient.post<Curriculum>(API_ENDPOINTS.content.curriculums, data);
  },

  update: (id: number, data: UpdateCurriculumRequest): Promise<Curriculum> => {
    return apiClient.put<Curriculum>(API_ENDPOINTS.content.curriculum(id), data);
  },

  delete: (id: number): Promise<void> => {
    return apiClient.delete(API_ENDPOINTS.content.curriculum(id)).then(() => undefined);
  },

  publish: (id: number): Promise<Curriculum> => {
    return apiClient.post<Curriculum>(API_ENDPOINTS.content.curriculumPublish(id));
  },

  archive: (id: number): Promise<Curriculum> => {
    return apiClient.post<Curriculum>(API_ENDPOINTS.content.curriculumArchive(id));
  },

  restore: (id: number): Promise<Curriculum> => {
    return apiClient.post<Curriculum>(API_ENDPOINTS.content.curriculumRestore(id));
  },
};

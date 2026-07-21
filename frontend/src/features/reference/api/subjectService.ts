import { axiosClient } from '../../../shared/api/axios-client';
import type {
  Subject,
  SubjectListResponse,
  SubjectType,
  CreateSubjectRequest,
  UpdateSubjectRequest,
  PatchSubjectRequest,
  CreateSubjectTypeRequest,
  UpdateSubjectTypeRequest,
} from '../types/subject';
import type { LookupItem } from '../../../shared/types/lookup';

const SUBJECTS_ENDPOINT = '/api/v1/subjects';
const SUBJECT_TYPES_ENDPOINT = '/api/v1/subject-types';

export const subjectService = {
  // Subjects
  list: async (search?: string, page = 0, size = 20, sort = 'name'): Promise<SubjectListResponse> => {
    const params = new URLSearchParams();
    if (search) params.append('search', search);
    params.append('page', String(page));
    params.append('size', String(size));
    params.append('sort', sort);
    const response = await axiosClient.get<SubjectListResponse>(`${SUBJECTS_ENDPOINT}?${params}`);
    return response.data;
  },

  getById: async (id: number): Promise<Subject> => {
    const response = await axiosClient.get<Subject>(`${SUBJECTS_ENDPOINT}/${id}`);
    return response.data;
  },

  create: async (data: CreateSubjectRequest): Promise<Subject> => {
    const response = await axiosClient.post<Subject>(SUBJECTS_ENDPOINT, data);
    return response.data;
  },

  update: async (id: number, data: UpdateSubjectRequest): Promise<Subject> => {
    const response = await axiosClient.put<Subject>(`${SUBJECTS_ENDPOINT}/${id}`, data);
    return response.data;
  },

  partialUpdate: async (id: number, data: PatchSubjectRequest): Promise<Subject> => {
    const response = await axiosClient.patch<Subject>(`${SUBJECTS_ENDPOINT}/${id}`, data);
    return response.data;
  },

  lookup: async (): Promise<LookupItem[]> => {
    // TODO: заменить на GET /api/v1/subjects/lookup после реализации backend endpoint
    const response = await axiosClient.get<SubjectListResponse>(`${SUBJECTS_ENDPOINT}?size=1000`);
    return response.data.content.map((s) => ({
      id: s.id,
      name: s.name,
    }));
  },

  delete: async (id: number): Promise<void> => {
    await axiosClient.delete(`${SUBJECTS_ENDPOINT}/${id}`);
  },

  // Subject Types
  listTypes: async (): Promise<SubjectType[]> => {
    const response = await axiosClient.get<SubjectType[]>(SUBJECT_TYPES_ENDPOINT);
    return response.data;
  },

  getTypeById: async (id: number): Promise<SubjectType> => {
    const response = await axiosClient.get<SubjectType>(`${SUBJECT_TYPES_ENDPOINT}/${id}`);
    return response.data;
  },

  createType: async (data: CreateSubjectTypeRequest): Promise<SubjectType> => {
    const response = await axiosClient.post<SubjectType>(SUBJECT_TYPES_ENDPOINT, data);
    return response.data;
  },

  updateType: async (id: number, data: UpdateSubjectTypeRequest): Promise<SubjectType> => {
    const response = await axiosClient.put<SubjectType>(`${SUBJECT_TYPES_ENDPOINT}/${id}`, data);
    return response.data;
  },

  deleteType: async (id: number): Promise<void> => {
    await axiosClient.delete(`${SUBJECT_TYPES_ENDPOINT}/${id}`);
  },
};

import { axiosClient } from '../../../../shared/api/axios-client';
import type {
  CurriculumGradeSubjectResponse,
  CurriculumGradeSubject,
  AddSubjectRequest,
  UpdateSubjectRequest,
  ReorderItem,
} from '../types/curriculum';
import { toCurriculumGradeSubject } from '../types/curriculum';

const ENDPOINT = '/api/v1/curriculum-grades';

export const curriculumGradeSubjectApi = {
  getByCurriculumGrade: async (curriculumGradeId: number): Promise<CurriculumGradeSubject[]> => {
    const response = await axiosClient.get<CurriculumGradeSubjectResponse[]>(
      `${ENDPOINT}/${curriculumGradeId}/subjects`,
    );
    return response.data.map(toCurriculumGradeSubject);
  },

  create: async (curriculumGradeId: number, data: AddSubjectRequest): Promise<CurriculumGradeSubject> => {
    const response = await axiosClient.post<CurriculumGradeSubjectResponse>(
      `${ENDPOINT}/${curriculumGradeId}/subjects`,
      data,
    );
    return toCurriculumGradeSubject(response.data);
  },

  update: async (curriculumGradeId: number, id: number, data: UpdateSubjectRequest): Promise<CurriculumGradeSubject> => {
    const response = await axiosClient.patch<CurriculumGradeSubjectResponse>(
      `${ENDPOINT}/${curriculumGradeId}/subjects/${id}`,
      data,
    );
    return toCurriculumGradeSubject(response.data);
  },

  reorder: async (curriculumGradeId: number, items: ReorderItem[]): Promise<CurriculumGradeSubject[]> => {
    const response = await axiosClient.put<CurriculumGradeSubjectResponse[]>(
      `${ENDPOINT}/${curriculumGradeId}/subjects/reorder`,
      items,
    );
    return response.data.map(toCurriculumGradeSubject);
  },

  archive: async (curriculumGradeId: number, id: number): Promise<CurriculumGradeSubject> => {
    const response = await axiosClient.post<CurriculumGradeSubjectResponse>(
      `${ENDPOINT}/${curriculumGradeId}/subjects/${id}/archive`,
    );
    return toCurriculumGradeSubject(response.data);
  },

  restore: async (curriculumGradeId: number, id: number): Promise<CurriculumGradeSubject> => {
    const response = await axiosClient.post<CurriculumGradeSubjectResponse>(
      `${ENDPOINT}/${curriculumGradeId}/subjects/${id}/restore`,
    );
    return toCurriculumGradeSubject(response.data);
  },

  remove: async (curriculumGradeId: number, id: number): Promise<void> => {
    await axiosClient.delete(`${ENDPOINT}/${curriculumGradeId}/subjects/${id}`);
  },
};

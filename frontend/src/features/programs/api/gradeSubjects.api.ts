import { axiosClient } from '../../../shared/api/axios-client';
import type { GradeSubject, CreateGradeSubjectRequest } from '../types/GradeSubject';

const ENDPOINT = '/api/v1/grade-subjects';

interface GradeSubjectResponse {
  id: number;
  programId: number;
  programTitle: string;
  subjectId: number;
  subjectName: string;
  gradeId: number;
  gradeName: string;
  code: string;
  title: string;
  description: string | null;
  sortOrder: number;
  currentVersion: number;
  publishedVersion: number | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

function mapGradeSubject(r: GradeSubjectResponse): GradeSubject {
  return {
    id: r.id,
    programId: r.programId,
    subjectId: r.subjectId,
    subjectName: r.subjectName,
    gradeId: r.gradeId,
    gradeName: r.gradeName,
    topicCount: undefined,
    createdAt: r.createdAt,
  };
}

export const gradeSubjectsApi = {
  listByProgram: (programId: number): Promise<GradeSubject[]> => {
    return axiosClient
      .get<{ content: GradeSubjectResponse[] }>(`${ENDPOINT}/by-program/${programId}`)
      .then((r) => r.data.content.map(mapGradeSubject));
  },

  getById: (id: number): Promise<GradeSubject> => {
    return axiosClient.get<GradeSubjectResponse>(`${ENDPOINT}/${id}`).then((r) => mapGradeSubject(r.data));
  },

  create: (data: CreateGradeSubjectRequest): Promise<GradeSubject> => {
    const body = {
      programId: data.programId,
      subjectId: data.subjectId,
      gradeId: data.gradeId,
      code: `gs-${data.subjectId}-${data.gradeId}`,
      title: `${data.subjectId}`,
      sortOrder: 1,
    };
    return axiosClient.post<GradeSubjectResponse>(ENDPOINT, body).then((r) => mapGradeSubject(r.data));
  },

  update: (id: number, data: { title?: string; description?: string | null }): Promise<GradeSubject> => {
    return axiosClient.put<GradeSubjectResponse>(`${ENDPOINT}/${id}`, data).then((r) => mapGradeSubject(r.data));
  },

  delete: (id: number): Promise<void> => {
    return axiosClient.delete(`${ENDPOINT}/${id}`).then(() => undefined);
  },
};

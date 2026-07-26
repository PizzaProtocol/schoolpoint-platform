import { axiosClient } from '../../../shared/api/axios-client';
import type {
  GradeSubjectResponse,
} from './gradeSubjects.dto';
import type { GradeSubject, GradeSubjectWithCurriculum, CreateGradeSubjectRequest } from '../types/GradeSubject';
import { toGradeSubject, toGradeSubjectWithCurriculum } from './gradeSubjects.mapper';

const ENDPOINT = '/api/v1/grade-subjects';

function extractContent(r: GradeSubjectResponse[] | { content: GradeSubjectResponse[] }) {
  return Array.isArray(r) ? r : r.content;
}

function listByProgramInternal<T>(programId: number, map: (r: GradeSubjectResponse) => T): Promise<T[]> {
  return axiosClient
    .get<GradeSubjectResponse[] | { content: GradeSubjectResponse[] }>(`${ENDPOINT}/by-program/${programId}`)
    .then((r) => extractContent(r.data).map(map));
}

export const gradeSubjectsApi = {
  listByProgram: (programId: number): Promise<GradeSubject[]> =>
    listByProgramInternal(programId, toGradeSubject),

  listByProgramFull: (programId: number): Promise<GradeSubjectWithCurriculum[]> =>
    listByProgramInternal(programId, toGradeSubjectWithCurriculum),

  getById: (id: number): Promise<GradeSubject> =>
    axiosClient.get<GradeSubjectResponse>(`${ENDPOINT}/${id}`).then((r) => toGradeSubject(r.data)),

  create: (data: CreateGradeSubjectRequest): Promise<GradeSubject> =>
    axiosClient.post<GradeSubjectResponse>(ENDPOINT, data).then((r) => toGradeSubject(r.data)),

  update: (id: number, data: { title?: string; description?: string | null }): Promise<GradeSubject> =>
    axiosClient.put<GradeSubjectResponse>(`${ENDPOINT}/${id}`, data).then((r) => toGradeSubject(r.data)),

  delete: (id: number): Promise<void> =>
    axiosClient.delete(`${ENDPOINT}/${id}`).then(() => undefined),
};

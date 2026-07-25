import { axiosClient } from '../../../shared/api/axios-client';
import type { InternalAxiosRequestConfig } from 'axios';
import type {
  CurriculumLookup,
  ProgramLookup,
  SectionLookup,
  LessonLookup,
} from '../types/cascade';

interface PageContent<T> {
  content: T[];
}

export const cascadeApi = {
  programs: () =>
    axiosClient.get<PageContent<ProgramLookup>>('/api/v1/programs?page=0&size=100'),

  curricula: (programId: number) =>
    axiosClient.get<PageContent<CurriculumLookup>>(`/api/v1/grade-subjects/by-program/${programId}?page=0&size=100`)
      .then(r => ({ ...r, data: r.data.content as unknown as CurriculumLookup[] })),

  topics: (gradeSubjectId: number) =>
    axiosClient.get<PageContent<unknown>>(`/api/v1/topics/by-grade-subject/${gradeSubjectId}?page=0&size=100`),

  sections: () =>
    Promise.resolve({ data: [] as SectionLookup[], status: 200, statusText: 'OK', headers: {}, config: {} as InternalAxiosRequestConfig }),

  lessons: (sectionId: number) =>
    axiosClient.get<PageContent<LessonLookup>>(`/api/v1/lessons/by-topic/${sectionId}?page=0&size=100`)
      .then(r => ({ ...r, data: r.data.content as unknown as LessonLookup[] })),
};

import { axiosClient } from '../../../shared/api/axios-client';
import type {
  CurriculumLookup,
  ProgramLookup,
  CurriculumGradeLookup,
  CurriculumGradeSubjectLookup,
  SectionLookup,
  LessonLookup,
} from '../types/cascade';
import type { CurriculumTopic } from '../../reference/topics/types/topics.types';

interface PageContent<T> {
  content: T[];
}

export const cascadeApi = {
  programs: () =>
    axiosClient.get<PageContent<ProgramLookup>>('/api/v1/programs?page=0&size=100'),

  curricula: (programId: number) =>
    axiosClient.get<CurriculumLookup[]>(`/api/v1/programs/${programId}/curricula`),

  grades: (curriculumId: number) =>
    axiosClient.get<CurriculumGradeLookup[]>(`/api/v1/curricula/${curriculumId}/grades`),

  subjects: (curriculumGradeId: number) =>
    axiosClient.get<CurriculumGradeSubjectLookup[]>(`/api/v1/curriculum-grades/${curriculumGradeId}/subjects`),

  topics: (curriculumGradeSubjectId: number) =>
    axiosClient.get<CurriculumTopic[]>(`/api/v1/curriculum-grade-subjects/${curriculumGradeSubjectId}/topics`),

  sections: (topicId: number) =>
    axiosClient.get<SectionLookup[]>(`/api/v1/topics/${topicId}/sections`),

  lessons: (sectionId: number) =>
    axiosClient.get<LessonLookup[]>(`/api/v1/sections/${sectionId}/lessons`),
};

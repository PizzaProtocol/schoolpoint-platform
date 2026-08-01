import { apiClient } from '../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../shared/api/endpoints';
import type { Program } from '../../programs/types/Program';
import type { Curriculum } from '../../programs/types/Curriculum';
import type { Topic } from '../../programs/types/Topic';
import type { Lesson } from '../../programs/types/Lesson';

export const cascadeApi = {
  programs: () =>
    apiClient.get<Program[] | { content: Program[] }>(API_ENDPOINTS.reference.programs)
      .then((data) => (Array.isArray(data) ? data : data.content)),

  curricula: (programId: number) =>
    apiClient.get<Curriculum[]>(API_ENDPOINTS.content.curriculumsByProgram(programId)),

  topics: (curriculumId: number) =>
    apiClient.get<Topic[]>(API_ENDPOINTS.content.curriculumTopics(curriculumId)),

  lessons: (topicId: number) =>
    apiClient.get<Lesson[]>(API_ENDPOINTS.content.topicLessons(topicId)),
};

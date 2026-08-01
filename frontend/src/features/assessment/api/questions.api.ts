import { apiClient } from '../../../shared/api/client/ApiClient';
import type { UUID, Question, PageResponse, QuestionFilters, CreateQuestionRequest } from '../types/question';

const ENDPOINT = '/api/v1/questions';

export const questionsApi = {
  list(filters: QuestionFilters): Promise<PageResponse<Question>> {
    const params: Record<string, string | number | undefined> = {
      page: Math.max(0, filters.page - 1),
      size: filters.size,
      search: filters.search,
      subjectId: filters.subjectId,
      topicId: filters.topicId,
      chapterId: filters.chapterId,
      type: filters.type,
      status: filters.status,
      difficultyMin: filters.difficultyMin,
      difficultyMax: filters.difficultyMax,
      contentScope: filters.contentScope,
      tagIds: filters.tagIds?.join(','),
    };
    Object.keys(params).forEach((k) => { if (params[k] === undefined) delete params[k]; });

    return apiClient.get<PageResponse<Question>>(ENDPOINT, { params });
  },

  getById(id: UUID): Promise<Question> {
    return apiClient.get<Question>(`${ENDPOINT}/${id}`);
  },

  create(data: CreateQuestionRequest): Promise<Question> {
    return apiClient.post<Question>(ENDPOINT, data);
  },

  delete(id: UUID): Promise<void> {
    return apiClient.delete(`${ENDPOINT}/${id}`);
  },
};

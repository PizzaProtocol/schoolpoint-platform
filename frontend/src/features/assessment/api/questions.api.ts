import { axiosClient } from '../../../shared/api/axios-client';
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

    return axiosClient.get<PageResponse<Question>>(ENDPOINT, { params })
      .then((r) => r.data);
  },

  getById(id: UUID): Promise<Question> {
    return axiosClient.get<Question>(`${ENDPOINT}/${id}`).then((r) => r.data);
  },

  create(data: CreateQuestionRequest): Promise<Question> {
    return axiosClient.post<Question>(ENDPOINT, data).then((r) => r.data);
  },

  delete(id: UUID): Promise<void> {
    return axiosClient.delete(`${ENDPOINT}/${id}`);
  },
};

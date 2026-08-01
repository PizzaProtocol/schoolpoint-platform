import { apiClient } from '../../../../shared/api/client/ApiClient';
import type { PageResponse, QuestionFilters, CreateQuestionRequest, BulkOperationResponse, BulkUpdateRequest } from '../../shared/model';
import type { UUID, Question } from '../../shared/model';

const BASE = '/api/v1/questions';

export const questionsApi = {
  list(filters: QuestionFilters): Promise<PageResponse<Question>> {
    const p: Record<string, string | number | undefined> = {
      page: Math.max(0, filters.page - 1),
      size: filters.size,
      search: filters.search,
      gradeId: filters.gradeId,
      subjectId: filters.subjectId,
      topicId: filters.topicId,
      chapterId: filters.chapterId,
      lessonId: filters.lessonId,
      activityId: filters.activityId,
      type: filters.type,
      status: filters.status,
      difficultyMin: filters.difficultyMin,
      difficultyMax: filters.difficultyMax,
      scope: filters.contentScope,
      createdBy: filters.createdBy,
      updatedBy: filters.updatedBy,
      dateCreatedFrom: filters.dateCreatedFrom,
      dateCreatedTo: filters.dateCreatedTo,
      dateUpdatedFrom: filters.dateUpdatedFrom,
      dateUpdatedTo: filters.dateUpdatedTo,
    };
    Object.keys(p).forEach((k) => { if (p[k] === undefined) delete p[k]; });

    return apiClient.get<PageResponse<Question>>(BASE, { params: p });
  },

  getById(id: UUID): Promise<Question> {
    return apiClient.get<Question>(`${BASE}/${id}`);
  },

  create(data: CreateQuestionRequest): Promise<Question> {
    return apiClient.post<Question>(BASE, data);
  },

  delete(id: UUID): Promise<void> {
    return apiClient.delete(`${BASE}/${id}`);
  },

  bulkPublish(ids: UUID[]): Promise<BulkOperationResponse> {
    return apiClient.post<BulkOperationResponse>(`${BASE}/bulk/publish`, { ids });
  },

  bulkArchive(ids: UUID[]): Promise<BulkOperationResponse> {
    return apiClient.post<BulkOperationResponse>(`${BASE}/bulk/archive`, { ids });
  },

  bulkDelete(ids: UUID[]): Promise<BulkOperationResponse> {
    return apiClient.post<BulkOperationResponse>(`${BASE}/bulk/delete`, { ids });
  },

  bulkUpdate(data: BulkUpdateRequest): Promise<BulkOperationResponse> {
    return apiClient.post<BulkOperationResponse>(`${BASE}/bulk/update`, data);
  },
};

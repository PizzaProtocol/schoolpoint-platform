import { axiosClient } from '../../../../shared/api/axios-client';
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

    return axiosClient.get<PageResponse<Question>>(BASE, { params: p }).then((r) => r.data);
  },

  getById(id: UUID): Promise<Question> {
    return axiosClient.get<Question>(`${BASE}/${id}`).then((r) => r.data);
  },

  create(data: CreateQuestionRequest): Promise<Question> {
    return axiosClient.post<Question>(BASE, data).then((r) => r.data);
  },

  delete(id: UUID): Promise<void> {
    return axiosClient.delete(`${BASE}/${id}`);
  },

  bulkPublish(ids: UUID[]): Promise<BulkOperationResponse> {
    return axiosClient.post<BulkOperationResponse>(`${BASE}/bulk/publish`, { ids }).then((r) => r.data);
  },

  bulkArchive(ids: UUID[]): Promise<BulkOperationResponse> {
    return axiosClient.post<BulkOperationResponse>(`${BASE}/bulk/archive`, { ids }).then((r) => r.data);
  },

  bulkDelete(ids: UUID[]): Promise<BulkOperationResponse> {
    return axiosClient.post<BulkOperationResponse>(`${BASE}/bulk/delete`, { ids }).then((r) => r.data);
  },

  bulkUpdate(data: BulkUpdateRequest): Promise<BulkOperationResponse> {
    return axiosClient.post<BulkOperationResponse>(`${BASE}/bulk/update`, data).then((r) => r.data);
  },
};

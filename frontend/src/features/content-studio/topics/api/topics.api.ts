import { apiClient } from '../../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../../shared/api/endpoints';
import type { PageResponse } from '../../../../shared/api/types/api-response.types';
import type { Topic, CreateTopicRequest, UpdateTopicRequest } from '../types/Topic';
import type { ReorderRequest } from '../../../../shared/api/types/Reorder';

export type TopicListParams = {
  search?: string;
  status?: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  page?: number;
  size?: number;
  sort?: string;
};

export const topicsApi = {
  /**
   * List topics by ProgramGradeSubject (new model).
   */
  listBySubject: async (
    programId: number,
    programGradeId: number,
    subjectId: number,
    params?: TopicListParams,
  ): Promise<Topic[]> => {
    const page = await apiClient.get<PageResponse<Topic>>(
      API_ENDPOINTS.content.programGradeSubjectTopics(programId, programGradeId, subjectId),
      { params },
    );
    return page.content;
  },

  /**
   * Get topic by ProgramGradeSubject context (new model).
   */
  getBySubject: (
    programId: number,
    programGradeId: number,
    subjectId: number,
    topicId: number,
  ): Promise<Topic> => {
    return apiClient.get<Topic>(
      API_ENDPOINTS.content.programGradeSubjectTopic(programId, programGradeId, subjectId, topicId),
    );
  },

  /**
   * Create topic in ProgramGradeSubject context (new model).
   */
  createBySubject: (
    programId: number,
    programGradeId: number,
    subjectId: number,
    data: CreateTopicRequest,
  ): Promise<Topic> => {
    return apiClient.post<Topic>(
      API_ENDPOINTS.content.programGradeSubjectTopics(programId, programGradeId, subjectId),
      data,
    );
  },

  /**
   * Update topic in ProgramGradeSubject context (new model).
   */
  updateBySubject: (
    programId: number,
    programGradeId: number,
    subjectId: number,
    topicId: number,
    data: UpdateTopicRequest,
  ): Promise<Topic> => {
    return apiClient.put<Topic>(
      API_ENDPOINTS.content.programGradeSubjectTopic(programId, programGradeId, subjectId, topicId),
      data,
    );
  },

  /**
   * Delete topic in ProgramGradeSubject context (new model).
   */
  deleteBySubject: (
    programId: number,
    programGradeId: number,
    subjectId: number,
    topicId: number,
  ): Promise<void> => {
    return apiClient.delete(
      API_ENDPOINTS.content.programGradeSubjectTopic(programId, programGradeId, subjectId, topicId),
    ).then(() => undefined);
  },

  /**
   * Publish topic in ProgramGradeSubject context (new model).
   */
  publishBySubject: (
    programId: number,
    programGradeId: number,
    subjectId: number,
    topicId: number,
  ): Promise<Topic> => {
    return apiClient.post<Topic>(
      API_ENDPOINTS.content.programGradeSubjectTopicPublish(programId, programGradeId, subjectId, topicId),
    );
  },

  /**
   * Archive topic in ProgramGradeSubject context (new model).
   */
  archiveBySubject: (
    programId: number,
    programGradeId: number,
    subjectId: number,
    topicId: number,
  ): Promise<Topic> => {
    return apiClient.post<Topic>(
      API_ENDPOINTS.content.programGradeSubjectTopicArchive(programId, programGradeId, subjectId, topicId),
    );
  },

  /**
   * Restore topic in ProgramGradeSubject context (new model).
   */
  restoreBySubject: (
    programId: number,
    programGradeId: number,
    subjectId: number,
    topicId: number,
  ): Promise<Topic> => {
    return apiClient.post<Topic>(
      API_ENDPOINTS.content.programGradeSubjectTopicRestore(programId, programGradeId, subjectId, topicId),
    );
  },

  /**
   * Reorder topics in ProgramGradeSubject context (new model).
   */
  reorderBySubject: (
    programId: number,
    programGradeId: number,
    subjectId: number,
    request: ReorderRequest,
  ): Promise<void> => {
    return apiClient.post(
      API_ENDPOINTS.content.programGradeSubjectTopicsReorder(programId, programGradeId, subjectId),
      request,
    ).then(() => undefined);
  },
};

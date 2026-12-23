import { apiClient } from '../../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../../shared/api/endpoints';
import type { PageResponse } from '../../../../shared/api/types/api-response.types';
import type { Topic, CreateTopicRequest, UpdateTopicRequest, TopicVisibilityChangeRequest } from '../types/Topic';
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
   * List topics by ProgramGradeSubject.
   */
  listBySubject: async (
    programGradeSubjectId: number,
    params?: TopicListParams,
  ): Promise<Topic[]> => {
    const page = await apiClient.get<PageResponse<Topic>>(
      API_ENDPOINTS.content.programGradeSubjectTopics(programGradeSubjectId),
      { params },
    );
    return page.content;
  },

  /**
   * Get topic by ProgramGradeSubject context.
   */
  getBySubject: (
    programGradeSubjectId: number,
    topicId: number,
  ): Promise<Topic> => {
    return apiClient.get<Topic>(
      API_ENDPOINTS.content.programGradeSubjectTopic(programGradeSubjectId, topicId),
    );
  },

  /**
   * Create topic in ProgramGradeSubject context.
   */
  createBySubject: (
    programGradeSubjectId: number,
    data: CreateTopicRequest,
  ): Promise<Topic> => {
    return apiClient.post<Topic>(
      API_ENDPOINTS.content.programGradeSubjectTopics(programGradeSubjectId),
      data,
    );
  },

  /**
   * Partially update topic in ProgramGradeSubject context.
   * Update uses PATCH with full metadata payload; targetLessonsCount: null explicitly
   * resets the override to null.
   */
  updateBySubject: (
    programGradeSubjectId: number,
    topicId: number,
    data: UpdateTopicRequest,
  ): Promise<Topic> => {
    return apiClient.patch<Topic>(
      API_ENDPOINTS.content.programGradeSubjectTopic(programGradeSubjectId, topicId),
      data,
    );
  },

  /**
   * Delete topic in ProgramGradeSubject context.
   */
  deleteBySubject: (
    programGradeSubjectId: number,
    topicId: number,
  ): Promise<void> => {
    return apiClient.delete(
      API_ENDPOINTS.content.programGradeSubjectTopic(programGradeSubjectId, topicId),
    ).then(() => undefined);
  },

  /**
   * Duplicate topic in ProgramGradeSubject context.
   */
  duplicateBySubject: (
    programGradeSubjectId: number,
    topicId: number,
  ): Promise<Topic> => {
    return apiClient.post<Topic>(
      API_ENDPOINTS.content.programGradeSubjectTopicDuplicate(programGradeSubjectId, topicId),
    );
  },

  /**
   * Change topic visibility in ProgramGradeSubject context.
   */
  changeVisibilityBySubject: (
    programGradeSubjectId: number,
    topicId: number,
    data: TopicVisibilityChangeRequest,
  ): Promise<Topic> => {
    return apiClient.patch<Topic>(
      API_ENDPOINTS.content.programGradeSubjectTopicVisibility(programGradeSubjectId, topicId),
      data,
    );
  },

  /**
   * Publish topic in ProgramGradeSubject context.
   */
  publishBySubject: (
    programGradeSubjectId: number,
    topicId: number,
  ): Promise<Topic> => {
    return apiClient.post<Topic>(
      API_ENDPOINTS.content.programGradeSubjectTopicPublish(programGradeSubjectId, topicId),
    );
  },

  /**
   * Archive topic in ProgramGradeSubject context.
   */
  archiveBySubject: (
    programGradeSubjectId: number,
    topicId: number,
  ): Promise<Topic> => {
    return apiClient.post<Topic>(
      API_ENDPOINTS.content.programGradeSubjectTopicArchive(programGradeSubjectId, topicId),
    );
  },

  /**
   * Restore topic in ProgramGradeSubject context.
   */
  restoreBySubject: (
    programGradeSubjectId: number,
    topicId: number,
  ): Promise<Topic> => {
    return apiClient.post<Topic>(
      API_ENDPOINTS.content.programGradeSubjectTopicRestore(programGradeSubjectId, topicId),
    );
  },

  /**
   * Reorder topics in ProgramGradeSubject context.
   */
  reorderBySubject: (
    programGradeSubjectId: number,
    request: ReorderRequest,
  ): Promise<void> => {
    return apiClient.post(
      API_ENDPOINTS.content.programGradeSubjectTopicsReorder(programGradeSubjectId),
      request,
    ).then(() => undefined);
  },
};

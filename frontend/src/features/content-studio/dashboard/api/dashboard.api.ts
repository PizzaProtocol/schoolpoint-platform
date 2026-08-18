import { apiClient } from '../../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../../shared/api/endpoints';
import type { PageResponse } from '../../../../shared/api/types/api-response.types';
import type { Topic, TopicStatus } from '../../topics/types/Topic';

const DASHBOARD_PAGE_SIZE = 100;

export const dashboardApi = {
  /**
   * Темы текущего ProgramGradeSubject по статусу. Возвращает полную страницу
   * (total — честный счётчик, content — для списков Dashboard), отсортированную
   * по последнему обновлению.
   */
  topicsByStatus: (
    programGradeSubjectId: number,
    status: TopicStatus,
  ): Promise<PageResponse<Topic>> => {
    return apiClient.get<PageResponse<Topic>>(
      API_ENDPOINTS.content.programGradeSubjectTopics(programGradeSubjectId),
      {
        params: {
          status,
          size: DASHBOARD_PAGE_SIZE,
          sort: 'updatedAt,desc',
        },
      },
    );
  },
};
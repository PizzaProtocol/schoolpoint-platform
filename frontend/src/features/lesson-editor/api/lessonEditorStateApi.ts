import { apiClient } from '../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../shared/api/endpoints';
import type { LessonEditorStateDto, LessonEditorStateUpdateDto } from './lessonEditorStateDto';

/**
 * Per-user Lesson Editor state transport (expanded PDF panel).
 *
 * Components/hooks never call axios/fetch directly — everything goes through
 * this module. The module only deals with backend DTOs; panel presentation
 * lives in model/pdfPanelStore.ts and the sync policy in
 * hooks/useLessonEditorStateSync.ts.
 */
export const lessonEditorStateApi = {
  async getState(topicId: number, lessonId: number): Promise<LessonEditorStateDto> {
    return apiClient.get<LessonEditorStateDto>(API_ENDPOINTS.content.lessonEditorState(topicId, lessonId));
  },

  async saveState(
    topicId: number,
    lessonId: number,
    request: LessonEditorStateUpdateDto,
  ): Promise<LessonEditorStateDto> {
    return apiClient.put<LessonEditorStateDto>(
      API_ENDPOINTS.content.lessonEditorState(topicId, lessonId),
      request,
      { timeout: 15_000 },
    );
  },
};

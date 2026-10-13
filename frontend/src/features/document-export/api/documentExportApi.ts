/**
 * Document Export API — client-side interface for the backend export endpoints.
 *
 * Provides authorization-gapped access to exercise and lesson export documents
 * in the canonical ExportDocument format.
 */

import { apiClient } from '../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../shared/api/endpoints';
import type { ExportDocument, ExportAudience } from '../types/ExportDocument';

export interface DocumentExportApi {
  getExerciseExportDocument(
    exerciseId: number,
    audience: ExportAudience,
    questionIds?: string[],
  ): Promise<ExportDocument>;
  getLessonExportDocument(lessonId: number, audience: ExportAudience, topicId?: number): Promise<ExportDocument>;
}

class DocumentExportApiClient implements DocumentExportApi {
  async getExerciseExportDocument(
    exerciseId: number,
    audience: ExportAudience,
    questionIds?: string[],
  ): Promise<ExportDocument> {
    const url = API_ENDPOINTS.content.exerciseExportDocument(exerciseId);
    const params: Record<string, string | number | boolean | null | undefined> = { audience };
    if (questionIds && questionIds.length > 0) {
      params.questionIds = questionIds.join(',');
    }
    return apiClient.get<ExportDocument>(url, { params });
  }

  async getLessonExportDocument(
    lessonId: number,
    audience: ExportAudience,
    topicId?: number,
  ): Promise<ExportDocument> {
    const url = API_ENDPOINTS.content.lessonExportDocument(lessonId);
    return apiClient.get<ExportDocument>(url, {
      params: { audience, ...(topicId != null ? { topicId } : {}) },
    });
  }
}

export const documentExportApi: DocumentExportApi = new DocumentExportApiClient();

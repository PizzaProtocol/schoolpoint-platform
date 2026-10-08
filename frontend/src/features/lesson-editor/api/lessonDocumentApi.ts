import { apiClient } from '../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../shared/api/endpoints';
import type { LessonDocumentPayload } from '../model/types';
import type { Lesson, LessonDocumentResponseDto, LessonDocumentSaveRequestDto, MediaAssetDto } from './lessonDocumentDto';

/**
 * Lesson document transport layer.
 *
 * Components/hooks never call axios/fetch directly — everything goes through
 * this module (and its consumers in hooks/). The module only deals with
 * backend DTOs; model conversion lives in model/adapters.ts.
 */
export const lessonDocumentApi = {
  async getDocument(topicId: number, lessonId: number): Promise<LessonDocumentResponseDto> {
    return apiClient.get<LessonDocumentResponseDto>(API_ENDPOINTS.content.lessonDocument(topicId, lessonId));
  },

  async saveDraft(
    topicId: number,
    lessonId: number,
    request: LessonDocumentSaveRequestDto,
  ): Promise<LessonDocumentResponseDto> {
    return apiClient.put<LessonDocumentResponseDto>(
      API_ENDPOINTS.content.lessonDocument(topicId, lessonId),
      request,
      { timeout: 15_000 },
    );
  },

  async publish(topicId: number, lessonId: number): Promise<Lesson> {
    return apiClient.post<Lesson>(API_ENDPOINTS.content.lessonPublish(topicId, lessonId));
  },

  async unpublish(topicId: number, lessonId: number): Promise<Lesson> {
    return apiClient.post<Lesson>(API_ENDPOINTS.content.lessonUnpublish(topicId, lessonId));
  },

  async archive(topicId: number, lessonId: number): Promise<Lesson> {
    return apiClient.post<Lesson>(API_ENDPOINTS.content.lessonArchive(topicId, lessonId));
  },

  async restore(topicId: number, lessonId: number): Promise<Lesson> {
    return apiClient.post<Lesson>(API_ENDPOINTS.content.lessonRestore(topicId, lessonId));
  },

  async uploadAsset(lessonId: number, file: File): Promise<MediaAssetDto> {
    const formData = new FormData();
    formData.append('file', file);
    return apiClient.upload<MediaAssetDto>(API_ENDPOINTS.content.lessonAssets(lessonId), formData, {
      timeout: 120_000,
    });
  },

  /** Download asset bytes (auth-gated; returns a Blob — object-URL mapping is the consumer's job). */
  async downloadAsset(assetUuid: string): Promise<Blob> {
    const url = API_ENDPOINTS.content.assetDownload(assetUuid);
    // NOTE: ApiClient.download exposes only the Blob body — HTTP status and
    // response headers stay inside axios. Status + headers → DevTools Network
    // tab + backend [PDF-ASSET-DOWNLOAD] log.
    const blob = await apiClient.download(url);
    return blob;
  },
};

export type { LessonDocumentPayload };
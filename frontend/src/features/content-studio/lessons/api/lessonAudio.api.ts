import { apiClient } from '../../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../../shared/api/endpoints';

/**
 * Lesson-level audio transport (schoolpoint media asset contract).
 *
 * Attaching an existing audio resource copies it server-side into a
 * lesson-owned AUDIO MediaAsset via POST /lessons/{lessonId}/assets/import-audio.
 * `assetUuid` is the storage key consumed by SchoolPointAudioPlayer / stream.
 */
export interface LessonAudioAssetDto {
  id: number;
  lessonId: number;
  assetUuid: string;
  title: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt?: string;
}

/** Picker candidate returned by GET /api/v1/assets/available-audio?lessonId=... */
export interface AvailableLessonAudioAssetDto {
  assetStorageKey: string;
  title: string;
  sizeBytes: number;
  mimeType: string;
  alreadyAttached: boolean;
  /** True when the asset is already owned by the requested lesson. */
  lessonOwned?: boolean;
}

export interface AttachLessonAudioRequest {
  /** Storage UUID of an existing AUDIO asset. */
  assetStorageKey: string;
  /** Optional display title (defaults to the source filename server-side). */
  title?: string | null;
}

/** Response returned by import-audio (lesson-owned copy of the source asset). */
export interface ImportedLessonAudioDto {
  id: number;
  lessonId: number;
  assetType: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  assetUuid: string;
  assetStorageKey: string;
  title: string;
}

export const lessonAudioApi = {
  listLessonAudio: (lessonId: number): Promise<LessonAudioAssetDto[]> =>
    apiClient.get<LessonAudioAssetDto[]>(API_ENDPOINTS.content.lessonAudioAssets(lessonId)),

  listAvailableAudioAssets: (
    lessonId: number,
    search?: string | null,
  ): Promise<AvailableLessonAudioAssetDto[]> => {
    const base = API_ENDPOINTS.content.lessonAudioAvailableAssets(lessonId);
    const normalized = search?.trim();
    const query = normalized ? `&search=${encodeURIComponent(normalized)}` : '';
    return apiClient.get<AvailableLessonAudioAssetDto[]>(`${base}${query}`);
  },

  importAudio: (
    lessonId: number,
    payload: AttachLessonAudioRequest,
  ): Promise<ImportedLessonAudioDto> => {
    const title = payload.title?.trim();
    return apiClient.post<ImportedLessonAudioDto>(
      API_ENDPOINTS.content.lessonAudioImport(lessonId),
      { assetStorageKey: payload.assetStorageKey, title: title ? title : null },
    );
  },
};

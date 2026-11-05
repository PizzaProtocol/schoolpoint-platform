import { apiClient } from '../../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../../shared/api/endpoints';

/**
 * Exercise-level audio sidecar (Phase 6.2 frontend authoring).
 *
 * Mirrors the Phase 6.1 backend contract (`ExerciseAudioController`):
 * audio documents belong to the Exercise as a whole — no question linkage,
 * no canvas. `assetStorageKey` is the opaque UUID consumed by
 * `SchoolPointAudioPlayer` (stream endpoint); filesystem paths are never exposed.
 */
export interface ExerciseAudioDocumentDto {
  id: string;
  exerciseId: number;
  mediaAssetId: number;
  /** Opaque storage UUID for `GET /api/v1/assets/{assetStorageKey}/stream`. */
  assetStorageKey: string;
  /** User-visible display title. Source of truth for the audio card. */
  title: string;
  /** Deterministic position within the exercise (`sort_order ASC, created_at ASC`). */
  sortOrder: number;
  /** Binary availability: true if the audio file exists in storage, false if the document is tombstone (admin-deleted). */
  binaryAvailable?: boolean;
  /** True if the audio document was deleted by an administrator. */
  isDeleted?: boolean;
  /** ISO timestamp of when the document was deleted. */
  deletedAt?: string | null;
  /** Display name of the user who deleted the document. Falls back to "Системный администратор". */
  deletedByName?: string | null;
  /** Reason for deletion (e.g. "Ошибочная загрузка", "Тестовое удаление"). */
  deletionReason?: string | null;
  /** Additional explanation for the deletion. */
  deletionExplanation?: string | null;
}

export interface AttachExerciseAudioRequest {
  /** Opaque server-generated storage UUID of an existing AUDIO asset. */
  assetStorageKey: string;
  /** Optional display title (defaults to the asset original name server-side). */
  title?: string | null;
}

/**
 * One attach candidate from the picker endpoint. Metadata only — no bytes.
 * `alreadyAttached` marks assets bound to the requesting exercise (re-attach
 * stays allowed server-side; the flag is UX-only).
 */
export interface AvailableAudioAssetDto {
  assetStorageKey: string;
  title: string;
  sizeBytes: number;
  mimeType: string;
  alreadyAttached: boolean;
}

export const exerciseAudioDocumentApi = {
  listDocuments: (exerciseId: number): Promise<ExerciseAudioDocumentDto[]> => {
    return apiClient.get<ExerciseAudioDocumentDto[]>(
      API_ENDPOINTS.content.exerciseAudioDocuments(exerciseId),
    );
  },

  /**
   * Student-safe list for the solve flow (mirrors the PDF `student-documents`
   * endpoint): same DTO and order, `EXERCISE_VIEW or QUESTION_ANSWER`
   * coarse permission with the shared exercise-visibility predicate.
   */
  listStudentDocuments: (exerciseId: number): Promise<ExerciseAudioDocumentDto[]> => {
    return apiClient.get<ExerciseAudioDocumentDto[]>(
      API_ENDPOINTS.content.exerciseAudioStudentDocuments(exerciseId),
    );
  },

  getDocument: (exerciseId: number, audioId: string): Promise<ExerciseAudioDocumentDto> => {
    return apiClient.get<ExerciseAudioDocumentDto>(
      API_ENDPOINTS.content.exerciseAudioDocument(exerciseId, audioId),
    );
  },

  createDocument: async (
    exerciseId: number,
    file: File,
    title?: string | null,
  ): Promise<ExerciseAudioDocumentDto> => {
    const formData = new FormData();
    formData.append('file', file);
    if (title != null && title !== '') {
      formData.append('title', title);
    }
    return apiClient.upload<ExerciseAudioDocumentDto>(
      API_ENDPOINTS.content.exerciseAudioDocuments(exerciseId),
      formData,
      { timeout: 120_000 },
    );
  },

  updateTitle: (
    exerciseId: number,
    audioId: string,
    title: string,
  ): Promise<ExerciseAudioDocumentDto> => {
    return apiClient.patch<ExerciseAudioDocumentDto>(
      API_ENDPOINTS.content.exerciseAudioDocument(exerciseId, audioId),
      { title },
    );
  },

  replaceFile: async (
    exerciseId: number,
    audioId: string,
    file: File,
  ): Promise<ExerciseAudioDocumentDto> => {
    const formData = new FormData();
    formData.append('file', file);
    return apiClient.uploadPut<ExerciseAudioDocumentDto>(
      API_ENDPOINTS.content.exerciseAudioDocumentFile(exerciseId, audioId),
      formData,
      { timeout: 120_000 },
    );
  },

  reorderDocuments: (
    exerciseId: number,
    audioIds: string[],
  ): Promise<ExerciseAudioDocumentDto[]> => {
    return apiClient.put<ExerciseAudioDocumentDto[]>(
      API_ENDPOINTS.content.exerciseAudioDocumentsReorder(exerciseId),
      { audioIds },
    );
  },

  /**
   * Attaches an existing AUDIO asset by storage key (no bytes transferred).
   * Server validates existence, AUDIO type, lesson-less context and per-user
   * availability — the key alone never authorizes.
   */
  attachDocument: (
    exerciseId: number,
    payload: AttachExerciseAudioRequest,
  ): Promise<ExerciseAudioDocumentDto> => {
    return apiClient.post<ExerciseAudioDocumentDto>(
      API_ENDPOINTS.content.exerciseAudioAttach(exerciseId),
      { assetStorageKey: payload.assetStorageKey, title: payload.title ?? null },
    );
  },

  /**
   * Picker for the attach flow: lesson-less AUDIO assets the caller may attach.
   * Server filters type/context/availability; `search` is a server-side
   * case-insensitive name filter (null/blank disables it).
   */
  listAvailableAssets: (
    exerciseId: number,
    search?: string | null,
  ): Promise<AvailableAudioAssetDto[]> => {
    const base = API_ENDPOINTS.content.exerciseAudioAvailableAssets(exerciseId);
    const query =
      search != null && search.trim() !== '' ? `?search=${encodeURIComponent(search.trim())}` : '';
    return apiClient.get<AvailableAudioAssetDto[]>(`${base}${query}`);
  },

  deleteDocument: (exerciseId: number, audioId: string): Promise<void> => {
    return apiClient.delete<void>(
      API_ENDPOINTS.content.exerciseAudioDocument(exerciseId, audioId),
    );
  },
};

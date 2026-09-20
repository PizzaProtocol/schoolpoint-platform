import { apiClient } from '../../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../../shared/api/endpoints';

export interface PdfExerciseDocumentDto {
  id: string;
  exerciseId: number;
  mediaAssetId: number;
  pageCount: number;
  sourcePageIndices: number[] | null;
  fields: PdfExerciseFieldDto[];
  questionId: string | null;
  /** User-visible display title. Source of truth for Interactive PDF card. Fallback to originalName only for legacy NULL. */
  title: string;
}

export interface PdfExerciseFieldDto {
  id: string;
  pageIndex: number;
  sortOrder: number;
  x: number;
  y: number;
  width: number;
  height: number;
  fieldType: string;
  name: string;
  required: boolean;
  readOnly: boolean;
  value?: string | null;
  fontSize?: number | null;
  textColor?: string | null;
  /** JSON array string or null — authoring correct answers */
  correctAnswers?: string | null;
  caseSensitive?: boolean | null;
  exactMatch?: boolean | null;
}

export const pdfExerciseDocumentApi = {
  createDocument: async (
    exerciseId: number,
    file: File,
    pageCount: number,
    sourcePageIndices: number[] | null,
    questionId?: string | null,
  ): Promise<PdfExerciseDocumentDto> => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('pageCount', String(pageCount));
    if (sourcePageIndices != null) {
      formData.append('sourcePageIndices', sourcePageIndices.join(','));
    }
    if (questionId) {
      formData.append('questionId', questionId);
    }
    return apiClient.upload<PdfExerciseDocumentDto>(
      API_ENDPOINTS.content.exercisePdfDocuments(exerciseId),
      formData,
      { timeout: 120_000 },
    );
  },

  listDocuments: (exerciseId: number): Promise<PdfExerciseDocumentDto[]> => {
    return apiClient.get<PdfExerciseDocumentDto[]>(
      API_ENDPOINTS.content.exercisePdfDocuments(exerciseId),
    );
  },

  getDocument: (exerciseId: number, documentId: string): Promise<PdfExerciseDocumentDto> => {
    return apiClient.get<PdfExerciseDocumentDto>(
      `${API_ENDPOINTS.content.exercisePdfDocuments(exerciseId)}/${documentId}/document`,
    );
  },

  getFields: (exerciseId: number, documentId: string): Promise<PdfExerciseFieldDto[]> => {
    return apiClient.get<PdfExerciseFieldDto[]>(
      API_ENDPOINTS.content.exercisePdfDocumentFields(exerciseId, documentId),
    );
  },

  downloadFile: (exerciseId: number, documentId: string): Promise<ArrayBuffer> => {
    return apiClient.get<ArrayBuffer>(
      `${API_ENDPOINTS.content.exercisePdfDocuments(exerciseId)}/${documentId}/file`,
      { responseType: 'arraybuffer' },
    );
  },

  replaceFields: (
    exerciseId: number,
    documentId: string,
    fields: PdfExerciseFieldDto[],
  ): Promise<PdfExerciseFieldDto[]> => {
    return apiClient.put<PdfExerciseFieldDto[]>(
      API_ENDPOINTS.content.exercisePdfDocumentFields(exerciseId, documentId),
      fields,
    );
  },

  updateSourcePageIndices: (
    exerciseId: number,
    documentId: string,
    sourcePageIndices: number[],
  ): Promise<PdfExerciseDocumentDto> => {
    return apiClient.put<PdfExerciseDocumentDto>(
      API_ENDPOINTS.content.exercisePdfDocumentSourcePages(exerciseId, documentId),
      sourcePageIndices,
    );
  },

  updateDocumentFile: async (
    exerciseId: number,
    documentId: string,
    file: File,
    pageCount: number,
    sourcePageIndices: number[] | null,
  ): Promise<PdfExerciseDocumentDto> => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('pageCount', String(pageCount));
    if (sourcePageIndices != null) {
      formData.append('sourcePageIndices', sourcePageIndices.join(','));
    }
    return apiClient.uploadPut<PdfExerciseDocumentDto>(
      `${API_ENDPOINTS.content.exercisePdfDocuments(exerciseId)}/${documentId}/file`,
      formData,
      { timeout: 120_000 },
    );
  },

  updateTitle: (
    exerciseId: number,
    documentId: string,
    title: string,
  ): Promise<PdfExerciseDocumentDto> => {
    return apiClient.patch<PdfExerciseDocumentDto>(
      API_ENDPOINTS.content.exercisePdfDocument(exerciseId, documentId),
      { title },
    );
  },
};

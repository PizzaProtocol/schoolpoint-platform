import { apiClient } from '../../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../../shared/api/endpoints';
import type { PdfPageGeometry } from '../../../pdf-form/model/pdfPageGeometry';

export type PdfPageGeometryDto = PdfPageGeometry;

export interface PdfFieldsReplaceResult {
  fields: PdfExerciseFieldDto[];
  /** Parsed from ETag response header; undefined when header is absent/unparseable. */
  version?: number;
}

export interface PdfAnnotationsReplaceResult {
  annotations: PdfExerciseAnnotationDto[];
  /** Parsed from ETag response header; undefined when header is absent/unparseable. */
  version?: number;
}

/**
 * Parses optimistic-locking version from an ETag header.
 * Accepts `"1"`, `W/"2"`, `3` (also numeric header values); returns undefined for
 * missing/weakly malformed headers. Handles header bags case-insensitively.
 */
export function parseVersionFromEtag(headersOrValue: unknown): number | undefined {
  let raw: unknown = headersOrValue;
  if (headersOrValue && typeof headersOrValue === 'object' && !Array.isArray(headersOrValue)) {
    const headers = headersOrValue as { get?: (name: string) => unknown } & Record<string, unknown>;
    if (typeof headers.get === 'function') {
      raw = headers.get('etag') ?? headers.get('ETag');
    } else {
      const key = Object.keys(headers).find((k) => k.toLowerCase() === 'etag');
      raw = key ? headers[key] : undefined;
    }
  }
  if (Array.isArray(raw)) raw = raw[0];
  if (raw == null) return undefined;
  let text = String(raw).trim();
  if (!text) return undefined;
  if (/^W\//i.test(text)) text = text.slice(2).trim();
  if (text.length >= 2 && text.startsWith('"') && text.endsWith('"')) {
    text = text.slice(1, -1).trim();
  }
  if (!/^\d+$/.test(text)) return undefined;
  const version = Number(text);
  return Number.isSafeInteger(version) ? version : undefined;
}

export interface PdfExerciseDocumentDto {
  id: string;
  /** Optimistic-locking version (E1.5). Sent back via expectedVersion on replace and updated after each save. */
  version: number;
  exerciseId: number;
  mediaAssetId: number;
  pageCount: number;
  sourcePageIndices: number[] | null;
  fields: PdfExerciseFieldDto[];
  annotations?: PdfExerciseAnnotationDto[];
  questionId: string | null;
  /** User-visible display title. Source of truth for Interactive PDF card. Fallback to originalName only for legacy NULL. */
  title: string;
  /** Phase 9 M1: document source — PDF (multi-page) or IMAGE (single image, pageCount 1). Legacy rows read as PDF. */
  sourceType?: string | null;
  /** Original image width in pixels (IMAGE only, server-derived). */
  imageWidth?: number | null;
  /** Original image height in pixels (IMAGE only, server-derived). */
  imageHeight?: number | null;
  /** Per-source-page PDF geometry (CropBox/dimensions/rotation); null legacy. */
  pageGeometry?: PdfPageGeometryDto[] | null;
  isDeleted?: boolean;
  deletedByName?: string | null;
  deletionReason?: string | null;
  deletionExplanation?: string | null;
  /** Timestamp when the document was soft-deleted. */
  deletedAt?: string | null;
}

export interface PdfExerciseAnnotationDto {
  id: string;
  pageIndex: number;
  sortOrder: number;
  type: string;
  color: string;
  opacity: number;
  width?: number | null;
  points?: string | null;
  rects?: string | null;
  textContent?: string | null;
  fontSize?: number | null;
  clientKey?: string | null;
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
  clientKey?: string | null;
}

/** Save payload: new fields are sent with id:null + clientKey. */
export interface PdfExerciseFieldSaveDto extends Omit<PdfExerciseFieldDto, 'id'> {
  id: string | null;
}

export interface PdfExerciseAnnotationSaveDto extends Omit<PdfExerciseAnnotationDto, 'id'> {
  id: string | null;
}

export interface StudentPdfExerciseFieldDto {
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
  fontSize?: number | null;
  textColor?: string | null;
}

export interface StudentPdfExerciseDocumentDto {
  id: string;
  exerciseId: number;
  pageCount: number;
  sourcePageIndices: number[] | null;
  title: string;
  sourceType: string;
  imageWidth?: number | null;
  imageHeight?: number | null;
  fields: StudentPdfExerciseFieldDto[];
}

export type PdfFieldAnswerStatus = 'CORRECT' | 'INCORRECT' | 'NOT_EVALUATED';

export interface SubmitPdfExerciseAnswersRequest {
  documentId: string;
  answers: Record<string, string | boolean>;
}

export interface PdfExerciseAnswerResult {
  attemptId: string;
  documentId: string;
  evaluationStatus: 'EVALUATED' | 'NOT_EVALUATED';
  fieldStatuses: Record<string, PdfFieldAnswerStatus>;
  correct: boolean | null;
  earnedPoints: number | null;
  maxPoints: number;
}

export const pdfExerciseDocumentApi = {
  createDocument: async (
    exerciseId: number,
    file: File,
    pageCount: number,
    sourcePageIndices: number[] | null,
    questionId?: string | null,
    sourceType?: string | null,
    pageGeometry?: PdfPageGeometryDto[] | null,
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
    if (sourceType === 'IMAGE') {
      formData.append('sourceType', 'IMAGE');
    }
    if (pageGeometry != null && pageGeometry.length > 0) {
      formData.append('pageGeometry', JSON.stringify(pageGeometry));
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

  replaceFields: async (
    exerciseId: number,
    documentId: string,
    fields: PdfExerciseFieldSaveDto[],
    expectedVersion?: number | null,
  ): Promise<PdfFieldsReplaceResult> => {
    const response = await apiClient.putWithMeta<PdfExerciseFieldDto[]>(
      API_ENDPOINTS.content.exercisePdfDocumentFields(exerciseId, documentId),
      fields,
      { params: { expectedVersion } },
    );
    return {
      fields: response.data,
      version: parseVersionFromEtag(response.headers),
    };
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

  updatePageGeometry: (
    exerciseId: number,
    documentId: string,
    pageGeometry: PdfPageGeometryDto[],
  ): Promise<PdfExerciseDocumentDto> => {
    return apiClient.put<PdfExerciseDocumentDto>(
      `${API_ENDPOINTS.content.exercisePdfDocuments(exerciseId)}/${documentId}/page-geometry`,
      pageGeometry,
    );
  },

  updateDocumentFile: async (
    exerciseId: number,
    documentId: string,
    file: File,
    pageCount: number,
    sourcePageIndices: number[] | null,
    sourceType?: string | null,
    pageGeometry?: PdfPageGeometryDto[] | null,
  ): Promise<PdfExerciseDocumentDto> => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('pageCount', String(pageCount));
    if (sourcePageIndices != null) {
      formData.append('sourcePageIndices', sourcePageIndices.join(','));
    }
    if (sourceType === 'IMAGE') {
      formData.append('sourceType', 'IMAGE');
    }
    if (pageGeometry != null && pageGeometry.length > 0) {
      formData.append('pageGeometry', JSON.stringify(pageGeometry));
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

  getAnnotations: (exerciseId: number, documentId: string): Promise<PdfExerciseAnnotationDto[]> => {
    return apiClient.get<PdfExerciseAnnotationDto[]>(
      API_ENDPOINTS.content.exercisePdfDocumentAnnotations(exerciseId, documentId),
    );
  },

  replaceAnnotations: async (
    exerciseId: number,
    documentId: string,
    annotations: PdfExerciseAnnotationSaveDto[],
    expectedVersion?: number | null,
  ): Promise<PdfAnnotationsReplaceResult> => {
    const response = await apiClient.putWithMeta<PdfExerciseAnnotationDto[]>(
      API_ENDPOINTS.content.exercisePdfDocumentAnnotations(exerciseId, documentId),
      annotations,
      { params: { expectedVersion } },
    );
    return {
      annotations: response.data,
      version: parseVersionFromEtag(response.headers),
    };
  },

  listStudentDocuments: (exerciseId: number): Promise<StudentPdfExerciseDocumentDto[]> => {
    return apiClient.get<StudentPdfExerciseDocumentDto[]>(
      API_ENDPOINTS.content.exercisePdfStudentDocuments(exerciseId),
    );
  },

  submitAnswers: (
    exerciseId: number,
    documentId: string,
    answers: Record<string, string | boolean>,
  ): Promise<PdfExerciseAnswerResult> => {
    return apiClient.post<PdfExerciseAnswerResult>(
      API_ENDPOINTS.content.exercisePdfSubmit(exerciseId, documentId),
      { documentId, answers },
    );
  },
};

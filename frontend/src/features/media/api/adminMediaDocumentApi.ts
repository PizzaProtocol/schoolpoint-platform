import { apiClient } from '../../../shared/api/client/ApiClient';

export interface AdminDocumentListItemDto {
  id: string;
  type: 'PDF' | 'IMAGE' | 'AUDIO';
  title: string;
  fileName: string;
  mediaAssetId: number | null;
  exerciseId: number | null;
  isDeleted: boolean;
  createdAt: string;
  attemptCount: number | null;
}

export interface AdminDocumentDetailDto {
  id: string;
  type: 'PDF' | 'IMAGE' | 'AUDIO';
  title: string;
  fileName: string;
  mediaAssetId: number | null;
  exerciseId: number | null;
  isDeleted: boolean;
  deletedAt: string | null;
  createdBy: number | null;
  updatedBy: number | null;
  attemptCount: number | null;
}

export interface DocumentStateChangeRequest {
  reason: 'INCORRECT_UPLOAD' | 'DUPLICATE' | 'IRRELEVANT' | 'OTHER';
  explanation?: string;
}

export type DocumentType = 'PDF' | 'IMAGE' | 'AUDIO';
export type DocumentState = 'ACTIVE' | 'DELETED';

export interface AdminDocumentSearchParams {
  type?: DocumentType;
  state?: DocumentState;
  mediaAssetId?: number;
  fileName?: string;
  exerciseId?: number;
  hasAttempts?: boolean;
  page?: number;
  size?: number;
}

export interface PageResponse<T> {
  content: T[];
  totalPages: number;
  totalElements: number;
  number: number;
  size: number;
}

export async function fetchAdminDocumentList(params: AdminDocumentSearchParams): Promise<PageResponse<AdminDocumentListItemDto>> {
  return apiClient.get('/api/admin/media/documents', { params: { ...params, page: params.page ?? 0, size: params.size ?? 20 } });
}

export async function fetchAdminDocumentDetail(type: DocumentType, id: string): Promise<AdminDocumentDetailDto> {
  return apiClient.get(`/api/admin/media/documents/${type}/${id}`);
}

export async function softDeleteAdminDocument(type: DocumentType, id: string, request: DocumentStateChangeRequest): Promise<void> {
  await apiClient.post(`/api/admin/media/documents/${type}/${id}/soft-delete`, request);
}

export async function restoreAdminDocument(type: DocumentType, id: string): Promise<void> {
  await apiClient.post(`/api/admin/media/documents/${type}/${id}/restore`);
}

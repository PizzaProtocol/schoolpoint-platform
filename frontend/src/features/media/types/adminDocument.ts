export type AdminDocumentType = 'PDF' | 'IMAGE' | 'AUDIO';
export type AdminDocumentState = 'ACTIVE' | 'DELETED';

export interface AdminDocumentListItem {
  id: string;
  type: AdminDocumentType;
  title: string;
  fileName: string;
  mediaAssetId: number | null;
  exerciseId: number | null;
  isDeleted: boolean;
  createdAt: string;
  attemptCount: number | null;
}

export interface AdminDocumentDetail {
  id: string;
  type: AdminDocumentType;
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

export interface AdminDocumentStateChangeRequest {
  reason: 'INCORRECT_UPLOAD' | 'DUPLICATE' | 'IRRELEVANT' | 'OTHER';
  explanation?: string;
}

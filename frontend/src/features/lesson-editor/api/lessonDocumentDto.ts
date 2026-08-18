import type { LessonDocumentPayload } from '../model/types';
import type { Lesson } from '../../content-studio/lessons/types/Lesson';

/** Backend GET/PUT /api/v1/lessons/{lessonId}/document response. */
export interface LessonDocumentResponseDto {
  lessonId: number;
  /** Version of the published document (null when nothing published). */
  publishedVersion: number | null;
  /** Active draft row (null when the lesson has no draft yet). */
  draft: {
    documentVersion: number;
    lockVersion: number;
    schemaVersion: number;
    content: unknown;
  } | null;
}

/** PUT /document body. */
export interface LessonDocumentSaveRequestDto {
  /** null → create draft v1; else must match current draft version (else 409). */
  expectedDocumentVersion: number | null;
  content: LessonDocumentPayload;
}

/** POST /lessons/{lessonId}/assets response. */
export interface MediaAssetDto {
  id: number;
  lessonId: number;
  assetType: 'IMAGE' | 'VIDEO' | 'AUDIO' | 'FILE';
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  createdAt: string;
  assetUuid: string;
}

export type { Lesson };
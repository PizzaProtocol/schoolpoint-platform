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

/** GET /api/youtube/verify?videoId=... response (YT-3). */
export interface YoutubeVerifyResponse {
  /** Статус проверки. */
  status: 'OK' | 'EMBED_DISABLED' | 'PRIVATE' | 'DELETED' | 'INVALID_ID';
  /** Признак доступности встраивания (если известен). */
  embeddable: boolean | null;
  /** Название видео (из snippet Data API или oEmbed). */
  title: string | null;
  /** Источник данных: `data-api` или `oembed`. */
  source: 'data-api' | 'oembed';
  /** true, если embeddable определён эвристически через oEmbed, а не через Data API. */
  embeddableHeuristic: boolean;
  /** Код ошибки для клиента (например, INVALID_ID, EMBED_DISABLED, PRIVATE, DELETED). */
  errorCode: string | null;
  /** Человекочитаемое сообщение об ошибке. */
  message: string | null;
}

export type { Lesson };

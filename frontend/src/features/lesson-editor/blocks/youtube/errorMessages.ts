/**
 * YT-4 — unified error codes and human-readable messages for YouTube block
 * addition flow (sidebar input + drag-and-drop).
 *
 * Single source of truth for error mapping, shared between the sidebar
 * YouTubeSection and the CanvasViewport drop handler.
 */

export type YtErrorCode =
  | 'INVALID_URL'
  | 'VIDEO_NOT_FOUND'
  | 'DELETED'
  | 'EMBED_DISABLED'
  | 'PRIVATE_VIDEO'
  | 'PRIVATE'
  | 'AGE_RESTRICTED'
  | 'NETWORK_ERROR'
  | 'RATE_LIMITED'
  | 'UNKNOWN_ERROR';

export interface YouTubeBlockPayload {
  videoId: string;
  isShorts: boolean;
  title?: string;
  embeddable?: boolean;
}

/** MIME type used for drag-and-drop of YouTube blocks. */
export const YT_MIME = 'application/x-youtube-block';

/**
 * Maps backend verify status / error codes to local YtErrorCode.
 * Backend response shape (YT-3):
 *   { status: 'OK' | 'EMBED_DISABLED' | 'PRIVATE' | 'DELETED' | 'INVALID_ID',
 *     errorCode: string | null, message: string | null }
 */
export function mapVerifyStatusToErrorCode(
  status: string,
  errorCode?: string | null
): YtErrorCode {
  switch (status) {
    case 'OK':
      return 'UNKNOWN_ERROR'; // Should not happen for error path
    case 'EMBED_DISABLED':
      return 'EMBED_DISABLED';
    case 'PRIVATE':
      return 'PRIVATE_VIDEO';
    case 'DELETED':
      return 'DELETED';
    case 'INVALID_ID':
      return 'VIDEO_NOT_FOUND';
    default:
      if (errorCode === 'RATE_LIMITED') return 'RATE_LIMITED';
      return 'UNKNOWN_ERROR';
  }
}

/**
 * Human-readable error messages for each YtErrorCode.
 * Used in sidebar inline errors and toast notifications.
 */
export const YT_ERROR_MESSAGES: Record<YtErrorCode, string> = {
  INVALID_URL: 'Введите корректную ссылку на видео YouTube (watch, shorts, youtu.be)',
  VIDEO_NOT_FOUND: 'Видео не найдено или недоступно',
  DELETED: 'Видео удалено или не существует',
  EMBED_DISABLED: 'Владелец видео запретил встраивание',
  PRIVATE_VIDEO: 'Видео приватное и недоступно для встраивания',
  PRIVATE: 'Видео приватное и недоступно для встраивания',
  AGE_RESTRICTED: 'Видео имеет возрастные ограничения и не может быть встроено',
  NETWORK_ERROR: 'Ошибка сети. Проверьте подключение и попробуйте снова',
  RATE_LIMITED: 'Слишком много запросов. Подождите немного и попробуйте снова',
  UNKNOWN_ERROR: 'Неизвестная ошибка при проверке видео',
};

/**
 * Get user-friendly message for an error code.
 */
export function getYtErrorMessage(code: YtErrorCode): string {
  return YT_ERROR_MESSAGES[code] ?? YT_ERROR_MESSAGES.UNKNOWN_ERROR;
}

/** Re-exported from `youtubeUrl` (single source of truth for default dimensions). */
export { YT_DEFAULT_DIMENSIONS } from './youtubeUrl';

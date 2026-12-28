import { ConflictError } from '../../../shared/api/errors/ConflictError';

/** True for HTTP 409 / BUSINESS_CONFLICT optimistic-locking conflicts. */
export function isPdfVersionConflict(error: unknown): boolean {
  if (ConflictError.isInstance(error)) return true;
  if (typeof error === 'object' && error !== null) {
    const status = (error as { status?: unknown }).status;
    return status === 409;
  }
  return false;
}

export const PDF_VERSION_CONFLICT_MESSAGE =
  'Документ был изменён в другой сессии. Ваши правки сохранены локально — обновите документ и повторите сохранение.';

/** User-facing save error; maps stale-version 409 to an actionable, non-destructive message. */
export function getPdfSaveErrorMessage(error: unknown, fallback = 'Не удалось сохранить документ'): string {
  if (isPdfVersionConflict(error)) return PDF_VERSION_CONFLICT_MESSAGE;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

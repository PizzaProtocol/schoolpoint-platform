export type DateInput = string | Date | null | undefined;

/**
 * Format a date to a locale-aware short string.
 * Pass `locale` from the app's i18n system (e.g. `'en'` or `'ru'`).
 * Falls back to browser locale when omitted.
 * Returns "—" for null, undefined, or invalid input.
 */
export const formatDate = (
  dateString: DateInput,
  locale?: string,
): string => {
  if (!dateString) return '—';
  try {
    const date = typeof dateString === 'string' ? new Date(dateString) : dateString;
    if (isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat(locale ?? undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(date);
  } catch {
    return '—';
  }
};

/**
 * Format a date-time to a locale-aware short string (date + time).
 * Pass `locale` from the app's i18n system (e.g. `'en'` or `'ru'`).
 * Falls back to browser locale when omitted.
 * Returns "—" for null, undefined, or invalid input.
 */
export const formatDateTime = (
  dateString: DateInput,
  locale?: string,
): string => {
  if (!dateString) return '—';
  try {
    const date = typeof dateString === 'string' ? new Date(dateString) : dateString;
    if (isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat(locale ?? undefined, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return '—';
  }
};

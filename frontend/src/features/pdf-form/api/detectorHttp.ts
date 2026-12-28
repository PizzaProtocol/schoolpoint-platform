import { authStorageService } from '../../../shared/services/auth';
import { useContextStore } from '../../../shared/context/context.store';

/**
 * Frontend timeout for detector/document-recognition calls. Backend proxy
 * read timeout is 40s (detector computes up to 30s), so 45s lets the backend
 * return its clean 504 before the browser aborts the request.
 */
export const DEFAULT_DETECTOR_TIMEOUT_MS = 45_000;

export interface DetectorRequestOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

export class DetectorRequestError extends Error {
  readonly status?: number;
  readonly code: string;

  constructor(message: string, opts?: { status?: number; code?: string; cause?: unknown }) {
    super(message);
    this.name = 'DetectorRequestError';
    this.status = opts?.status;
    this.code = opts?.code ?? 'DETECTOR_ERROR';
    if (opts?.cause !== undefined) {
      (this as { cause?: unknown }).cause = opts.cause;
    }
  }
}

/** Auth + tenant headers matching ApiClient for same-origin detector-proxy calls. */
export function buildDetectorAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  const token = authStorageService.getAccessToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const schoolId = useContextStore.getState().execution.school?.id;
  if (schoolId != null) {
    headers['X-School-Id'] = String(schoolId);
  }
  return headers;
}

/**
 * fetch wrapper with Authorization/X-School-Id headers, combined
 * external + timeout AbortController, and user-safe transport errors.
 */
export async function detectorFetch(
  url: string,
  init: RequestInit = {},
  options: DetectorRequestOptions = {},
): Promise<Response> {
  const controller = new AbortController();
  const timeoutMs = Number.isFinite(options.timeoutMs) && (options.timeoutMs ?? 0) > 0
    ? Number(options.timeoutMs)
    : DEFAULT_DETECTOR_TIMEOUT_MS;
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const externalSignal = options.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const headers: Record<string, string> = {
    ...buildDetectorAuthHeaders(),
    ...(init.headers as Record<string, string> | undefined),
  };

  try {
    return await fetch(url, {
      ...init,
      headers,
      signal: controller.signal,
    });
  } catch (err) {
    if (externalSignal?.aborted) {
      throw new DOMException('The operation was aborted.', 'AbortError');
    }
    if (timedOut) {
      throw new DetectorRequestError(
        'Сервис распознавания не ответил вовремя. Поля можно создать вручную.',
        { code: 'DETECTOR_TIMEOUT', cause: err },
      );
    }
    throw new DetectorRequestError(
      'Не удалось подключиться к сервису распознавания. Поля можно создать вручную.',
      { code: 'DETECTOR_UNAVAILABLE', cause: err },
    );
  } finally {
    clearTimeout(timeoutId);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

function extractServerMessage(rawBody: string): string | null {
  const trimmed = rawBody.trim();
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed) as {
      message?: unknown;
      detail?: { message?: unknown } | string;
    };
    if (typeof parsed.message === 'string' && parsed.message.trim()) {
      return parsed.message.trim().slice(0, 300);
    }
    if (typeof parsed.detail === 'object' && parsed.detail && typeof parsed.detail.message === 'string') {
      return parsed.detail.message.trim().slice(0, 300);
    }
    if (typeof parsed.detail === 'string' && parsed.detail.trim()) {
      return parsed.detail.trim().slice(0, 300);
    }
  } catch {
    // ignore non-JSON body
  }
  return null;
}

function extractServerCode(rawBody: string): string | undefined {
  try {
    const parsed = JSON.parse(rawBody) as { code?: unknown; detail?: { code?: unknown } };
    if (typeof parsed.code === 'string') return parsed.code;
    if (parsed.detail && typeof parsed.detail === 'object' && typeof parsed.detail.code === 'string') {
      return parsed.detail.code;
    }
  } catch {
    // ignore
  }
  return undefined;
}

/** Maps detector HTTP errors to clear user-facing messages (manual editing stays available). */
export async function toDetectorRequestError(
  response: Response,
  fallback = 'Ошибка сервиса распознавания. Поля можно создать вручную.',
): Promise<DetectorRequestError> {
  const raw = await response.text().catch(() => '');
  const serverMessage = extractServerMessage(raw);
  const serverCode = extractServerCode(raw);
  const status = response.status;
  let message: string;
  let code = serverCode ?? 'DETECTOR_ERROR';

  switch (status) {
    case 401:
      message = 'Требуется авторизация для распознавания документа.';
      code = serverCode ?? 'UNAUTHORIZED';
      break;
    case 403:
      message = 'Недостаточно прав для распознавания документа.';
      code = serverCode ?? 'FORBIDDEN';
      break;
    case 413:
      message = 'Файл слишком большой для распознавания (максимум 50 МБ).';
      code = serverCode ?? 'FILE_TOO_LARGE';
      break;
    case 422:
      message = 'Файл повреждён или имеет неподдерживаемый формат.';
      code = serverCode ?? 'INVALID_DOCUMENT';
      break;
    case 429:
      message = 'Слишком много запросов к сервису распознавания. Попробуйте позже.';
      code = serverCode ?? 'RATE_LIMITED';
      break;
    case 502:
    case 503:
      message = 'Сервис распознавания временно недоступен. Поля можно создать вручную.';
      code = serverCode ?? 'DETECTOR_UNAVAILABLE';
      break;
    case 504:
      message = 'Сервис распознавания не ответил вовремя. Поля можно создать вручную.';
      code = serverCode ?? 'DETECTOR_TIMEOUT';
      break;
    default:
      message = serverMessage ?? fallback;
  }
  return new DetectorRequestError(message, { status, code });
}
